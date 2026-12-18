import type { SignalingMessage, Peer, RoomState } from './types';

export type SignalingEventHandler = {
  onMessage: (msg: SignalingMessage) => void;
  onOpen: () => void;
  onClose: () => void;
  onError: (error: Event) => void;
  onRoomState: (state: RoomState, peers: Peer[], self?: { peerId: string; isHost: boolean; hasPassword: boolean }) => void;
};

export interface ISignalingClient {
  connect(): void;
  send(msg: SignalingMessage): void;
  disconnect(): void;
  readonly isConnected: boolean;
}

export class SignalingClient implements ISignalingClient {
  private ws: WebSocket | null = null;
  private handlers: SignalingEventHandler;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private isIntentionalClose = false;
  private url: string;
  private roomId: string;
  private peerId: string;
  private name: string;
  private isHost: boolean;
  private password?: string;

  constructor(config: {
    url: string;
    roomId: string;
    peerId: string;
    name?: string;
    password?: string;
    isHost?: boolean;
    handlers: SignalingEventHandler;
  }) {
    this.url = config.url;
    this.roomId = config.roomId;
    this.peerId = config.peerId;
    this.name = config.name || 'Guest';
    this.password = config.password;
    this.isHost = !!config.isHost;
    this.handlers = config.handlers;
  }

  connect(): void {
    this.isIntentionalClose = false;
    try {
      const q = new URLSearchParams({
        peerId: this.peerId,
        name: this.name,
        isHost: this.isHost ? '1' : '0',
      });
      if (this.password) {
        q.set('password', this.password);
      }
      this.ws = new WebSocket(`${this.url}/room/${this.roomId}?${q.toString()}`);
      this.ws.onopen = () => this.handlers.onOpen();
      this.ws.onclose = (event: CloseEvent) => {
        this.handlers.onClose();
        // Do not auto-reconnect if rejected by server (code 4001) or intentionally closed
        if (!this.isIntentionalClose && event.code !== 4001) {
          this.scheduleReconnect();
        }
      };
      this.ws.onerror = (e) => this.handlers.onError(e);
      this.ws.onmessage = (e) => {
        try {
          const msg = JSON.parse(e.data as string);
          if (msg.type === 'reject') {
            this.isIntentionalClose = true;
          }
          if (msg.type === 'room-state') {
            this.handlers.onRoomState(msg.payload.room, msg.payload.peers, {
              peerId: msg.payload.yourId,
              isHost: !!msg.payload.isHost,
              hasPassword: !!msg.payload.hasPassword,
            });
          } else {
            this.handlers.onMessage(msg as SignalingMessage);
          }
        } catch { /* ignore malformed */ }
      };
    } catch {
      if (!this.isIntentionalClose) {
        this.scheduleReconnect();
      }
    }
  }

  send(msg: SignalingMessage): void {
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(msg));
    }
  }

  private scheduleReconnect(): void {
    if (this.reconnectTimer || this.isIntentionalClose) return;
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      if (!this.isIntentionalClose) {
        this.connect();
      }
    }, 3000);
  }

  disconnect(): void {
    this.isIntentionalClose = true;
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    this.reconnectTimer = null;
    this.ws?.close();
    this.ws = null;
  }

  get isConnected(): boolean {
    return this.ws?.readyState === WebSocket.OPEN;
  }
}

/**
 * Demo signaling — simulates a signaling server locally for testing.
 * Routes messages via BroadcastChannel so multiple tabs on same machine can connect.
 */
export class DemoSignalingClient implements ISignalingClient {
  private channel: BroadcastChannel;
  private handlers: SignalingEventHandler;
  private roomId: string;
  public peerId: string;

  constructor(config: {
    roomId: string;
    peerId: string;
    handlers: SignalingEventHandler;
  }) {
    this.roomId = config.roomId;
    this.peerId = config.peerId;
    this.handlers = config.handlers;
    this.channel = new BroadcastChannel(`darfinwatch-${config.roomId}`);
  }

  connect(): void {
    this.channel.onmessage = (e) => {
      const msg = e.data as SignalingMessage;
      if (msg.to && msg.to !== this.peerId) return;
      if (msg.from === this.peerId) return;
      this.handlers.onMessage(msg);
    };
    this.handlers.onOpen();
  }

  send(msg: SignalingMessage): void {
    this.channel.postMessage(msg);
  }

  disconnect(): void {
    this.channel.close();
  }

  get isConnected(): boolean {
    return true;
  }
}
