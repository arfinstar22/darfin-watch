'use client';

import { useState, useCallback, useRef, useEffect } from 'react';
import type { Peer, ChatMessage, Reaction, Achievement, RoomTheme, SignalingMessage, PeerStats, VibeVote, SceneRating, SpinWheelResult, RoomState } from '@/lib/types';
import { ACHIEVEMENTS, SPIN_CHALLENGES, QUICK_REACTIONS } from '@/lib/types';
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

  // Actions
  joinRoom: (roomId: string, name: string, password: string, isHost?: boolean) => void;
  leaveRoom: () => void;
  sendMessage: (text: string, isSpoiler?: boolean) => void;
  sendReaction: (emoji: string) => void;
  playSoundboard: (soundId: string) => void;
  startCapture: () => Promise<boolean>;
  stopCapture: () => void;
  syncPlayback: (action: 'play' | 'pause' | 'seek', currentTime?: number) => void;
  kickPeer: (peerId: string) => void;
  mutePeer: (peerId: string) => void;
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
    setMessages(prev => [...prev, {
      id: `sys-${Date.now()}-${Math.random()}`,
      peerId: 'system',
      peerName: 'System',
      text,
      timestamp: Date.now(),
      isSpoiler: false,
      isPinned: false,
      type: 'system',
    }]);
  }, []);

  const handleDataMessage = useCallback((msg: SignalingMessage) => {
    switch (msg.type) {
      case 'join': {
        const payload = msg.payload as { name: string; isHost?: boolean };
        if (msg.from !== localPeerRef.current?.id) {
          setPeers(prev => {
            if (prev.some(p => p.id === msg.from)) return prev;
            return [...prev, {
              id: msg.from,
              name: payload?.name || 'Guest',
              avatar: payload?.name || 'Guest',
              isHost: !!payload?.isHost,
              isMuted: false,
              joinedAt: Date.now(),
              achievements: [],
              stats: { messageCount: 0, reactionCount: 0, laughCount: 0, spoilerCount: 0, silentMinutes: 0, sceneRatings: [] },
            }];
          });
          addSystemMessage(`👋 ${payload?.name || 'Teman'} bergabung ke room`);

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
          }
        }
        break;
      }

      case 'peer-announce': {
        const payload = msg.payload as { name: string; isHost?: boolean };
        if (msg.from !== localPeerRef.current?.id) {
          setPeers(prev => {
            if (prev.some(p => p.id === msg.from)) return prev;
            return [...prev, {
              id: msg.from,
              name: payload?.name || 'Guest',
              avatar: payload?.name || 'Guest',
              isHost: !!payload?.isHost,
              isMuted: false,
              joinedAt: Date.now(),
              achievements: [],
              stats: { messageCount: 0, reactionCount: 0, laughCount: 0, spoilerCount: 0, silentMinutes: 0, sceneRatings: [] },
            }];
          });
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
        rtcRef.current?.removePeer(msg.from);
        setPeers(prev => prev.filter(p => p.id !== msg.from));
        addSystemMessage(`🚪 Seorang teman keluar dari room`);
        break;
      }

      case 'room-state':
      case 'peer-list': {
        const payload = (msg.type === 'room-state' ? (msg.payload as { peers?: Array<{ id: string; name: string; isHost?: boolean }> })?.peers : msg.payload) as Array<{ id: string; name: string; isHost?: boolean }>;
        if (Array.isArray(payload)) {
          setPeers(prev => {
            const map = new Map<string, Peer>();
            if (localPeerRef.current) {
              map.set(localPeerRef.current.id, localPeerRef.current);
            }
            prev.forEach(p => map.set(p.id, p));
            payload.forEach(item => {
              if (item.id === localPeerRef.current?.id) return;
              if (!map.has(item.id)) {
                map.set(item.id, {
                  id: item.id,
                  name: item.name || 'Guest',
                  avatar: item.name || 'Guest',
                  isHost: !!item.isHost,
                  isMuted: false,
                  joinedAt: Date.now(),
                  achievements: [],
                  stats: { messageCount: 0, reactionCount: 0, laughCount: 0, spoilerCount: 0, silentMinutes: 0, sceneRatings: [] },
                });
              } else {
                const existing = map.get(item.id)!;
                if (item.name && item.name !== 'Guest') existing.name = item.name;
                if (typeof item.isHost === 'boolean') existing.isHost = item.isHost;
              }
            });
            return Array.from(map.values());
          });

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

      case 'chat': {
        const payload = msg.payload as ChatMessage;
        setMessages(prev => [...prev, payload]);
        break;
      }
      case 'reaction': {
        const payload = msg.payload as Reaction;
        setReactions(prev => [...prev, payload]);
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
        setSceneRatings(prev => [...prev, msg.payload as SceneRating]);
        break;
      }
      case 'spin-wheel': {
        setSpinResult(msg.payload as SpinWheelResult);
        addSystemMessage(`🎡 Spin the Wheel! ${(msg.payload as SpinWheelResult).winner} harus: ${(msg.payload as SpinWheelResult).challenge}`);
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
      case 'mute': {
        const payload = msg.payload as { peerId: string };
        if (payload.peerId === localPeerRef.current?.id) {
          setIsMuted(true);
          addSystemMessage('🔇 Kamu di-mute oleh host');
        }
        break;
      }
      case 'transfer-host': {
        const payload = msg.payload as { newHostId: string };
        if (payload.newHostId === localPeerRef.current?.id) {
          setIsHost(true);
          isHostRef.current = true;
          addSystemMessage('👑 Kamu sekarang menjadi Host!');
          playNotificationSound();
        }
        break;
      }
      default:
        break;
    }
  }, [addSystemMessage]);

  const joinRoom = useCallback((roomId: string, name: string, _password: string, initialIsHost = false) => {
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
    setPeers([peer]);

    const signalingHandlers = {
      onMessage: handleDataMessage,
      onOpen: () => {
        setIsConnected(true);
        addSystemMessage(`${name} bergabung ke room`);
        signalingRef.current?.send({
          type: 'join',
          from: peerId,
          payload: { name, isHost: initialIsHost },
        });
      },
      onClose: () => setIsConnected(false),
      onError: () => {},
      onRoomState: (state: RoomState, serverPeers: Peer[]) => {
        handleDataMessage({
          type: 'room-state',
          from: 'server',
          payload: { room: state, peers: serverPeers },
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
      onTrack: (stream) => setRemoteStream(stream),
      onData: handleDataMessage,
      onDisconnect: (disconnectedId) => {
        setPeers(prev => prev.filter(p => p.id !== disconnectedId));
        addSystemMessage(`Peer disconnected`);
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
    setMessages(prev => [...prev, msg]);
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
    const stream = await rtcRef.current.startScreenCapture(() => {
      setLocalStream(null);
      localStreamRef.current = null;
    });
    if (stream) {
      setLocalStream(stream);
      localStreamRef.current = stream;
      rtcRef.current.replaceTrack(stream);

      // Renegotiate stream to all peers in the room
      peers.forEach(p => {
        if (p.id !== localPeerRef.current?.id) {
          rtcRef.current?.createOffer(p.id);
        }
      });
      return true;
    }
    return false;
  }, [peers]);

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
  }, [isHost, localPeer]);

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
  }, []);

  const pinMessage = useCallback((messageId: string) => {
    setMessages(prev => prev.map(m => m.id === messageId ? { ...m, isPinned: !m.isPinned } : m));
  }, []);

  const toggleMute = useCallback(() => {
    setIsMuted(prev => !prev);
  }, []);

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

  return {
    peers, messages, reactions, localPeer, isHost, isConnected,
    remoteStream, localStream, bioskopMode, intermission,
    vibeVotes, sceneRatings, spinResult, roomTheme, waitingPeers, isMuted,
    joinRoom, leaveRoom, sendMessage, sendReaction, playSoundboard,
    startCapture, stopCapture, syncPlayback,
    kickPeer, mutePeer, transferHost, approvePeer, rejectPeer,
    toggleBioskopMode, toggleIntermission, voteVibe, rateScene, spinWheel,
    setRoomTheme, pinMessage, toggleMute,
  };
}
