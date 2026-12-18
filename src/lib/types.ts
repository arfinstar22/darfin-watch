export interface RoomState {
  id: string;
  name: string;
  hostId: string;
  password?: string;
  theme: RoomTheme;
  maxPeers: number;
  createdAt: number;
  bioskopMode: boolean;
  intermission: boolean;
}

export interface Peer {
  id: string;
  name: string;
  avatar: string;
  isHost: boolean;
  isMuted: boolean;
  micOn?: boolean;
  isSpeaking?: boolean;
  joinedAt: number;
  achievements: Achievement[];
  stats: PeerStats;
}

export interface PeerStats {
  messageCount: number;
  reactionCount: number;
  laughCount: number;
  spoilerCount: number;
  silentMinutes: number;
  sceneRatings: number[];
}

export interface ChatMessage {
  id: string;
  peerId: string;
  peerName: string;
  text: string;
  timestamp: number;
  isSpoiler: boolean;
  isPinned: boolean;
  type: 'text' | 'system' | 'soundboard' | 'achievement';
}

export interface Reaction {
  id: string;
  emoji: string;
  peerId: string;
  x: number;
  timestamp: number;
}

export interface Achievement {
  id: string;
  name: string;
  icon: string;
  description: string;
  unlockedAt?: number;
}

export type RoomTheme = 'default' | 'cinema' | 'retro' | 'neon' | 'cozy' | 'space';

export interface SyncCommand {
  type: 'play' | 'pause' | 'seek' | 'sync-request';
  timestamp?: number;
  currentTime?: number;
}

export interface SignalingMessage {
  type: 'offer' | 'answer' | 'ice-candidate' | 'join' | 'leave' | 'kick' | 'mute' | 'unmute' |
        'transfer-host' | 'approve' | 'reject' | 'chat' | 'reaction' | 'sync' |
        'soundboard' | 'vibe-vote' | 'scene-rating' | 'achievement' | 'bioskop' |
        'intermission' | 'spin-wheel' | 'room-state' | 'peer-list' | 'waiting' | 'peer-announce' | 'mic-status' | 'room-theme' | 'stream-meta' |
        'approved' | 'waiting-peer' | 'waiting-peer-remove';
  from: string;
  to?: string;
  payload: unknown;
}

export interface VibeVote {
  peerId: string;
  vibe: '🔥' | '😴' | '😱' | '😂' | '🥰' | '😤';
}

export interface SceneRating {
  peerId: string;
  rating: number;
  timestamp: number;
}

export interface SpinWheelResult {
  winner: string;
  challenge: string;
}

export const ACHIEVEMENTS: Achievement[] = [
  { id: 'laugh-master', name: 'Paling Banyak Ketawa', icon: '😂', description: 'Kirim 50+ emoji ketawa' },
  { id: 'spoiler-alert', name: 'Spoiler Alert!', icon: '🚨', description: 'Kirim 5+ pesan spoiler' },
  { id: 'silent-watcher', name: 'Silent Watcher', icon: '👻', description: '30 menit tanpa chat' },
  { id: 'chat-king', name: 'Chat King', icon: '👑', description: 'Kirim 100+ pesan' },
  { id: 'reaction-bomb', name: 'Reaction Bomb', icon: '💣', description: 'Kirim 30+ reaksi' },
  { id: 'first-blood', name: 'First!', icon: '⚡', description: 'Orang pertama yang chat' },
  { id: 'night-owl', name: 'Night Owl', icon: '🦉', description: 'Nonton lewat jam 2 pagi' },
  { id: 'critic', name: 'Film Critic', icon: '🎬', description: 'Rating 10+ scene' },
  { id: 'dj', name: 'Party DJ', icon: '🎧', description: 'Mainkan 10+ soundboard' },
  { id: 'popcorn-lord', name: 'Popcorn Lord', icon: '🍿', description: 'Aktifkan bioskop mode 3x' },
];

export const ROOM_THEMES: { id: RoomTheme; name: string; icon: string; colors: { bg: string; accent: string } }[] = [
  { id: 'default', name: 'Default', icon: '🎨', colors: { bg: '#0a0a1a', accent: '#8b5cf6' } },
  { id: 'cinema', name: 'Cinema', icon: '🎬', colors: { bg: '#0c0c0c', accent: '#e11d48' } },
  { id: 'retro', name: 'Retro VHS', icon: '📼', colors: { bg: '#1a0a2e', accent: '#ff6b35' } },
  { id: 'neon', name: 'Neon City', icon: '🌆', colors: { bg: '#0a0020', accent: '#00ff88' } },
  { id: 'cozy', name: 'Cozy Night', icon: '🕯️', colors: { bg: '#1a1408', accent: '#f59e0b' } },
  { id: 'space', name: 'Deep Space', icon: '🚀', colors: { bg: '#000010', accent: '#3b82f6' } },
];

export const SOUNDBOARD_SOUNDS: { id: string; label: string; emoji: string }[] = [
  { id: 'anjir', label: 'Anjir!', emoji: '😱' },
  { id: 'wkwk', label: 'Wkwkwk', emoji: '🤣' },
  { id: 'gila', label: 'Gila!', emoji: '🤯' },
  { id: 'aduh', label: 'Aduh', emoji: '😩' },
  { id: 'mantap', label: 'Mantap!', emoji: '🔥' },
  { id: 'kaget', label: 'KAGET!', emoji: '😨' },
  { id: 'sedih', label: 'Sedih', emoji: '😢' },
  { id: 'cie', label: 'Ciee~', emoji: '😏' },
  { id: 'horor', label: 'Serem!', emoji: '👻' },
  { id: 'ngakak', label: 'NGAKAK', emoji: '💀' },
  { id: 'gas', label: 'GAS!', emoji: '⚡' },
  { id: 'bruh', label: 'Bruh', emoji: '🗿' },
];

export const SPIN_CHALLENGES = [
  'Ceritain plot filmnya pakai gaya MC dangdut',
  'React berlebihan 30 detik ke depan',
  'Chat pakai bahasa Shakespeare 5 menit',
  'Tebak dialog selanjutnya',
  'Review scene terakhir ala food vlogger',
  'Kasih spoiler palsu ke sebelah',
  'Nyanyi theme song film ini',
  'Bikin meme dari scene terakhir',
  'Roleplay jadi karakter favorit 2 menit',
  'Silent mode 3 menit — no chat no reaction',
];

export const QUICK_REACTIONS = ['😂', '😱', '🔥', '❤️', '👏', '💀', '😭', '🤯', '🍿', '⚡'];
