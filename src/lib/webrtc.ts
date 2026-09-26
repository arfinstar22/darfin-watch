import type { SignalingMessage } from './types';

const ICE_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'stun:stun2.l.google.com:19302' },
  { urls: 'stun:stun.cloudflare.com:3478' },
  { urls: 'stun:global.stun.twilio.com:3478' },
];

export type OnTrackCallback = (stream: MediaStream, peerId: string) => void;
export type OnDataCallback = (data: SignalingMessage) => void;
export type OnPeerDisconnect = (peerId: string) => void;

export class WebRTCManager {
  private connections = new Map<string, RTCPeerConnection>();
  private dataChannels = new Map<string, RTCDataChannel>();
  private localStream: MediaStream | null = null;
  private onTrack: OnTrackCallback;
  private onData: OnDataCallback;
  private onDisconnect: OnPeerDisconnect;
  private sendSignal: (msg: SignalingMessage) => void;
  public localId: string;

  constructor(config: {
    localId: string;
    onTrack: OnTrackCallback;
    onData: OnDataCallback;
    onDisconnect: OnPeerDisconnect;
    sendSignal: (msg: SignalingMessage) => void;
  }) {
    this.localId = config.localId;
    this.onTrack = config.onTrack;
    this.onData = config.onData;
    this.onDisconnect = config.onDisconnect;
    this.sendSignal = config.sendSignal;
  }

  async startScreenCapture(onEnded?: () => void): Promise<MediaStream | null> {
    try {
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getDisplayMedia({
          video: { displaySurface: 'browser' } as MediaTrackConstraints,
          audio: true,
        });
      } catch {
        // Fallback to video-only if audio constraint failed or unsupported
        stream = await navigator.mediaDevices.getDisplayMedia({
          video: true,
        });
      }
      this.localStream = stream;

      stream.getVideoTracks()[0]?.addEventListener('ended', () => {
        this.stopScreenCapture();
        onEnded?.();
      });

      return stream;
    } catch {
      return null;
    }
  }

  stopScreenCapture(): void {
    this.localStream?.getTracks().forEach(t => t.stop());
    this.localStream = null;
  }

  private createPeerConnection(peerId: string): RTCPeerConnection {
    const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });

    pc.onicecandidate = (e) => {
      if (e.candidate) {
        this.sendSignal({ type: 'ice-candidate', from: this.localId, to: peerId, payload: e.candidate.toJSON() });
      }
    };

    pc.ontrack = (e) => {
      this.onTrack(e.streams[0], peerId);
    };

    pc.oniceconnectionstatechange = () => {
      if (pc.iceConnectionState === 'disconnected' || pc.iceConnectionState === 'failed') {
        this.removePeer(peerId);
        this.onDisconnect(peerId);
      }
    };

    pc.ondatachannel = (e) => {
      this.setupDataChannel(e.channel, peerId);
    };

    if (this.localStream) {
      this.localStream.getTracks().forEach(track => {
        pc.addTrack(track, this.localStream!);
      });
    }

    this.connections.set(peerId, pc);
    return pc;
  }

  private setupDataChannel(channel: RTCDataChannel, peerId: string): void {
    channel.onmessage = (e) => {
      try {
        const msg = JSON.parse(e.data) as SignalingMessage;
        this.onData(msg);
      } catch { /* ignore malformed */ }
    };
    channel.onclose = () => {
      this.dataChannels.delete(peerId);
    };
    this.dataChannels.set(peerId, channel);
  }

  private pendingCandidates = new Map<string, RTCIceCandidateInit[]>();

  async createOffer(peerId: string): Promise<void> {
    const pc = this.connections.get(peerId) || this.createPeerConnection(peerId);
    
    // Create DataChannel if not exists
    if (!this.dataChannels.has(peerId)) {
      const channel = pc.createDataChannel('darfinwatch', { ordered: true });
      this.setupDataChannel(channel, peerId);
    }

    try {
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      this.sendSignal({ type: 'offer', from: this.localId, to: peerId, payload: offer });
    } catch {
      // Ignore negotiation conflicts
    }
  }

  async handleOffer(peerId: string, offer: RTCSessionDescriptionInit): Promise<void> {
    const pc = this.connections.get(peerId) || this.createPeerConnection(peerId);
    try {
      await pc.setRemoteDescription(new RTCSessionDescription(offer));
      await this.flushPendingCandidates(peerId, pc);

      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      this.sendSignal({ type: 'answer', from: this.localId, to: peerId, payload: answer });
    } catch {
      // Ignore invalid state during renegotiation
    }
  }

  async handleAnswer(peerId: string, answer: RTCSessionDescriptionInit): Promise<void> {
    const pc = this.connections.get(peerId);
    if (pc && pc.signalingState === 'have-local-offer') {
      try {
        await pc.setRemoteDescription(new RTCSessionDescription(answer));
        await this.flushPendingCandidates(peerId, pc);
      } catch {
        // Ignore answer state mismatch
      }
    }
  }

  async handleIceCandidate(peerId: string, candidate: RTCIceCandidateInit): Promise<void> {
    const pc = this.connections.get(peerId);
    if (pc && pc.remoteDescription && pc.remoteDescription.type) {
      try {
        await pc.addIceCandidate(new RTCIceCandidate(candidate));
      } catch {
        // Ignore failed candidate
      }
    } else {
      // Buffer candidate until remote description is set
      const queue = this.pendingCandidates.get(peerId) || [];
      queue.push(candidate);
      this.pendingCandidates.set(peerId, queue);
    }
  }

  private async flushPendingCandidates(peerId: string, pc: RTCPeerConnection): Promise<void> {
    const candidates = this.pendingCandidates.get(peerId);
    if (!candidates || candidates.length === 0) return;
    this.pendingCandidates.delete(peerId);
    for (const cand of candidates) {
      try {
        await pc.addIceCandidate(new RTCIceCandidate(cand));
      } catch {
        // Ignore invalid candidate
      }
    }
  }

  broadcast(msg: SignalingMessage): void {
    const data = JSON.stringify(msg);
    this.dataChannels.forEach((channel) => {
      if (channel.readyState === 'open') {
        try {
          channel.send(data);
        } catch {
          // Ignore closed channel
        }
      }
    });
  }

  sendTo(peerId: string, msg: SignalingMessage): void {
    const channel = this.dataChannels.get(peerId);
    if (channel?.readyState === 'open') {
      try {
        channel.send(JSON.stringify(msg));
      } catch {
        // Ignore closed channel
      }
    }
  }

  removePeer(peerId: string): void {
    this.pendingCandidates.delete(peerId);
    this.connections.get(peerId)?.close();
    this.connections.delete(peerId);
    this.dataChannels.delete(peerId);
  }

  replaceTrack(newStream: MediaStream): void {
    this.localStream = newStream;
    this.connections.forEach((pc) => {
      const senders = pc.getSenders();
      newStream.getTracks().forEach(track => {
        const sender = senders.find(s => s.track?.kind === track.kind);
        if (sender) sender.replaceTrack(track);
        else pc.addTrack(track, newStream);
      });
    });
  }

  getConnectionCount(): number {
    return this.connections.size;
  }

  destroy(): void {
    this.stopScreenCapture();
    this.connections.forEach(pc => pc.close());
    this.connections.clear();
    this.dataChannels.clear();
  }
}
