import type { SignalingMessage } from './types';

const ICE_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'stun:stun2.l.google.com:19302' },
  { urls: 'stun:stun.cloudflare.com:3478' },
  { urls: 'stun:global.stun.twilio.com:3478' },
];

export type OnTrackCallback = (stream: MediaStream, peerId: string) => void;
export type OnVoiceTrackCallback = (stream: MediaStream, peerId: string) => void;
export type OnDataCallback = (data: SignalingMessage) => void;
export type OnPeerDisconnect = (peerId: string) => void;

export class WebRTCManager {
  private connections = new Map<string, RTCPeerConnection>();
  private dataChannels = new Map<string, RTCDataChannel>();
  private localStream: MediaStream | null = null;
  private localMicStream: MediaStream | null = null;
  private screenSenders = new Map<string, RTCRtpSender[]>();
  private micSenders = new Map<string, RTCRtpSender>();
  private screenStreamIds = new Map<string, string>();
  private pendingRenegotiation = new Set<string>();


  private onTrack: OnTrackCallback;
  private onVoiceTrack?: OnVoiceTrackCallback;
  private onData: OnDataCallback;
  private onDisconnect: OnPeerDisconnect;
  private sendSignal: (msg: SignalingMessage) => void;
  public localId: string;

  constructor(config: {
    localId: string;
    onTrack: OnTrackCallback;
    onVoiceTrack?: OnVoiceTrackCallback;
    onData: OnDataCallback;
    onDisconnect: OnPeerDisconnect;
    sendSignal: (msg: SignalingMessage) => void;
  }) {
    this.localId = config.localId;
    this.onTrack = config.onTrack;
    this.onVoiceTrack = config.onVoiceTrack;
    this.onData = config.onData;
    this.onDisconnect = config.onDisconnect;
    this.sendSignal = config.sendSignal;
  }

  // --- Screen Capture (Movie sharing) ---
  async startScreenCapture(onEnded?: () => void): Promise<{ stream: MediaStream; hasAudio: boolean } | null> {
    try {
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getDisplayMedia({
          video: { displaySurface: 'browser' } as MediaTrackConstraints,
          audio: true,
        });
      } catch {
        try {
          stream = await navigator.mediaDevices.getDisplayMedia({
            video: true,
            audio: true,
          });
        } catch {
          stream = await navigator.mediaDevices.getDisplayMedia({
            video: true,
          });
        }
      }
      this.localStream = stream;

      // Keep film audio unprocessed and prioritize smooth motion for video.
      stream.getVideoTracks().forEach(t => { t.contentHint = 'motion'; });
      stream.getAudioTracks().forEach(t => { t.contentHint = 'music'; });

      stream.getVideoTracks()[0]?.addEventListener('ended', () => {
        this.stopScreenCapture();
        onEnded?.();
      });

      const hasAudio = stream.getAudioTracks().length > 0;
      return { stream, hasAudio };
    } catch {
      return null;
    }
  }


  stopScreenCapture(): void {
    this.localStream?.getTracks().forEach(t => t.stop());
    this.localStream = null;
    this.screenSenders.forEach((senders, peerId) => {
      const pc = this.connections.get(peerId);
      if (pc) {
        senders.forEach(sender => {
          try { pc.removeTrack(sender); } catch {}
        });
      }
    });
    this.screenSenders.clear();
  }

  // --- Microphone Voice Chat ---
  async startMic(): Promise<MediaStream | null> {
    if (this.localMicStream) {
      this.setMicEnabled(true);
      return this.localMicStream;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
        video: false,
      });
      this.localMicStream = stream;

      // Attach mic track to all active peer connections
      this.connections.forEach((pc, peerId) => {
        const audioTrack = stream.getAudioTracks()[0];
        if (audioTrack) {
          const sender = pc.addTrack(audioTrack, stream);
          this.micSenders.set(peerId, sender);
          this.createOffer(peerId);
        }
      });

      return stream;
    } catch (err) {
      console.warn('Microphone permission denied or unavailable:', err);
      return null;
    }
  }

  setMicEnabled(enabled: boolean): boolean {
    if (!this.localMicStream) return false;
    this.localMicStream.getAudioTracks().forEach(t => {
      t.enabled = enabled;
    });
    return enabled;
  }

  async toggleMic(): Promise<boolean> {
    if (!this.localMicStream) {
      const stream = await this.startMic();
      return !!stream;
    }
    const track = this.localMicStream.getAudioTracks()[0];
    if (!track) return false;
    track.enabled = !track.enabled;
    return track.enabled;
  }

  get isMicOn(): boolean {
    if (!this.localMicStream) return false;
    const track = this.localMicStream.getAudioTracks()[0];
    return !!track && track.enabled;
  }

  stopMic(): void {
    this.localMicStream?.getTracks().forEach(t => t.stop());
    this.localMicStream = null;
    this.micSenders.forEach((sender, peerId) => {
      const pc = this.connections.get(peerId);
      if (pc) {
        try { pc.removeTrack(sender); } catch {}
      }
    });
    this.micSenders.clear();
  }

  // --- Peer Connection Handling ---
  private createPeerConnection(peerId: string): RTCPeerConnection {
    const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS, iceCandidatePoolSize: 4, bundlePolicy: 'max-bundle' });

    pc.onicecandidate = (e) => {
      if (e.candidate) {
        this.sendSignal({ type: 'ice-candidate', from: this.localId, to: peerId, payload: e.candidate.toJSON() });
      }
    };

    pc.ontrack = (e) => {
      const stream = e.streams[0];
      if (!stream) return;
      if (e.track.kind === 'video') {
        this.screenStreamIds.set(peerId, stream.id);
        this.onTrack(stream, peerId);
      } else if (stream.getVideoTracks().length > 0 || stream.id === this.screenStreamIds.get(peerId)) {
        this.onTrack(stream, peerId);
      } else if (this.onVoiceTrack) {
        this.onVoiceTrack(stream, peerId);
      } else {
        this.onTrack(stream, peerId);
      }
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

    // Attach screen capture stream tracks if active
    if (this.localStream) {
      const senders: RTCRtpSender[] = [];
      this.localStream.getTracks().forEach(track => {
        senders.push(pc.addTrack(track, this.localStream!));
      });
      this.screenSenders.set(peerId, senders);
    }

    // Attach mic voice stream track if active
    if (this.localMicStream) {
      const audioTrack = this.localMicStream.getAudioTracks()[0];
      if (audioTrack) {
        const sender = pc.addTrack(audioTrack, this.localMicStream);
        this.micSenders.set(peerId, sender);
      }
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

    // An offer is already in flight: renegotiate after it settles so newly
    // added tracks (e.g. screen audio) are not silently dropped.
    if (pc.signalingState !== 'stable') {
      this.pendingRenegotiation.add(peerId);
      return;
    }

    try {
      const offer = await pc.createOffer();
      if (offer.sdp) offer.sdp = this.tuneSdp(offer.sdp);
      await pc.setLocalDescription(offer);
      this.tuneSenders(pc, peerId);
      this.sendSignal({ type: 'offer', from: this.localId, to: peerId, payload: offer });
    } catch {
      // Retry once the current negotiation settles
      this.pendingRenegotiation.add(peerId);
    }
  }

  async handleOffer(peerId: string, offer: RTCSessionDescriptionInit): Promise<void> {
    const pc = this.connections.get(peerId) || this.createPeerConnection(peerId);
    try {
      if (pc.signalingState !== 'stable') {
        try {
          await pc.setLocalDescription({ type: 'rollback' });
        } catch { /* ignore rollback failure */ }
      }
      await pc.setRemoteDescription(new RTCSessionDescription(offer));
      await this.flushPendingCandidates(peerId, pc);

      const answer = await pc.createAnswer();
      if (answer.sdp) answer.sdp = this.tuneSdp(answer.sdp);
      await pc.setLocalDescription(answer);
      this.tuneSenders(pc, peerId);
      this.sendSignal({ type: 'answer', from: this.localId, to: peerId, payload: answer });
      if (this.pendingRenegotiation.delete(peerId)) {
        this.createOffer(peerId);
      }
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
    if (this.pendingRenegotiation.delete(peerId)) {
      this.createOffer(peerId);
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
    this.screenSenders.delete(peerId);
    this.micSenders.delete(peerId);
    this.screenStreamIds.delete(peerId);
    this.pendingRenegotiation.delete(peerId);
  }

  private tuneSenders(pc: RTCPeerConnection, peerId: string): void {
    const senders = this.screenSenders.get(peerId) || [];
    senders.forEach(sender => {
      const track = sender.track;
      if (!track) return;
      try {
        const params = sender.getParameters();
        if (!params.encodings || params.encodings.length === 0) params.encodings = [{}];
        const peerCount = this.connections.size;
        const videoCap = peerCount > 4 ? 800_000 : peerCount > 2 ? 1_500_000 : 2_500_000;
        params.encodings.forEach(enc => {
          enc.maxBitrate = track.kind === 'audio' ? 192000 : videoCap;
        });
        if (track.kind === 'video') params.degradationPreference = 'balanced';
        sender.setParameters(params).catch(() => {});
      } catch { /* sender not ready yet */ }
    });
  }

  // Opus: stereo, in-band FEC and a higher average bitrate for film audio.
  private tuneSdp(sdp: string): string {
    return sdp.replace(/a=fmtp:(\d+) ([^\r\n]*minptime=[^\r\n]*)/g, (_match, pt: string, params: string) => {
      let line = `a=fmtp:${pt} ${params}`;
      line = line.replace(/\bstereo=\d/g, 'stereo=1').replace(/\bsprop-stereo=\d/g, 'sprop-stereo=1');
      if (!/\bstereo=/.test(line)) line += ';stereo=1';
      if (!/\bsprop-stereo=/.test(line)) line += ';sprop-stereo=1';
      if (!/\bmaxaveragebitrate=/.test(line)) line += ';maxaveragebitrate=192000';
      if (!/\bmaxplaybackrate=/.test(line)) line += ';maxplaybackrate=48000';
      return line;
    });
  }

  replaceTrack(newStream: MediaStream): void {
    this.localStream = newStream;
    this.connections.forEach((pc, peerId) => {
      const senders = this.screenSenders.get(peerId) || [];
      newStream.getTracks().forEach(track => {
        const existingSender = senders.find(s => s.track?.kind === track.kind);
        if (existingSender) {
          existingSender.replaceTrack(track);
        } else {
          const newSender = pc.addTrack(track, newStream);
          senders.push(newSender);
        }
      });
      this.screenSenders.set(peerId, senders);
    });
  }

  getConnectionCount(): number {
    return this.connections.size;
  }

  destroy(): void {
    this.stopScreenCapture();
    this.stopMic();
    this.connections.forEach(pc => pc.close());
    this.connections.clear();
    this.dataChannels.clear();
    this.screenSenders.clear();
    this.micSenders.clear();
    this.screenStreamIds.clear();
    this.pendingRenegotiation.clear();
  }
}
