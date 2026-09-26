interface PeerSession {
  id: string;
  name: string;
  ws: WebSocket;
  isHost: boolean;
  approved: boolean;
  joinedAt: number;
}

interface RoomConfig {
  password?: string;
  hostId?: string;
  maxPeers: number;
}

export class RoomDurableObject {
  private sessions = new Map<string, PeerSession>();
  private config: RoomConfig = { maxPeers: 10 };
  private state: DurableObjectState;

  constructor(state: DurableObjectState) {
    this.state = state;
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);

    // Room info endpoint
    if (url.pathname === '/info') {
      return new Response(JSON.stringify({
        peerCount: this.sessions.size,
        maxPeers: this.config.maxPeers,
        hasPassword: !!this.config.password,
        hostId: this.config.hostId,
      }), { headers: { 'Content-Type': 'application/json' } });
    }

    // WebSocket upgrade
    const upgradeHeader = request.headers.get('Upgrade');
    if (upgradeHeader !== 'websocket') {
      return new Response('Expected WebSocket', { status: 426 });
    }

    if (this.sessions.size >= this.config.maxPeers) {
      return new Response('Room full', { status: 503 });
    }

    const peerId = url.searchParams.get('peerId') || crypto.randomUUID();
    const peerName = url.searchParams.get('name') || 'Guest';
    const password = url.searchParams.get('password') || '';

    // Password check
    if (this.config.password && password !== this.config.password) {
      return new Response('Invalid password', { status: 403 });
    }

    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);

    const isHost = this.sessions.size === 0;
    if (isHost) {
      this.config.hostId = peerId;
      this.config.password = url.searchParams.get('roomPassword') || undefined;
    }

    const session: PeerSession = {
      id: peerId,
      name: peerName,
      ws: server,
      isHost,
      approved: isHost,
      joinedAt: Date.now(),
    };

    this.state.acceptWebSocket(server);
    this.sessions.set(peerId, session);

    server.addEventListener('message', (event) => {
      try {
        const msg = JSON.parse(event.data as string);
        this.handleMessage(peerId, msg);
      } catch { /* ignore */ }
    });

    server.addEventListener('close', () => {
      this.sessions.delete(peerId);
      this.broadcastPeerList();
      this.broadcast({ type: 'leave', from: peerId, payload: { peerId, name: peerName } });

      // Transfer host if host leaves
      if (peerId === this.config.hostId && this.sessions.size > 0) {
        const newHost = this.sessions.values().next().value;
        if (newHost) {
          newHost.isHost = true;
          this.config.hostId = newHost.id;
          this.broadcast({ type: 'transfer-host', from: 'system', payload: { newHostId: newHost.id } });
        }
      }
    });

    // Send initial state
    server.send(JSON.stringify({
      type: 'room-state',
      payload: {
        room: { id: url.pathname.split('/').pop(), hostId: this.config.hostId },
        peers: Array.from(this.sessions.values()).map(s => ({
          id: s.id, name: s.name, isHost: s.isHost, joinedAt: s.joinedAt,
        })),
        yourId: peerId,
        isHost,
      },
    }));

    // Notify others
    this.broadcast({ type: 'join', from: peerId, payload: { peerId, name: peerName, isHost } }, peerId);
    this.broadcastPeerList();

    return new Response(null, { status: 101, webSocket: client });
  }

  private handleMessage(fromId: string, msg: Record<string, unknown>): void {
    const target = msg.to as string | undefined;

    switch (msg.type) {
      case 'offer':
      case 'answer':
      case 'ice-candidate':
        if (target) this.sendTo(target, { ...msg, from: fromId });
        break;

      case 'chat':
      case 'reaction':
      case 'sync':
      case 'soundboard':
      case 'bioskop':
      case 'intermission':
      case 'vibe-vote':
      case 'scene-rating':
      case 'spin-wheel':
        this.broadcast({ ...msg, from: fromId }, fromId);
        break;

      case 'kick': {
        const sender = this.sessions.get(fromId);
        if (sender?.isHost) {
          const targetId = (msg.payload as { peerId: string }).peerId;
          const target = this.sessions.get(targetId);
          if (target) {
            target.ws.send(JSON.stringify({ type: 'kick', from: fromId, payload: msg.payload }));
            target.ws.close(1000, 'Kicked by host');
            this.sessions.delete(targetId);
            this.broadcastPeerList();
          }
        }
        break;
      }

      case 'mute': {
        const sender = this.sessions.get(fromId);
        if (sender?.isHost) this.broadcast({ ...msg, from: fromId });
        break;
      }

      case 'transfer-host': {
        const sender = this.sessions.get(fromId);
        if (sender?.isHost) {
          const newHostId = (msg.payload as { newHostId: string }).newHostId;
          sender.isHost = false;
          const newHost = this.sessions.get(newHostId);
          if (newHost) {
            newHost.isHost = true;
            this.config.hostId = newHostId;
            this.broadcast({ type: 'transfer-host', from: fromId, payload: { newHostId } });
            this.broadcastPeerList();
          }
        }
        break;
      }

      default:
        break;
    }
  }

  private broadcast(msg: Record<string, unknown>, excludeId?: string): void {
    const data = JSON.stringify(msg);
    this.sessions.forEach((session) => {
      if (session.id !== excludeId && session.ws.readyState === WebSocket.OPEN) {
        session.ws.send(data);
      }
    });
  }

  private sendTo(peerId: string, msg: Record<string, unknown>): void {
    const session = this.sessions.get(peerId);
    if (session?.ws.readyState === WebSocket.OPEN) {
      session.ws.send(JSON.stringify(msg));
    }
  }

  private broadcastPeerList(): void {
    const peers = Array.from(this.sessions.values()).map(s => ({
      id: s.id, name: s.name, isHost: s.isHost, joinedAt: s.joinedAt,
    }));
    this.broadcast({ type: 'peer-list', payload: peers });
  }
}
