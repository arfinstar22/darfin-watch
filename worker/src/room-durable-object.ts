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
  passwordHash?: string;
}

interface StoredConfig {
  hostId?: string;
  passwordHash?: string;
}

export class RoomDurableObject {
  private sessions = new Map<string, PeerSession>();
  private config: RoomConfig = { maxPeers: 10 };
  private state: DurableObjectState;
  private roomId = '';

  constructor(state: DurableObjectState) {
    this.state = state;
    this.state.blockConcurrencyWhile(async () => {
      const stored = await this.state.storage.get<StoredConfig>('room-config');
      if (stored) {
        this.config.hostId = stored.hostId;
        this.config.passwordHash = stored.passwordHash;
      }
    });
  }

  private persistConfig(): void {
    const value: StoredConfig = { hostId: this.config.hostId, passwordHash: this.config.passwordHash };
    this.state.storage.put('room-config', value).catch(() => {});
  }

  private async hashPassword(password: string): Promise<string> {
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(password));
    return Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0')).join('');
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
    const roomId = url.pathname.split('/').pop() || '';
    this.roomId = roomId;

    // A peer id identifies one connection; a duplicate would overwrite the session.
    if (this.sessions.has(peerId)) {
      return new Response('Peer id already in use', { status: 409 });
    }

    // The first host sets the room password; every later peer must match it.
    const password = url.searchParams.get('password') || '';
    let rejectReason: string | null = null;
    if (this.config.passwordHash) {
      if ((await this.hashPassword(password)) !== this.config.passwordHash) {
        rejectReason = 'PIN room salah atau kosong!';
      }
    } else if (password && this.sessions.size === 0) {
      this.config.passwordHash = await this.hashPassword(password);
      this.persistConfig();
    }

    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);

    // Only the first peer is host. A client cannot claim host once one exists.
    const isHost = this.sessions.size === 0;
    if (isHost) {
      this.config.hostId = peerId;
      this.persistConfig();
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

    if (rejectReason) {
      this.sessions.delete(peerId);
      try {
        server.send(JSON.stringify({ type: 'reject', payload: { reason: rejectReason } }));
        server.close(4001, 'rejected');
      } catch { /* socket already gone */ }
      return new Response(null, { status: 101, webSocket: client });
    }

    // Guests wait for the host: no peer list, no media signaling yet.
    if (!isHost) {
      try {
        server.send(JSON.stringify({ type: 'waiting', payload: { hostId: this.config.hostId } }));
      } catch {}
      this.sendTo(this.config.hostId || '', {
        type: 'waiting-peer',
        payload: { peer: this.peerInfo(session) },
      });
      return new Response(null, { status: 101, webSocket: client });
    }

    this.sendRoomState(session);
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
    if (!session.approved && !session.isHost) return;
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
    const session = this.sessions.get(peerId);
    this.sessions.delete(peerId);
    if (!session) return;

    if (!session.approved) {
      this.sendTo(this.config.hostId || '', { type: 'waiting-peer-remove', payload: { peerId } }, true);
      return;
    }

    this.broadcastPeerList();
    this.broadcast({ type: 'leave', from: peerId, payload: { peerId, name: peerName } });

    // Transfer host to an approved peer if host leaves
    if (peerId === this.config.hostId && this.sessions.size > 0) {
      const newHost = Array.from(this.sessions.values()).find(s => s.approved);
      if (newHost) {
        newHost.isHost = true;
        this.config.hostId = newHost.id;
        this.persistConfig();
        this.broadcast({ type: 'transfer-host', from: 'system', payload: { newHostId: newHost.id } });
        this.broadcastPeerList();
      } else {
        // Nobody can approve the waiting peers anymore: release them.
        this.sessions.forEach(s => {
          if (!s.approved) {
            try {
              s.ws.send(JSON.stringify({ type: 'reject', payload: { reason: 'Host keluar dari room.' } }));
              s.ws.close(4001, 'host left');
            } catch { /* already closed */ }
          }
        });
        this.config.hostId = undefined;
        this.persistConfig();
      }
    } else if (this.sessions.size === 0) {
      this.config.hostId = undefined;
      this.persistConfig();
    }
  }

  private handleMessage(fromId: string, msg: Record<string, unknown>): void {
    const target = msg.to as string | undefined;

    // Control messages are host-only; the client check alone is not a boundary.
    const HOST_ONLY = new Set(['kick', 'mute', 'unmute', 'approve', 'reject', 'bioskop', 'intermission', 'sync']);
    if (typeof msg.type === 'string' && HOST_ONLY.has(msg.type) && fromId !== this.config.hostId) {
      return;
    }

    if (msg.type === 'approve') {
      const targetId = msg.to as string | undefined;
      const waiting = targetId ? this.sessions.get(targetId) : undefined;
      if (waiting && !waiting.approved) {
        waiting.approved = true;
        this.sendTo(waiting.id, { type: 'approved', payload: {} }, true);
        this.sendRoomState(waiting);
        this.broadcast({ type: 'join', from: waiting.id, payload: { peerId: waiting.id, name: waiting.name, isHost: false } }, waiting.id);
        this.broadcastPeerList();
        this.broadcast({ type: 'waiting-peer-remove', payload: { peerId: waiting.id } });
      }
      return;
    }

    if (msg.type === 'reject') {
      const targetId = msg.to as string | undefined;
      const waiting = targetId ? this.sessions.get(targetId) : undefined;
      if (waiting && !waiting.approved) {
        this.sendTo(waiting.id, { type: 'reject', payload: { reason: 'Host menolak permintaan masuk.' } }, true);
        try { waiting.ws.close(4001, 'rejected'); } catch { /* already closed */ }
        this.sessions.delete(waiting.id);
        this.sendTo(this.config.hostId || '', { type: 'waiting-peer-remove', payload: { peerId: waiting.id } }, true);
      }
      return;
    }

    if (msg.type === 'transfer-host') {
      const payload = msg.payload as { newHostId?: string } | undefined;
      const newHostId = payload?.newHostId;
      const target = newHostId ? this.sessions.get(newHostId) : undefined;
      if (fromId === this.config.hostId && target && target.approved) {
        const oldHost = this.sessions.get(fromId);
        if (oldHost) oldHost.isHost = false;
        target.isHost = true;
        this.config.hostId = newHostId;
        this.persistConfig();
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

  private peerInfo(session: PeerSession): { id: string; name: string; isHost: boolean; joinedAt: number } {
    return { id: session.id, name: session.name, isHost: session.isHost, joinedAt: session.joinedAt };
  }

  private sendRoomState(session: PeerSession): void {
    const approved = Array.from(this.sessions.values()).filter(s => s.approved);
    const waiting = Array.from(this.sessions.values()).filter(s => !s.approved);
    try {
      session.ws.send(JSON.stringify({
        type: 'room-state',
        payload: {
          room: { id: this.roomId, hostId: this.config.hostId },
          peers: approved.map(s => this.peerInfo(s)),
          waiting: session.isHost ? waiting.map(s => this.peerInfo(s)) : [],
          yourId: session.id,
          isHost: session.isHost,
          hasPassword: !!this.config.passwordHash,
        },
      }));
    } catch { /* socket closed */ }
  }

  private broadcast(msg: Record<string, unknown>, excludeId?: string): void {
    const data = JSON.stringify(msg);
    this.sessions.forEach((session) => {
      if (session.id !== excludeId && session.approved) {
        try {
          session.ws.send(data);
        } catch { /* ignore closed */ }
      }
    });
  }

  private sendTo(peerId: string, msg: Record<string, unknown>, allowWaiting = false): void {
    const session = this.sessions.get(peerId);
    if (!session) return;
    if (!allowWaiting && !session.approved && !session.isHost) return;
    try {
      session.ws.send(JSON.stringify(msg));
    } catch { /* ignore closed */ }
  }

  private broadcastPeerList(): void {
    const peers = Array.from(this.sessions.values())
      .filter(s => s.approved)
      .map(s => this.peerInfo(s));
    this.broadcast({ type: 'peer-list', payload: peers });
  }
}
