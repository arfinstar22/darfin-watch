'use client';

import { useState, useCallback, useRef, useEffect } from 'react';
import type { Peer, ChatMessage, Reaction, Achievement, RoomTheme, SignalingMessage, PeerStats, VibeVote, SceneRating, SpinWheelResult, RoomState } from '@/lib/types';
import { ACHIEVEMENTS, SPIN_CHALLENGES, QUICK_REACTIONS, ROOM_THEMES } from '@/lib/types';
import { WebRTCManager } from '@/lib/webrtc';
import { SignalingClient, DemoSignalingClient, type ISignalingClient } from '@/lib/signaling';
import { generatePeerId, playSoundEffect, playNotificationSound } from '@/lib/utils';

interface RoomHook {
  // State
  peers: Peer[];
  messages: ChatMessage[];
  reactions: Reaction[];
  localPeer: Peer | null;
  isHost: boolean;
  isConnected: boolean;
  remoteStream: MediaStream | null;
  localStream: MediaStream | null;
  bioskopMode: boolean;
  intermission: boolean;
  vibeVotes: VibeVote[];
  sceneRatings: SceneRating[];
  spinResult: SpinWheelResult | null;
  roomTheme: RoomTheme;
  waitingPeers: Peer[];
  isMuted: boolean;
  isHostMuted: boolean;
  isMicOn: boolean;
  voiceStreams: Record<string, MediaStream>;
  joinError: string | null;
  isWaiting: boolean;
  clearJoinError: () => void;

  // Actions
  joinRoom: (roomId: string, name: string, _password?: string, isHost?: boolean, initialTheme?: RoomTheme) => void;
  leaveRoom: () => void;
  sendMessage: (text: string, isSpoiler?: boolean) => void;
  sendReaction: (emoji: string) => void;
  playSoundboard: (soundId: string) => void;
  startCapture: () => Promise<boolean>;
  stopCapture: () => void;
  syncPlayback: (action: 'play' | 'pause' | 'seek', currentTime?: number) => void;
  kickPeer: (peerId: string) => void;
  mutePeer: (peerId: string) => void;
  unmutePeer: (peerId: string) => void;
  transferHost: (peerId: string) => void;
  approvePeer: (peerId: string) => void;
  rejectPeer: (peerId: string) => void;
  toggleBioskopMode: () => void;
  toggleIntermission: () => void;
  voteVibe: (vibe: VibeVote['vibe']) => void;
  rateScene: (rating: number) => void;
  spinWheel: () => void;
  setRoomTheme: (theme: RoomTheme) => void;
  pinMessage: (messageId: string) => void;
  toggleMute: () => void;
  toggleMic: () => Promise<boolean>;
}

export function useRoom(): RoomHook {
  const [peers, setPeers] = useState<Peer[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [reactions, setReactions] = useState<Reaction[]>([]);
  const [localPeer, setLocalPeer] = useState<Peer | null>(null);
  const [isHost, setIsHost] = useState(false);
  const [isConnected, setIsConnected] = useState(false);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [bioskopMode, setBioskopMode] = useState(false);
  const [intermission, setIntermission] = useState(false);
  const [vibeVotes, setVibeVotes] = useState<VibeVote[]>([]);
  const [sceneRatings, setSceneRatings] = useState<SceneRating[]>([]);
  const [spinResult, setSpinResult] = useState<SpinWheelResult | null>(null);
  const [roomTheme, setRoomThemeState] = useState<RoomTheme>('default');
  const [waitingPeers, setWaitingPeers] = useState<Peer[]>([]);
  const [isMuted, setIsMuted] = useState(false);
  const [isHostMuted, setIsHostMuted] = useState(false);
  const [isMicOn, setIsMicOn] = useState(false);
  const [voiceStreams, setVoiceStreams] = useState<Record<string, MediaStream>>({});
  const [joinError, setJoinError] = useState<string | null>(null);
  const [isWaiting, setIsWaiting] = useState(false);

  const isHostMutedRef = useRef(false);
  const roomThemeRef = useRef<RoomTheme>('default');
  const mutedPeersRef = useRef<Set<string>>(new Set());
  const recentEventKeysRef = useRef<Set<string>>(new Set());
  const rtcRef = useRef<WebRTCManager | null>(null);
  const signalingRef = useRef<ISignalingClient | null>(null);
  const statsRef = useRef<PeerStats>({
    messageCount: 0,
    reactionCount: 0,
    laughCount: 0,
    spoilerCount: 0,
    silentMinutes: 0,
    sceneRatings: [],
  });

  const localPeerRef = useRef<Peer | null>(null);
  const isHostRef = useRef<boolean>(false);
  const localStreamRef = useRef<MediaStream | null>(null);
  const peersRef = useRef<Map<string, Peer>>(new Map());
  const hostIdRef = useRef<string | undefined>(undefined);

  useEffect(() => { localPeerRef.current = localPeer; }, [localPeer]);
  useEffect(() => { isHostRef.current = isHost; }, [isHost]);
  useEffect(() => { localStreamRef.current = localStream; }, [localStream]);

  // Achievement checking
  const checkAchievements = useCallback((stats: PeerStats, peer: Peer) => {
    const newAchievements: Achievement[] = [];
    const existing = new Set(peer.achievements.map(a => a.id));

    if (stats.laughCount >= 50 && !existing.has('laugh-master'))
      newAchievements.push({ ...ACHIEVEMENTS[0], unlockedAt: Date.now() });
    if (stats.spoilerCount >= 5 && !existing.has('spoiler-alert'))
      newAchievements.push({ ...ACHIEVEMENTS[1], unlockedAt: Date.now() });
    if (stats.silentMinutes >= 30 && !existing.has('silent-watcher'))
      newAchievements.push({ ...ACHIEVEMENTS[2], unlockedAt: Date.now() });
    if (stats.messageCount >= 100 && !existing.has('chat-king'))
      newAchievements.push({ ...ACHIEVEMENTS[3], unlockedAt: Date.now() });
    if (stats.reactionCount >= 30 && !existing.has('reaction-bomb'))
      newAchievements.push({ ...ACHIEVEMENTS[4], unlockedAt: Date.now() });
    if (new Date().getHours() >= 2 && new Date().getHours() < 5 && !existing.has('night-owl'))
      newAchievements.push({ ...ACHIEVEMENTS[6], unlockedAt: Date.now() });
    if (stats.sceneRatings.length >= 10 && !existing.has('critic'))
      newAchievements.push({ ...ACHIEVEMENTS[7], unlockedAt: Date.now() });

    if (newAchievements.length > 0) {
      const updated = { ...peer, achievements: [...peer.achievements, ...newAchievements] };
      setLocalPeer(updated);
      newAchievements.forEach(a => {
        addSystemMessage(`🏆 ${peer.name} mendapat achievement: ${a.icon} ${a.name}!`);
        playNotificationSound();
      });
    }
  }, []);

  const addSystemMessage = useCallback((text: string) => {
    setMessages(prev => {
      const last = prev[prev.length - 1];
      if (last && last.type === 'system' && last.text === text && Date.now() - last.timestamp < 3000) {
        return prev;
      }
      return [...prev, {
        id: `sys-${Date.now()}-${Math.random().toString(36).slice(2)}`,
        peerId: 'system',
        peerName: 'System',
        text,
        timestamp: Date.now(),
        isSpoiler: false,
        isPinned: false,
        type: 'system',
      }];
    });
  }, []);

  const handleDataMessage = useCallback((msg: SignalingMessage) => {
    switch (msg.type) {
      case 'join': {
        const payload = msg.payload as { name?: string; isHost?: boolean };
        if (msg.from !== localPeerRef.current?.id) {
          const peerName = payload?.name || 'Teman';
          const isNewPeer = !peersRef.current.has(msg.from);
          const newPeerObj: Peer = {
            id: msg.from,
            name: peerName,
            avatar: peerName,
            isHost: !!payload?.isHost,
            isMuted: false,
            joinedAt: Date.now(),
            achievements: [],
            stats: { messageCount: 0, reactionCount: 0, laughCount: 0, spoilerCount: 0, silentMinutes: 0, sceneRatings: [] },
          };
          peersRef.current.set(msg.from, newPeerObj);
          setPeers(Array.from(peersRef.current.values()));

          if (isNewPeer) {
            addSystemMessage(`👋 ${peerName} bergabung ke room`);
          }

          // Announce ourselves back to the new peer
          if (localPeerRef.current) {
            signalingRef.current?.send({
              type: 'peer-announce',
              from: localPeerRef.current.id,
              to: msg.from,
              payload: { name: localPeerRef.current.name, isHost: isHostRef.current },
            });

            // If we are Host or have a captured stream, initiate WebRTC offer to new peer!
            if (isHostRef.current || localStreamRef.current) {
              rtcRef.current?.createOffer(msg.from);
            }

            // Sync current theme and muted peers to new peer if host
            if (isHostRef.current) {
              signalingRef.current?.send({
                type: 'room-theme',
                from: localPeerRef.current.id,
                to: msg.from,
                payload: { theme: roomThemeRef.current },
              });
              mutedPeersRef.current.forEach((mutedId) => {
                signalingRef.current?.send({
                  type: 'mute',
                  from: localPeerRef.current!.id,
                  to: msg.from,
                  payload: { peerId: mutedId },
                });
              });
            }
          }
        }
        break;
      }

      case 'peer-announce': {
        const payload = msg.payload as { name?: string; isHost?: boolean };
        if (msg.from !== localPeerRef.current?.id) {
          const peerName = payload?.name || 'Teman';
          const isNewPeer = !peersRef.current.has(msg.from);
          const peerObj: Peer = {
            id: msg.from,
            name: peerName,
            avatar: peerName,
            isHost: !!payload?.isHost,
            isMuted: false,
            joinedAt: Date.now(),
            achievements: [],
            stats: { messageCount: 0, reactionCount: 0, laughCount: 0, spoilerCount: 0, silentMinutes: 0, sceneRatings: [] },
          };
          peersRef.current.set(msg.from, peerObj);
          setPeers(Array.from(peersRef.current.values()));

          if (isNewPeer) {
            addSystemMessage(`👋 ${peerName} bergabung ke room`);
          }
        }
        break;
      }

      case 'offer': {
        if (msg.payload) {
          rtcRef.current?.handleOffer(msg.from, msg.payload as RTCSessionDescriptionInit);
        }
        break;
      }

      case 'answer': {
        if (msg.payload) {
          rtcRef.current?.handleAnswer(msg.from, msg.payload as RTCSessionDescriptionInit);
        }
        break;
      }

      case 'ice-candidate': {
        if (msg.payload) {
          rtcRef.current?.handleIceCandidate(msg.from, msg.payload as RTCIceCandidateInit);
        }
        break;
      }

      case 'leave': {
        const leavingPeer = peersRef.current.get(msg.from);
        const leavingName = leavingPeer?.name || 'Seorang teman';
        peersRef.current.delete(msg.from);
        setPeers(Array.from(peersRef.current.values()));
        rtcRef.current?.removePeer(msg.from);
        addSystemMessage(`🚪 ${leavingName} keluar dari room`);
        break;
      }

      case 'room-state':
      case 'peer-list': {
        const isRoomState = msg.type === 'room-state';
        const roomPayload = isRoomState
          ? (msg.payload as {
              peers?: Array<{ id: string; name: string; isHost?: boolean; joinedAt?: number }>;
              waiting?: Array<{ id: string; name: string; isHost?: boolean; joinedAt?: number }>;
              room?: { hostId?: string };
              isHost?: boolean;
            })
          : null;

        if (isRoomState) {
          if (roomPayload?.room?.hostId !== undefined) hostIdRef.current = roomPayload.room.hostId;
          if (typeof roomPayload?.isHost === 'boolean') {
            const serverIsHost = roomPayload.isHost;
            setIsHost(serverIsHost);
            isHostRef.current = serverIsHost;
            setLocalPeer(prev => (prev ? { ...prev, isHost: serverIsHost } : prev));
          }
          if (Array.isArray(roomPayload?.waiting)) {
            setWaitingPeers(roomPayload.waiting.map(item => ({
              id: item.id,
              name: item.name || 'Teman',
              avatar: item.name || 'Teman',
              isHost: false,
              isMuted: false,
              joinedAt: item.joinedAt || Date.now(),
              achievements: [],
              stats: { messageCount: 0, reactionCount: 0, laughCount: 0, spoilerCount: 0, silentMinutes: 0, sceneRatings: [] },
            })));
          }
        }

        const payload = (isRoomState ? roomPayload?.peers : msg.payload) as Array<{ id: string; name: string; isHost?: boolean }> | undefined;
        if (Array.isArray(payload)) {
          payload.forEach(item => {
            if (item.id === localPeerRef.current?.id) return;
            const isNewPeer = !peersRef.current.has(item.id);
            const peerName = item.name || 'Teman';
            if (isNewPeer) {
              peersRef.current.set(item.id, {
                id: item.id,
                name: peerName,
                avatar: peerName,
                isHost: !!item.isHost,
                isMuted: false,
                joinedAt: Date.now(),
                achievements: [],
                stats: { messageCount: 0, reactionCount: 0, laughCount: 0, spoilerCount: 0, silentMinutes: 0, sceneRatings: [] },
              });
              addSystemMessage(`👋 ${peerName} bergabung ke room`);
            } else {
              const existing = peersRef.current.get(item.id)!;
              if (item.name && item.name !== 'Guest') existing.name = item.name;
              if (typeof item.isHost === 'boolean') existing.isHost = item.isHost;
            }
          });
          setPeers(Array.from(peersRef.current.values()));

          const hostPeer = Array.from(peersRef.current.values()).find(p => p.isHost);
          if (hostPeer) hostIdRef.current = hostPeer.id;

          // If we have screen capture active or are host, initiate WebRTC offer to discovered peers
          if (localStreamRef.current || isHostRef.current) {
            payload.forEach(item => {
              if (item.id !== localPeerRef.current?.id) {
                rtcRef.current?.createOffer(item.id);
              }
            });
          }
        }
        break;
      }

      case 'waiting': {
        setIsWaiting(true);
        break;
      }

      case 'approved': {
        setIsWaiting(false);
        addSystemMessage('✅ Host menyetujui kamu masuk. Selamat menonton!');
        break;
      }

      case 'waiting-peer': {
        const p = (msg.payload as { peer?: { id: string; name?: string; isHost?: boolean; joinedAt?: number } })?.peer;
        if (p) {
          setWaitingPeers(prev => prev.some(x => x.id === p.id) ? prev : [...prev, {
            id: p.id,
            name: p.name || 'Teman',
            avatar: p.name || 'Teman',
            isHost: false,
            isMuted: false,
            joinedAt: p.joinedAt || Date.now(),
            achievements: [],
            stats: { messageCount: 0, reactionCount: 0, laughCount: 0, spoilerCount: 0, silentMinutes: 0, sceneRatings: [] },
          }]);
        }
        break;
      }

      case 'waiting-peer-remove': {
        const peerId = (msg.payload as { peerId?: string })?.peerId;
        if (peerId) setWaitingPeers(prev => prev.filter(p => p.id !== peerId));
        break;
      }

      case 'chat': {
        const payload = msg.payload as ChatMessage;
        if (!payload || !payload.id) break;
        setMessages(prev => {
          if (prev.some(m => m.id === payload.id)) return prev;
          return [...prev, payload];
        });
        break;
      }
      case 'reaction': {
        const payload = msg.payload as Reaction;
        if (!payload || !payload.id) break;
        setReactions(prev => {
          if (prev.some(r => r.id === payload.id)) return prev;
          return [...prev, payload];
        });
        setTimeout(() => setReactions(prev => prev.filter(r => r.id !== payload.id)), 3000);
        break;
      }
      case 'sync': {
        const payload = msg.payload as { action: string; currentTime?: number };
        const video = document.querySelector('video[data-darfinwatch]') as HTMLVideoElement | null;
        if (video) {
          if (payload.action === 'play') video.play().catch(() => {});
          else if (payload.action === 'pause') video.pause();
          else if (payload.action === 'seek' && payload.currentTime !== undefined)
            video.currentTime = payload.currentTime;
        }
        break;
      }
      case 'soundboard': {
        const payload = msg.payload as { soundId: string; peerName: string };
        if (!payload || !payload.soundId) break;
        const soundKey = `${msg.from}-${payload.soundId}-${Math.floor(Date.now() / 2000)}`;
        if (recentEventKeysRef.current.has(soundKey)) break;
        recentEventKeysRef.current.add(soundKey);
        setTimeout(() => recentEventKeysRef.current.delete(soundKey), 3000);
        playSoundEffect(payload.soundId);
        addSystemMessage(`🔊 ${payload.peerName} memainkan soundboard: ${payload.soundId}`);
        break;
      }
      case 'bioskop': {
        setBioskopMode(msg.payload as boolean);
        addSystemMessage(msg.payload ? '🎬 Mode Bioskop diaktifkan!' : '💡 Mode Bioskop dimatikan');
        break;
      }
      case 'intermission': {
        setIntermission(msg.payload as boolean);
        addSystemMessage(msg.payload ? '⏸️ INTERMISSION — ambil camilan!' : '▶️ Film dilanjutkan!');
        break;
      }
      case 'vibe-vote': {
        setVibeVotes(prev => [...prev.filter(v => v.peerId !== (msg.payload as VibeVote).peerId), msg.payload as VibeVote]);
        break;
      }
      case 'scene-rating': {
        const payload = msg.payload as SceneRating;
        if (!payload) break;
        const ratingKey = `${payload.peerId}-${payload.timestamp}`;
        setSceneRatings(prev => {
          if (prev.some(r => `${r.peerId}-${r.timestamp}` === ratingKey)) return prev;
          return [...prev, payload];
        });
        break;
      }
      case 'spin-wheel': {
        const payload = msg.payload as SpinWheelResult;
        if (!payload) break;
        const spinKey = `${payload.winner}-${payload.challenge}-${Math.floor(Date.now() / 3000)}`;
        if (recentEventKeysRef.current.has(spinKey)) break;
        recentEventKeysRef.current.add(spinKey);
        setTimeout(() => recentEventKeysRef.current.delete(spinKey), 4000);
        setSpinResult(payload);
        addSystemMessage(`🎡 Spin the Wheel! ${payload.winner} harus: ${payload.challenge}`);
        playNotificationSound();
        break;
      }
      case 'kick': {
        const payload = msg.payload as { peerId: string };
        if (payload.peerId === localPeerRef.current?.id) {
          addSystemMessage('❌ Kamu di-kick dari room');
          leaveRoom();
        }
        break;
      }
      case 'reject': {
        const payload = msg.payload as { reason?: string };
        const reason = payload?.reason || 'Akses room ditolak atau PIN salah!';
        addSystemMessage(`❌ ${reason}`);
        setJoinError(reason);
        rtcRef.current?.destroy();
        rtcRef.current = null;
        signalingRef.current?.disconnect();
        signalingRef.current = null;
        setIsConnected(false);
        setPeers([]);
        break;
      }
      case 'mute': {
        const payload = msg.payload as { peerId: string };
        mutedPeersRef.current.add(payload.peerId);
        if (payload.peerId === localPeerRef.current?.id) {
          isHostMutedRef.current = true;
          setIsHostMuted(true);
          setIsMuted(true);
          if (rtcRef.current?.isMicOn) {
            rtcRef.current.setMicEnabled(false);
            setIsMicOn(false);
            setLocalPeer(prev => (prev ? { ...prev, micOn: false } : prev));
            setPeers(prev => prev.map(p => (p.id === localPeerRef.current?.id ? { ...p, micOn: false } : p)));
            signalingRef.current?.send({ type: 'mic-status', from: localPeerRef.current.id, payload: { micOn: false } });
            rtcRef.current?.broadcast({ type: 'mic-status', from: localPeerRef.current.id, payload: { micOn: false } });
          }
          addSystemMessage('🔇 Kamu di-mute oleh host. Mikrofon dinonaktifkan.');
        }
        setPeers(prev => prev.map(p => (p.id === payload.peerId ? { ...p, isMuted: true } : p)));
        break;
      }
      case 'unmute': {
        const payload = msg.payload as { peerId: string };
        mutedPeersRef.current.delete(payload.peerId);
        if (payload.peerId === localPeerRef.current?.id) {
          isHostMutedRef.current = false;
          setIsHostMuted(false);
          setIsMuted(false);
          addSystemMessage('🔊 Host membuka mute kamu. Kamu sekarang dapat berbicara.');
        }
        setPeers(prev => prev.map(p => (p.id === payload.peerId ? { ...p, isMuted: false } : p)));
        break;
      }
      case 'mic-status': {
        const payload = msg.payload as { micOn: boolean };
        setPeers(prev => prev.map(p => (p.id === msg.from ? { ...p, micOn: payload.micOn } : p)));
        break;
      }
      case 'transfer-host': {
        const payload = msg.payload as { newHostId: string };
        hostIdRef.current = payload.newHostId;
        const iAmHost = payload.newHostId === localPeerRef.current?.id;
        setIsHost(iAmHost);
        isHostRef.current = iAmHost;
        setLocalPeer(prev => (prev ? { ...prev, isHost: iAmHost } : prev));
        setPeers(prev => prev.map(p => ({ ...p, isHost: p.id === payload.newHostId })));
        if (iAmHost) {
          addSystemMessage('👑 Kamu sekarang menjadi Host!');
          playNotificationSound();
        } else {
          addSystemMessage('👑 Host dipindahkan ke peserta lain.');
        }
        break;
      }
      default:
        break;

      case 'room-theme': {
        const payload = msg.payload as { theme: string };
        if (payload.theme) {
          const newTheme = payload.theme as RoomTheme;
          setRoomThemeState(newTheme);
          roomThemeRef.current = newTheme;
          const found = ROOM_THEMES.find(t => t.id === newTheme);
          if (found) {
            addSystemMessage(`🎨 Suasana room disinkronkan ke ${found.name}`);
          }
        }
        break;
      }
    }
  }, [addSystemMessage]);

  const joinRoom = useCallback((roomId: string, name: string, password = '', initialIsHost = false, initialTheme?: RoomTheme) => {
    setJoinError(null);
    if (initialTheme) {
      setRoomThemeState(initialTheme);
      roomThemeRef.current = initialTheme;
    }

    // Clean up previous signaling / rtc instances if re-joining
    if (signalingRef.current) {
      try {
        signalingRef.current.disconnect();
      } catch {}
      signalingRef.current = null;
    }
    if (rtcRef.current) {
      try {
        rtcRef.current.destroy();
      } catch {}
      rtcRef.current = null;
    }

    const peerId = generatePeerId();
    const peer: Peer = {
      id: peerId,
      name,
      avatar: name,
      isHost: initialIsHost,
      isMuted: false,
      joinedAt: Date.now(),
      achievements: [],
      stats: { messageCount: 0, reactionCount: 0, laughCount: 0, spoilerCount: 0, silentMinutes: 0, sceneRatings: [] },
    };

    setIsHost(initialIsHost);
    isHostRef.current = initialIsHost;
    setLocalPeer(peer);
    localPeerRef.current = peer;
    peersRef.current.clear();
    peersRef.current.set(peerId, peer);
    setPeers([peer]);

    const signalingHandlers = {
      onMessage: handleDataMessage,
      onOpen: () => {
        setIsConnected(true);
        addSystemMessage(`${name} bergabung ke room`);
        if (initialTheme && initialIsHost) {
          signalingRef.current?.send({
            type: 'room-theme',
            from: peerId,
            payload: { theme: initialTheme },
          });
        }
        signalingRef.current?.send({
          type: 'join',
          from: peerId,
          payload: { name, isHost: initialIsHost },
        });
      },
      onClose: () => setIsConnected(false),
      onError: () => {},
      onRoomState: (state: RoomState, serverPeers: Peer[], self?: { peerId: string; isHost: boolean; hasPassword: boolean }) => {
        handleDataMessage({
          type: 'room-state',
          from: 'server',
          payload: { room: state, peers: serverPeers, isHost: self?.isHost, yourId: self?.peerId, hasPassword: self?.hasPassword },
        });
      },
    };

    const signalingUrl = process.env.NEXT_PUBLIC_SIGNALING_URL;
    const signaling: ISignalingClient = signalingUrl
      ? new SignalingClient({
          url: signalingUrl,
          roomId,
          peerId,
          name,
          isHost: initialIsHost,
          password: password || undefined,
          handlers: signalingHandlers,
        })
      : new DemoSignalingClient({
          roomId,
          peerId,
          handlers: signalingHandlers,
        });

    signalingRef.current = signaling;
    signaling.connect();

    const rtc = new WebRTCManager({
      localId: peerId,
      onTrack: (stream, fromPeerId) => {
        // Only the server-designated host may take over the cinema screen.
        // If no host id is known (demo signaling), accept the stream.
        const hostId = hostIdRef.current;
        if (!hostId || fromPeerId === hostId) setRemoteStream(stream);
      },
      onVoiceTrack: (stream, fromPeerId) => {
        setVoiceStreams(prev => ({ ...prev, [fromPeerId]: stream }));
      },
      onData: handleDataMessage,
      onDisconnect: (disconnectedId) => {
        const leavingPeer = peersRef.current.get(disconnectedId);
        const leavingName = leavingPeer?.name || 'Seorang teman';
        peersRef.current.delete(disconnectedId);
        setPeers(Array.from(peersRef.current.values()));
        setVoiceStreams(prev => {
          if (!prev[disconnectedId]) return prev;
          const copy = { ...prev };
          delete copy[disconnectedId];
          return copy;
        });
        addSystemMessage(`🚪 ${leavingName} keluar dari room`);
      },
      sendSignal: (msg) => signaling.send(msg),
    });

    rtcRef.current = rtc;
  }, [handleDataMessage, addSystemMessage]);

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const leaveRoom = useCallback(() => {
    rtcRef.current?.destroy();
    signalingRef.current?.disconnect();
    setIsConnected(false);
    setIsMicOn(false);
    setVoiceStreams({});
    setWaitingPeers([]);
    setIsWaiting(false);
    hostIdRef.current = undefined;
    peersRef.current.clear();
    setPeers([]);
    setMessages([]);
    setLocalPeer(null);
  }, []);

  const sendMessage = useCallback((text: string, isSpoiler = false) => {
    if (!localPeer || isMuted || !text.trim()) return;
    const msg: ChatMessage = {
      id: `msg-${Date.now()}-${Math.random().toString(36).slice(2)}`,
      peerId: localPeer.id,
      peerName: localPeer.name,
      text: text.trim(),
      timestamp: Date.now(),
      isSpoiler,
      isPinned: false,
      type: 'text',
    };
    setMessages(prev => {
      if (prev.some(m => m.id === msg.id)) return prev;
      return [...prev, msg];
    });
    rtcRef.current?.broadcast({ type: 'chat', from: localPeer.id, payload: msg });
    signalingRef.current?.send({ type: 'chat', from: localPeer.id, payload: msg });

    statsRef.current.messageCount++;
    if (/spoiler/i.test(text)) statsRef.current.spoilerCount++;
    const laughEmojis = text.match(/[😂🤣😆💀]/g);
    if (laughEmojis) statsRef.current.laughCount += laughEmojis.length;
    checkAchievements(statsRef.current, localPeer);
  }, [localPeer, isMuted, checkAchievements]);

  const sendReaction = useCallback((emoji: string) => {
    if (!localPeer) return;
    const reaction: Reaction = {
      id: `rxn-${Date.now()}-${Math.random().toString(36).slice(2)}`,
      emoji,
      peerId: localPeer.id,
      x: 20 + Math.random() * 60,
      timestamp: Date.now(),
    };
    setReactions(prev => [...prev, reaction]);
    rtcRef.current?.broadcast({ type: 'reaction', from: localPeer.id, payload: reaction });
    signalingRef.current?.send({ type: 'reaction', from: localPeer.id, payload: reaction });
    setTimeout(() => setReactions(prev => prev.filter(r => r.id !== reaction.id)), 3000);

    statsRef.current.reactionCount++;
    if (['😂', '🤣', '💀'].includes(emoji)) statsRef.current.laughCount++;
    checkAchievements(statsRef.current, localPeer);
  }, [localPeer, checkAchievements]);

  const playSoundboard = useCallback((soundId: string) => {
    if (!localPeer) return;
    playSoundEffect(soundId);
    rtcRef.current?.broadcast({ type: 'soundboard', from: localPeer.id, payload: { soundId, peerName: localPeer.name } });
    signalingRef.current?.send({ type: 'soundboard', from: localPeer.id, payload: { soundId, peerName: localPeer.name } });
    addSystemMessage(`🔊 ${localPeer.name} memainkan: ${soundId}`);
  }, [localPeer, addSystemMessage]);

  const startCapture = useCallback(async () => {
    if (!rtcRef.current) return false;
    const captureResult = await rtcRef.current.startScreenCapture(() => {
      setLocalStream(null);
      localStreamRef.current = null;
      addSystemMessage('📺 Berbagi layar / film telah dihentikan');
    });
    if (captureResult) {
      const { stream, hasAudio } = captureResult;
      setLocalStream(stream);
      localStreamRef.current = stream;
      rtcRef.current.replaceTrack(stream);



      if (hasAudio) {
        addSystemMessage('🔊 Layar & Audio Tab aktif! Peserta dapat mendengar suara film.');
      } else {
        addSystemMessage('⚠️ Peringatan: Audio tab TIDAK terdeteksi! Jika ingin penonton mendengar suara film, pilih "Tab Chrome" lalu centang "Also share tab audio".');
      }

      // Renegotiate stream to all peers in the room
      peers.forEach(p => {
        if (p.id !== localPeerRef.current?.id) {
          rtcRef.current?.createOffer(p.id);
        }
      });
      return true;
    }
    return false;
  }, [peers, addSystemMessage]);

  const stopCapture = useCallback(() => {
    rtcRef.current?.stopScreenCapture();
    setLocalStream(null);
    localStreamRef.current = null;
  }, []);

  const syncPlayback = useCallback((action: 'play' | 'pause' | 'seek', currentTime?: number) => {
    if (!localPeer || !isHost) return;
    const payload = { action, currentTime };
    rtcRef.current?.broadcast({ type: 'sync', from: localPeer.id, payload });
    signalingRef.current?.send({ type: 'sync', from: localPeer.id, payload });
  }, [localPeer, isHost]);

  const kickPeer = useCallback((peerId: string) => {
    if (!isHost || !localPeer) return;
    rtcRef.current?.broadcast({ type: 'kick', from: localPeer.id, payload: { peerId } });
    signalingRef.current?.send({ type: 'kick', from: localPeer.id, payload: { peerId } });
    rtcRef.current?.removePeer(peerId);
    setPeers(prev => prev.filter(p => p.id !== peerId));
    addSystemMessage(`🚫 Peer di-kick dari room`);
  }, [isHost, localPeer, addSystemMessage]);

  const mutePeer = useCallback((peerId: string) => {
    if (!isHost || !localPeer) return;
    rtcRef.current?.broadcast({ type: 'mute', from: localPeer.id, payload: { peerId } });
    signalingRef.current?.send({ type: 'mute', from: localPeer.id, payload: { peerId } });
    setPeers(prev => prev.map(p => (p.id === peerId ? { ...p, isMuted: true } : p)));
    addSystemMessage(`🔇 Peserta di-mute`);
  }, [isHost, localPeer, addSystemMessage]);

  const unmutePeer = useCallback((peerId: string) => {
    if (!isHost || !localPeer) return;
    rtcRef.current?.broadcast({ type: 'unmute', from: localPeer.id, payload: { peerId } });
    signalingRef.current?.send({ type: 'unmute', from: localPeer.id, payload: { peerId } });
    setPeers(prev => prev.map(p => (p.id === peerId ? { ...p, isMuted: false } : p)));
    addSystemMessage(`🔊 Peserta di-unmute`);
  }, [isHost, localPeer, addSystemMessage]);

  const transferHost = useCallback((peerId: string) => {
    if (!isHost || !localPeer) return;
    setIsHost(false);
    rtcRef.current?.broadcast({ type: 'transfer-host', from: localPeer.id, payload: { newHostId: peerId } });
    signalingRef.current?.send({ type: 'transfer-host', from: localPeer.id, payload: { newHostId: peerId } });
    addSystemMessage(`👑 Host ditransfer`);
  }, [isHost, localPeer, addSystemMessage]);

  const approvePeer = useCallback((peerId: string) => {
    setWaitingPeers(prev => prev.filter(p => p.id !== peerId));
    signalingRef.current?.send({ type: 'approve', from: localPeer?.id || '', to: peerId, payload: {} });
  }, [localPeer]);

  const rejectPeer = useCallback((peerId: string) => {
    setWaitingPeers(prev => prev.filter(p => p.id !== peerId));
    signalingRef.current?.send({ type: 'reject', from: localPeer?.id || '', to: peerId, payload: {} });
  }, [localPeer]);

  const toggleBioskopMode = useCallback(() => {
    if (!isHost || !localPeer) return;
    const newState = !bioskopMode;
    setBioskopMode(newState);
    rtcRef.current?.broadcast({ type: 'bioskop', from: localPeer.id, payload: newState });
    signalingRef.current?.send({ type: 'bioskop', from: localPeer.id, payload: newState });
    addSystemMessage(newState ? '🎬 Mode Bioskop diaktifkan!' : '💡 Mode Bioskop dimatikan');
  }, [isHost, localPeer, bioskopMode, addSystemMessage]);

  const toggleIntermission = useCallback(() => {
    if (!isHost || !localPeer) return;
    const newState = !intermission;
    setIntermission(newState);
    rtcRef.current?.broadcast({ type: 'intermission', from: localPeer.id, payload: newState });
    signalingRef.current?.send({ type: 'intermission', from: localPeer.id, payload: newState });
    addSystemMessage(newState ? '⏸️ INTERMISSION — ambil camilan!' : '▶️ Film dilanjutkan!');
  }, [isHost, localPeer, intermission, addSystemMessage]);

  const voteVibe = useCallback((vibe: VibeVote['vibe']) => {
    if (!localPeer) return;
    const vote: VibeVote = { peerId: localPeer.id, vibe };
    setVibeVotes(prev => [...prev.filter(v => v.peerId !== localPeer.id), vote]);
    rtcRef.current?.broadcast({ type: 'vibe-vote', from: localPeer.id, payload: vote });
    signalingRef.current?.send({ type: 'vibe-vote', from: localPeer.id, payload: vote });
  }, [localPeer]);

  const rateScene = useCallback((rating: number) => {
    if (!localPeer) return;
    const sr: SceneRating = { peerId: localPeer.id, rating, timestamp: Date.now() };
    setSceneRatings(prev => [...prev, sr]);
    rtcRef.current?.broadcast({ type: 'scene-rating', from: localPeer.id, payload: sr });
    signalingRef.current?.send({ type: 'scene-rating', from: localPeer.id, payload: sr });
    statsRef.current.sceneRatings.push(rating);
    checkAchievements(statsRef.current, localPeer);
  }, [localPeer, checkAchievements]);

  const spinWheel = useCallback(() => {
    if (!isHost || !localPeer || peers.length < 2) return;
    const otherPeers = peers.filter(p => p.id !== localPeer.id);
    const winner = otherPeers[Math.floor(Math.random() * otherPeers.length)];
    const challenge = SPIN_CHALLENGES[Math.floor(Math.random() * SPIN_CHALLENGES.length)];
    const result: SpinWheelResult = { winner: winner.name, challenge };
    setSpinResult(result);
    rtcRef.current?.broadcast({ type: 'spin-wheel', from: localPeer.id, payload: result });
    signalingRef.current?.send({ type: 'spin-wheel', from: localPeer.id, payload: result });
    addSystemMessage(`🎡 ${winner.name} harus: ${challenge}`);
    playNotificationSound();
  }, [isHost, localPeer, peers, addSystemMessage]);

  const setRoomTheme = useCallback((theme: RoomTheme) => {
    setRoomThemeState(theme);
    roomThemeRef.current = theme;
    if (localPeerRef.current) {
      rtcRef.current?.broadcast({ type: 'room-theme', from: localPeerRef.current.id, payload: { theme } });
      signalingRef.current?.send({ type: 'room-theme', from: localPeerRef.current.id, payload: { theme } });
      const found = ROOM_THEMES.find(t => t.id === theme);
      if (found) {
        addSystemMessage(`🎨 Kamu mengubah suasana room ke ${found.name}`);
      }
    }
  }, [addSystemMessage]);

  const pinMessage = useCallback((messageId: string) => {
    setMessages(prev => prev.map(m => m.id === messageId ? { ...m, isPinned: !m.isPinned } : m));
  }, []);

  const toggleMute = useCallback(() => {
    setIsMuted(prev => !prev);
  }, []);

  const toggleMic = useCallback(async () => {
    if (isHostMutedRef.current) {
      addSystemMessage('🔇 Kamu sedang di-mute oleh host. Hanya host yang dapat mengizinkan kamu berbicara.');
      return false;
    }
    if (!rtcRef.current || !localPeerRef.current) return false;
    const active = await rtcRef.current.toggleMic();
    setIsMicOn(active);
    setLocalPeer(prev => (prev ? { ...prev, micOn: active } : prev));
    setPeers(prev => prev.map(p => (p.id === localPeerRef.current?.id ? { ...p, micOn: active } : p)));

    const payload = { micOn: active };
    rtcRef.current.broadcast({ type: 'mic-status', from: localPeerRef.current.id, payload });
    signalingRef.current?.send({ type: 'mic-status', from: localPeerRef.current.id, payload });
    addSystemMessage(active ? '🎙️ Mikrofon aktif' : '🔇 Mikrofon dimatikan');
    return active;
  }, [addSystemMessage]);

  // Silent watcher tracking
  useEffect(() => {
    if (!localPeer) return;
    const interval = setInterval(() => {
      statsRef.current.silentMinutes++;
      checkAchievements(statsRef.current, localPeer);
    }, 60000);
    return () => clearInterval(interval);
  }, [localPeer, checkAchievements]);

  // Cleanup
  useEffect(() => () => { rtcRef.current?.destroy(); signalingRef.current?.disconnect(); }, []);

  const clearJoinError = useCallback(() => {
    setJoinError(null);
  }, []);

  return {
    peers, messages, reactions, localPeer, isHost, isConnected,
    remoteStream, localStream, bioskopMode, intermission,
    vibeVotes, sceneRatings, spinResult, roomTheme, waitingPeers, isMuted, isHostMuted,
    isMicOn, voiceStreams, joinError, isWaiting, clearJoinError,
    joinRoom, leaveRoom, sendMessage, sendReaction, playSoundboard,
    startCapture, stopCapture, syncPlayback,
    kickPeer, mutePeer, unmutePeer, transferHost, approvePeer, rejectPeer,
    toggleBioskopMode, toggleIntermission, voteVibe, rateScene, spinWheel,
    setRoomTheme, pinMessage, toggleMute, toggleMic,
  };
}
