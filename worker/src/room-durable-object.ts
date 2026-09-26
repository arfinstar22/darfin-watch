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
    const isHostParam = url.searchParams.get('isHost') === '1' || url.searchParams.get('isHost') === 'true';

    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);

    const isHost = this.sessions.size === 0 || isHostParam;
    if (isHost && !this.config.hostId) {
      this.config.hostId = peerId;
      this.config.password = url.searchParams.get('password') || undefined;
    }

    const session: PeerSession = {
      id: peerId,
      name: peerName,
      ws: server,
      isHost,
      approved: isHost,
      joinedAt: Date.now(),
    };

    // Support both standard Worker WebSocket and Hibernation API
    try {
      server.accept();
    } catch {
      // server.accept() might throw if already accepted or in hibernated state
    }
    try {
      this.state.acceptWebSocket(server);
    } catch {
      // ignore if hibernation is unavailable
    }

    this.sessions.set(peerId, session);

    server.addEventListener('message', (event) => {
      try {
        const msg = JSON.parse(event.data as string);
        this.handleMessage(peerId, msg);
      } catch { /* ignore */ }
    });

    server.addEventListener('close', () => {
      this.handleClose(peerId, peerName);
    });

    // Send initial room state to new peer
    try {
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
    } catch {}

    // Notify other peers in the room
    this.broadcast({ type: 'join', from: peerId, payload: { peerId, name: peerName, isHost } }, peerId);
    this.broadcastPeerList();

    return new Response(null, { status: 101, webSocket: client });
  }

  // Cloudflare Workers Hibernation API callbacks
  async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): Promise<void> {
    try {
      const data = typeof message === 'string' ? message : new TextDecoder().decode(message);
      const msg = JSON.parse(data);
      let fromId = msg.from;
      if (!fromId) {
        for (const [id, s] of this.sessions.entries()) {
          if (s.ws === ws) { fromId = id; break; }
        }
      }
      if (fromId) {
        this.handleMessage(fromId, msg);
      }
    } catch {}
  }

  async webSocketClose(ws: WebSocket): Promise<void> {
    for (const [id, s] of this.sessions.entries()) {
      if (s.ws === ws) {
        this.handleClose(id, s.name);
        break;
      }
    }
  }

  private handleClose(peerId: string, peerName: string): void {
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
  }

  private handleMessage(fromId: string, msg: Record<string, unknown>): void {
    const target = msg.to as string | undefined;

    // Update session info on join announcement
    if (msg.type === 'join') {
      const payload = msg.payload as { name?: string; isHost?: boolean } | undefined;
      const session = this.sessions.get(fromId);
      if (session && payload) {
        if (payload.name) session.name = payload.name;
        if (typeof payload.isHost === 'boolean') session.isHost = payload.isHost;
      }
      this.broadcast({ ...msg, from: fromId }, fromId);
      this.broadcastPeerList();
      return;
    }

    if (msg.type === 'peer-announce') {
      const payload = msg.payload as { name?: string; isHost?: boolean } | undefined;
      const session = this.sessions.get(fromId);
      if (session && payload) {
        if (payload.name) session.name = payload.name;
        if (typeof payload.isHost === 'boolean') session.isHost = payload.isHost;
      }
    }

    // Direct routing if target is specified (offer, answer, ice-candidate, peer-announce, etc.)
    if (target) {
      this.sendTo(target, { ...msg, from: fromId });
      return;
    }

    // Broadcast to everyone else in the room (chat, reaction, soundboard, sync, etc.)
    this.broadcast({ ...msg, from: fromId }, fromId);
  }

  private broadcast(msg: Record<string, unknown>, excludeId?: string): void {
    const data = JSON.stringify(msg);
    this.sessions.forEach((session) => {
      if (session.id !== excludeId) {
        try {
          session.ws.send(data);
        } catch { /* ignore closed */ }
      }
    });
  }

  private sendTo(peerId: string, msg: Record<string, unknown>): void {
    const session = this.sessions.get(peerId);
    if (session) {
      try {
        session.ws.send(JSON.stringify(msg));
      } catch { /* ignore closed */ }
    }
  }

  private broadcastPeerList(): void {
    const peers = Array.from(this.sessions.values()).map(s => ({
      id: s.id, name: s.name, isHost: s.isHost, joinedAt: s.joinedAt,
    }));
    this.broadcast({ type: 'peer-list', payload: peers });
  }
}
