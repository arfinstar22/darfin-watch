export function generateRoomId(): string {
  const chars = 'abcdefghjkmnpqrstuvwxyz23456789';
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, b => chars[b % chars.length]).join('');
}

export function generatePeerId(): string {
  return crypto.randomUUID?.() ?? `peer-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function formatTime(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);
  if (h > 0) return `${h}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export function timeAgo(timestamp: number): string {
  const diff = Date.now() - timestamp;
  if (diff < 60000) return 'baru saja';
  if (diff < 3600000) return `${Math.floor(diff / 60000)}m lalu`;
  if (diff < 86400000) return `${Math.floor(diff / 3600000)}j lalu`;
  return `${Math.floor(diff / 86400000)}h lalu`;
}

const AVATAR_COLORS: [string, string][] = [
  ['#8b5cf6', '#6d28d9'],
  ['#06b6d4', '#0891b2'],
  ['#ec4899', '#db2777'],
  ['#f59e0b', '#d97706'],
  ['#22c55e', '#16a34a'],
  ['#3b82f6', '#2563eb'],
  ['#ef4444', '#dc2626'],
  ['#14b8a6', '#0d9488'],
];

export function getAvatarColor(name: string): [string, string] {
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = ((hash << 5) - hash + name.charCodeAt(i)) | 0;
  return AVATAR_COLORS[Math.abs(hash) % AVATAR_COLORS.length];
}

export function getInitials(name: string): string {
  return name.split(/\s+/).map(w => w[0]).join('').toUpperCase().slice(0, 2) || '?';
}

export function copyToClipboard(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    return navigator.clipboard.writeText(text).then(() => true).catch(() => fallbackCopy(text));
  }
  return Promise.resolve(fallbackCopy(text));
}

function fallbackCopy(text: string): boolean {
  try {
    const el = document.createElement('textarea');
    el.value = text;
    el.style.position = 'fixed';
    el.style.opacity = '0';
    document.body.appendChild(el);
    el.select();
    const success = document.execCommand('copy');
    document.body.removeChild(el);
    return success;
  } catch {
    return false;
  }
}

// Web Audio API soundboard — no file uploads needed
let audioContext: AudioContext | null = null;
function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!audioContext) {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (AudioCtx) audioContext = new AudioCtx();
  }
  if (audioContext && audioContext.state === 'suspended') {
    audioContext.resume().catch(() => {});
  }
  return audioContext;
}

export function playSoundEffect(type: string): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.connect(gain);
  gain.connect(ctx.destination);

  const effects: Record<string, () => void> = {
    anjir: () => { osc.type = 'sawtooth'; osc.frequency.setValueAtTime(300, ctx.currentTime); osc.frequency.exponentialRampToValueAtTime(100, ctx.currentTime + 0.3); gain.gain.setValueAtTime(0.3, ctx.currentTime); gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.3); },
    wkwk: () => { osc.type = 'square'; osc.frequency.setValueAtTime(400, ctx.currentTime); osc.frequency.setValueAtTime(500, ctx.currentTime + 0.1); osc.frequency.setValueAtTime(400, ctx.currentTime + 0.2); osc.frequency.setValueAtTime(500, ctx.currentTime + 0.3); gain.gain.setValueAtTime(0.2, ctx.currentTime); gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.4); },
    gila: () => { osc.type = 'sine'; osc.frequency.setValueAtTime(200, ctx.currentTime); osc.frequency.exponentialRampToValueAtTime(800, ctx.currentTime + 0.2); gain.gain.setValueAtTime(0.3, ctx.currentTime); gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.3); },
    aduh: () => { osc.type = 'sine'; osc.frequency.setValueAtTime(600, ctx.currentTime); osc.frequency.exponentialRampToValueAtTime(200, ctx.currentTime + 0.5); gain.gain.setValueAtTime(0.2, ctx.currentTime); gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.5); },
    mantap: () => { osc.type = 'triangle'; osc.frequency.setValueAtTime(300, ctx.currentTime); osc.frequency.exponentialRampToValueAtTime(600, ctx.currentTime + 0.15); osc.frequency.setValueAtTime(400, ctx.currentTime + 0.2); osc.frequency.exponentialRampToValueAtTime(800, ctx.currentTime + 0.35); gain.gain.setValueAtTime(0.3, ctx.currentTime); gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.4); },
    kaget: () => { osc.type = 'sawtooth'; osc.frequency.setValueAtTime(100, ctx.currentTime); osc.frequency.exponentialRampToValueAtTime(1200, ctx.currentTime + 0.1); gain.gain.setValueAtTime(0.4, ctx.currentTime); gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.2); },
    sedih: () => { osc.type = 'sine'; osc.frequency.setValueAtTime(440, ctx.currentTime); osc.frequency.exponentialRampToValueAtTime(330, ctx.currentTime + 0.8); gain.gain.setValueAtTime(0.15, ctx.currentTime); gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 1); },
    cie: () => { osc.type = 'sine'; osc.frequency.setValueAtTime(500, ctx.currentTime); osc.frequency.setValueAtTime(600, ctx.currentTime + 0.15); osc.frequency.setValueAtTime(700, ctx.currentTime + 0.3); gain.gain.setValueAtTime(0.2, ctx.currentTime); gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.5); },
    horor: () => { osc.type = 'sawtooth'; osc.frequency.setValueAtTime(80, ctx.currentTime); osc.frequency.exponentialRampToValueAtTime(60, ctx.currentTime + 1); gain.gain.setValueAtTime(0.15, ctx.currentTime); gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 1.2); },
    ngakak: () => { osc.type = 'square'; osc.frequency.setValueAtTime(300, ctx.currentTime); for (let i = 0; i < 6; i++) { osc.frequency.setValueAtTime(300 + (i % 2) * 200, ctx.currentTime + i * 0.08); } gain.gain.setValueAtTime(0.2, ctx.currentTime); gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.5); },
    gas: () => { osc.type = 'sawtooth'; osc.frequency.setValueAtTime(150, ctx.currentTime); osc.frequency.exponentialRampToValueAtTime(800, ctx.currentTime + 0.3); gain.gain.setValueAtTime(0.3, ctx.currentTime); gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.4); },
    bruh: () => { osc.type = 'sine'; osc.frequency.setValueAtTime(150, ctx.currentTime); osc.frequency.exponentialRampToValueAtTime(80, ctx.currentTime + 0.6); gain.gain.setValueAtTime(0.25, ctx.currentTime); gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.8); },
  };

  (effects[type] || effects.mantap)();
  osc.start();
  osc.stop(ctx.currentTime + 1.5);
}

export function playNotificationSound(): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.type = 'sine';
  osc.frequency.setValueAtTime(880, ctx.currentTime);
  osc.frequency.setValueAtTime(1100, ctx.currentTime + 0.1);
  gain.gain.setValueAtTime(0.1, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.2);
  osc.start();
  osc.stop(ctx.currentTime + 0.3);
}

export interface NameValidationResult {
  isValid: boolean;
  error?: string;
  cleanName: string;
}

const PROFANITY_WORDS = [
  'kontol', 'memek', 'anjing', 'babi', 'bangsat', 'bajingan', 'pantek',
  'itil', 'peli', 'pepek', 'ngentot', 'jembut', 'tai', 'asu', 'tolol',
  'goblok', 'idiot', 'bego', 'lonte', 'perek', 'kampret', 'ngewe',
  'tetek', 'toket', 'titit', 'colay', 'coli', 'bokep', 'jablay',
  'bencong', 'sange', 'bacot', 'kunyuk', 'pecun', 'fuck', 'shit',
  'asshole', 'bitch', 'dick', 'pussy', 'cunt', 'bastard', 'cock',
  'nude', 'porn', 'whore', 'slut', 'boobs'
];

export function validateDisplayName(rawName: string): NameValidationResult {
  const cleanName = (rawName || '').trim();

  if (!cleanName) {
    return { isValid: false, error: 'Nama wajib diisi sebelum masuk ke room.', cleanName: '' };
  }

  if (cleanName.length < 2) {
    return { isValid: false, error: 'Nama terlalu pendek, minimal 2 karakter.', cleanName };
  }

  if (cleanName.length > 25) {
    return { isValid: false, error: 'Nama terlalu panjang, maksimal 25 karakter.', cleanName };
  }

  // Cannot be purely digits
  if (/^\d+$/.test(cleanName)) {
    return { isValid: false, error: 'Nama tidak boleh hanya berupa angka.', cleanName };
  }

  // Must contain at least 2 alphabet letters
  const letterMatches = cleanName.match(/[a-zA-Z]/g);
  if (!letterMatches || letterMatches.length < 2) {
    return { isValid: false, error: 'Nama harus mengandung minimal 2 huruf.', cleanName };
  }

  // Absolutely NO symbols like *@$#%$#%$
  // Only standard human name characters allowed: letters, numbers (if mixed with letters), spaces, single quote, and hyphen
  if (/[^a-zA-Z0-9\s'-]/.test(cleanName)) {
    return {
      isValid: false,
      error: 'Nama tidak boleh mengandung simbol (*, @, $, #, %, dsb). Gunakan huruf asli.',
      cleanName,
    };
  }

  // Check for repetitive character spam (e.g. "aaaaa", "zzzzz")
  if (/(.)\1{3,}/i.test(cleanName.replace(/\s+/g, ''))) {
    return {
      isValid: false,
      error: 'Nama tidak boleh berupa pengulangan huruf sembarang.',
      cleanName,
    };
  }

  // Check for common keyboard mash
  const lowerNoSpace = cleanName.toLowerCase().replace(/[^a-z]/g, '');
  const keyboardMashes = ['asdf', 'qwerty', 'zxcv', 'qwer', 'asdfgh', 'hjkl', 'yuiop'];
  for (const mash of keyboardMashes) {
    if (lowerNoSpace === mash || (lowerNoSpace.length <= 8 && lowerNoSpace.includes(mash))) {
      return {
        isValid: false,
        error: 'Nama tidak boleh berupa ketikan acak / keyboard mash.',
        cleanName,
      };
    }
  }

  // Profanity check with leetspeak normalization
  const normalized = cleanName
    .toLowerCase()
    .replace(/0/g, 'o')
    .replace(/1/g, 'i')
    .replace(/3/g, 'e')
    .replace(/4/g, 'a')
    .replace(/5/g, 's')
    .replace(/8/g, 'b')
    .replace(/[^a-z]/g, '');

  for (const badWord of PROFANITY_WORDS) {
    if (normalized.includes(badWord)) {
      return {
        isValid: false,
        error: 'Nama mengandung kata yang tidak sopan. Mohon gunakan nama yang baik.',
        cleanName,
      };
    }
  }

  return { isValid: true, cleanName };
}

