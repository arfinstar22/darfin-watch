interface PeerSession {
  id: string;
  name: string;
  ws: WebSocket;
  isHost: boolean;
  approved: boolean;
  joinedAt: number;
  msgWindowStart: number;
  msgWindowCount: number;
}

interface RoomConfig {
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
    const peerName = (url.searchParams.get('name') || 'Guest').slice(0, 40);

    // A peer id identifies one connection; a duplicate would overwrite the session.
    if (this.sessions.has(peerId)) {
      return new Response('Peer id already in use', { status: 409 });
    }

    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);

    // Only the first peer is host. A client cannot claim host once one exists.
    const isHost = this.sessions.size === 0;
    if (isHost) {
      this.config.hostId = peerId;
    }

    const session: PeerSession = {
      id: peerId,
      name: peerName,
      ws: server,
      isHost,
      approved: isHost,
      joinedAt: Date.now(),
      msgWindowStart: Date.now(),
      msgWindowCount: 0,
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
      this.handleClientMessage(this.sessions.get(peerId), event.data as string | ArrayBuffer);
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
    let session: PeerSession | undefined;
    for (const s of this.sessions.values()) {
      if (s.ws === ws) { session = s; break; }
    }
    this.handleClientMessage(session, message);
  }

  private handleClientMessage(session: PeerSession | undefined, raw: string | ArrayBuffer): void {
    if (!session) return;
    const data = typeof raw === 'string' ? raw : new TextDecoder().decode(raw);
    const size = typeof raw === 'string' ? raw.length : raw.byteLength;
    if (size > 256_000) return; // cap: SDP/ICE fit easily, huge payloads do not

    const now = Date.now();
    if (now - session.msgWindowStart > 1000) {
      session.msgWindowStart = now;
      session.msgWindowCount = 0;
    }
    if (++session.msgWindowCount > 200) return; // simple flood guard

    try {
      const msg = JSON.parse(data);
      if (msg && typeof msg === 'object' && !Array.isArray(msg)) {
        this.handleMessage(session.id, msg as Record<string, unknown>);
      }
    } catch { /* ignore malformed */ }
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
    } else if (this.sessions.size === 0) {
      this.config.hostId = undefined;
    }
  }

  private handleMessage(fromId: string, msg: Record<string, unknown>): void {
    const target = msg.to as string | undefined;

    // Control messages are host-only; the client check alone is not a boundary.
    const HOST_ONLY = new Set(['kick', 'mute', 'unmute', 'approve', 'reject', 'bioskop', 'intermission', 'sync']);
    if (typeof msg.type === 'string' && HOST_ONLY.has(msg.type) && fromId !== this.config.hostId) {
      return;
    }

    if (msg.type === 'transfer-host') {
      const payload = msg.payload as { newHostId?: string } | undefined;
      const newHostId = payload?.newHostId;
      if (fromId === this.config.hostId && newHostId && this.sessions.has(newHostId)) {
        const oldHost = this.sessions.get(fromId);
        const newHost = this.sessions.get(newHostId)!;
        if (oldHost) oldHost.isHost = false;
        newHost.isHost = true;
        this.config.hostId = newHostId;
        this.broadcast({ type: 'transfer-host', from: 'system', payload: { newHostId } });
        this.broadcastPeerList();
      }
      return;
    }

    // Update session info on join announcement
    if (msg.type === 'join') {
      const payload = msg.payload as { name?: string; isHost?: boolean } | undefined;
      const session = this.sessions.get(fromId);
      if (session && payload) {
        if (payload.name) session.name = String(payload.name).slice(0, 40);
      }
      this.broadcast({ ...msg, from: fromId }, fromId);
      this.broadcastPeerList();
      return;
    }

    if (msg.type === 'peer-announce') {
      const payload = msg.payload as { name?: string; isHost?: boolean } | undefined;
      const session = this.sessions.get(fromId);
      if (session && payload) {
        if (payload.name) session.name = String(payload.name).slice(0, 40);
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
