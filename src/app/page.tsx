'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { generateRoomId, validateDisplayName } from '@/lib/utils';
import { ROOM_THEMES, RoomTheme } from '@/lib/types';
import { DarfinLogo } from '@/components/Logo';

interface FeatureItem {
  icon: string;
  tag: string;
  title: string;
  desc: string;
  gradient: string;
}

const FEATURES: FeatureItem[] = [
  {
    icon: '🖥️',
    tag: 'WebRTC P2P',
    title: 'Screen Capture Player',
    desc: 'Host memilih tab/window pemutar film via getDisplayMedia lalu dibroadcast langsung ke semua peer. Zero upload ke server.',
    gradient: 'from-purple-500/20 to-indigo-500/10',
  },
  {
    icon: '🔗',
    tag: 'Instant Access',
    title: 'Room & Link Unik',
    desc: 'Generate link room 8-karakter instan. Cukup bagikan link ke teman untuk langsung nonton bersama secara aman.',
    gradient: 'from-cyan-500/20 to-blue-500/10',
  },
  {
    icon: '🔄',
    tag: 'Sync Engine',
    title: 'Sinkronisasi Play/Seek',
    desc: 'Host mengontrol playback (play, pause, seek), semua peer tersinkron otomatis secara sub-detik lewat DataChannel.',
    gradient: 'from-emerald-500/20 to-teal-500/10',
  },
  {
    icon: '💬',
    tag: 'Realtime Chat',
    title: 'Live Chat & Spoiler Shield',
    desc: 'Kirim pesan realtime tanpa relay server. Fitur sensor spoiler built-in agar teman tidak sengaja membaca bocoran cerita.',
    gradient: 'from-pink-500/20 to-rose-500/10',
  },
  {
    icon: '🚀',
    tag: 'Social Vibe',
    title: 'Reaksi Emoji Melayang',
    desc: 'Ekspresikan perasaanmu dengan emoji melayang di atas layar film. Dilengkapi Vibe Meter agregat suasana penonton.',
    gradient: 'from-amber-500/20 to-orange-500/10',
  },
  {
    icon: '🔊',
    tag: 'Web Audio API',
    title: 'Soundboard Reaksi Lucu',
    desc: 'Suara reaksi khas lokal ("Anjir!", "Wkwkwk", "NGAKAK", "Plot Twist!") yang digenerate langsung oleh audio synthesizer browser.',
    gradient: 'from-violet-500/20 to-purple-500/10',
  },
  {
    icon: '🏆',
    tag: 'Gamification',
    title: 'Achievement Badges',
    desc: 'Dapatkan badge seru: Paling Banyak Ketawa, Spoiler Alert, Silent Watcher, Night Owl, hingga Master Critic.',
    gradient: 'from-yellow-500/20 to-amber-500/10',
  },
  {
    icon: '🍿',
    tag: 'Atmosphere',
    title: 'Mode Bioskop & Intermission',
    desc: 'Redupkan lampu antarmuka dengan Bioskop Mode, ganti kursor jadi popcorn, atau pasang jeda Intermission untuk ambil camilan.',
    gradient: 'from-red-500/20 to-pink-500/10',
  },
  {
    icon: '🎡',
    tag: 'Interactive',
    title: 'Spin the Wheel Challenge',
    desc: 'Putar roda tantangan seru buat teman yang nonton: tirukan dialog karakter, review film ala food vlogger, atau tebak ending.',
    gradient: 'from-sky-500/20 to-cyan-500/10',
  },
  {
    icon: '👑',
    tag: 'Host Control',
    title: 'Kontrol Penuh Host',
    desc: 'Host memegang kendali penuh: kick peer bermasalah, mute audio/chat, transfer kepemilikan host, dan approve peserta di waiting room.',
    gradient: 'from-purple-500/20 to-fuchsia-500/10',
  },
  {
    icon: '⭐',
    tag: 'Crowd Rating',
    title: 'Live Scene Rating',
    desc: 'Beri bintang 1-5 pada adegan penting secara realtime. Lihat rata-rata skor emosional penonton sepanjang film diputar.',
    gradient: 'from-orange-500/20 to-yellow-500/10',
  },
  {
    icon: '🎨',
    tag: 'Customization',
    title: '6 Tema Ruangan Sinematik',
    desc: 'Ubah suasana room sesuai genre film: Default Cyber, Cinema Classic, Retro VHS 80s, Neon City, Cozy Night, atau Deep Space.',
    gradient: 'from-indigo-500/20 to-violet-500/10',
  },
];

export default function LandingPage() {
  const router = useRouter();
  const [showCreate, setShowCreate] = useState(false);
  const [showJoin, setShowJoin] = useState(false);
  const [roomName, setRoomName] = useState('');
  const [userName, setUserName] = useState('');
  const [roomPassword, setRoomPassword] = useState('');
  const [joinRoomId, setJoinRoomId] = useState('');
  const [joinName, setJoinName] = useState('');
  const [selectedTheme, setSelectedTheme] = useState<RoomTheme>('default');
  const [showLegal, setShowLegal] = useState(false);
  const [createNameError, setCreateNameError] = useState<string | null>(null);
  const [joinNameError, setJoinNameError] = useState<string | null>(null);

  const handleCreate = () => {
    if (!roomName.trim()) return;
    const nameVal = validateDisplayName(userName);
    if (!nameVal.isValid) {
      setCreateNameError(nameVal.error || 'Nama tidak valid');
      return;
    }
    setCreateNameError(null);
    const roomId = generateRoomId();
    const params = new URLSearchParams({
      name: nameVal.cleanName,
      roomName: roomName.trim(),
      theme: selectedTheme,
      host: '1',
    });
    if (roomPassword.trim()) params.set('password', roomPassword.trim());
    router.push(`/room/${roomId}?${params}`);
  };

  const handleJoin = () => {
    if (!joinRoomId.trim()) return;
    const cleanId = joinRoomId.trim().replace(/^.*\/room\//, '').split('?')[0].trim();
    if (!cleanId) return;
    router.push(`/room/${cleanId}`);
  };

  return (
    <div className="min-h-screen w-full bg-[#070714] text-[#f1f5f9] relative overflow-x-hidden selection:bg-purple-600/40 selection:text-white flex flex-col items-center">
      {/* Background ambient lighting effects */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden" aria-hidden="true">
        <div className="absolute top-[-10%] left-1/2 -translate-x-1/2 w-[700px] h-[500px] sm:w-[1000px] sm:h-[600px] rounded-full bg-gradient-to-b from-purple-600/15 via-cyan-500/10 to-transparent blur-[140px]" />
        <div className="absolute top-[40%] -left-[10%] w-[380px] h-[380px] rounded-full bg-purple-700/10 blur-[100px]" />
        <div className="absolute bottom-[10%] -right-[10%] w-[420px] h-[420px] rounded-full bg-cyan-600/10 blur-[120px]" />
        <div className="absolute inset-0 bg-[radial-gradient(#1e1e38_1px,transparent_1px)] [background-size:24px_24px] opacity-25" />
      </div>

      {/* Top Navbar */}
      <header className="w-full relative z-20 border-b border-purple-500/15 bg-[#0a0a1a]/80 backdrop-blur-xl sticky top-0 flex justify-center">
        <nav className="w-full max-w-6xl px-4 sm:px-6 lg:px-8 h-16 sm:h-20 flex items-center justify-between">
          <a href="/" className="group flex items-center gap-3 focus:outline-none" aria-label="DarfinWatch Home">
            <DarfinLogo size="md" />
          </a>

          {/* Nav Right Actions */}
          <div className="flex items-center gap-2 sm:gap-3">
            <button
              onClick={() => setShowLegal(true)}
              className="text-xs sm:text-sm font-medium text-slate-400 hover:text-white transition-colors px-2.5 sm:px-3 py-1.5 rounded-lg hover:bg-white/5"
            >
              Legal & DMCA
            </button>
            <button
              onClick={() => setShowJoin(true)}
              className="hidden sm:inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-cyan-300 bg-cyan-950/40 hover:bg-cyan-900/50 border border-cyan-500/30 px-3.5 py-2 rounded-xl transition-all active:scale-95"
            >
              <span>🔗</span>
              <span>Gabung</span>
            </button>
            <button
              onClick={() => setShowCreate(true)}
              className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-white bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 px-3.5 sm:px-4 py-2 rounded-xl shadow-[0_0_20px_rgba(139,92,246,0.35)] transition-all hover:scale-[1.02] active:scale-[0.98]"
            >
              <span>🚀</span>
              <span>Buat Room</span>
            </button>
          </div>
        </nav>
      </header>

      {/* Main Content Area */}
      <main className="w-full max-w-6xl px-4 sm:px-6 lg:px-8 relative z-10 flex flex-col items-center">
        {/* Hero Section */}
        <section className="w-full pt-12 sm:pt-20 pb-16 sm:pb-24 flex flex-col items-center text-center">
          {/* Top Pill Badge */}
          <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-purple-900/40 border border-purple-500/30 text-purple-300 text-xs sm:text-sm font-medium mb-6 sm:mb-8 animate-bounce-in shadow-[0_0_15px_rgba(139,92,246,0.2)]">
            <span className="inline-block w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            <span>P2P WebRTC · Zero Server Upload · Encrypted</span>
          </div>

          {/* Main Hero Headline */}
          <h1 className="text-center font-black tracking-tight text-4xl sm:text-6xl md:text-7xl lg:text-8xl mb-6 sm:mb-8 leading-[1.08] max-w-4xl mx-auto">
            <span className="block text-white drop-shadow-[0_2px_10px_rgba(0,0,0,0.8)]">
              Nonton Bareng Teman
            </span>
            <span className="bg-gradient-to-r from-purple-400 via-cyan-400 to-teal-300 bg-clip-text text-transparent">
              Tanpa Batas Jarak.
            </span>
          </h1>

          {/* Subtitle */}
          <p className="text-center text-base sm:text-xl text-slate-300 max-w-2xl mx-auto mb-8 sm:mb-12 font-normal leading-relaxed px-2">
            Watch party peer-to-peer hingga 10 orang per room. Host capture layar player film apa saja, broadcast langsung ke teman via WebRTC dengan zero latency, chat interaktif, dan soundboard seru.
          </p>

          {/* Primary Action Buttons */}
          <div className="w-full flex flex-col sm:flex-row items-center justify-center gap-3.5 sm:gap-4 max-w-md sm:max-w-none mx-auto mb-10 sm:mb-14">
            <button
              onClick={() => setShowCreate(true)}
              id="create-room-btn"
              className="w-full sm:w-auto touch-target group relative flex items-center justify-center gap-3 px-8 py-4 rounded-2xl font-bold text-base sm:text-lg text-white bg-gradient-to-r from-purple-600 via-purple-700 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 border border-purple-400/40 shadow-[0_0_35px_rgba(139,92,246,0.45)] hover:shadow-[0_0_45px_rgba(139,92,246,0.6)] transition-all duration-300 hover:scale-[1.02] active:scale-[0.98]"
            >
              <span className="text-xl sm:text-2xl transition-transform group-hover:scale-125">🎬</span>
              <span>Buat Room Sekarang</span>
            </button>

            <button
              onClick={() => setShowJoin(true)}
              id="join-room-btn"
              className="w-full sm:w-auto touch-target group flex items-center justify-center gap-3 px-8 py-4 rounded-2xl font-bold text-base sm:text-lg text-slate-200 bg-[#12132b]/80 hover:bg-[#1a1b3d] border border-cyan-500/30 hover:border-cyan-400/60 transition-all duration-300 hover:scale-[1.02] active:scale-[0.98]"
            >
              <span className="text-xl sm:text-2xl transition-transform group-hover:scale-125">🔗</span>
              <span>Gabung via Kode</span>
            </button>
          </div>

          {/* Micro trust indicators */}
          <div className="w-full flex flex-wrap items-center justify-center gap-4 sm:gap-8 text-xs sm:text-sm text-slate-400 mb-12 sm:mb-16">
            <span className="flex items-center gap-1.5">
              <span className="text-purple-400">✓</span> Maksimal 10 Peers
            </span>
            <span className="flex items-center gap-1.5">
              <span className="text-cyan-400">✓</span> Tanpa Registrasi / Akun
            </span>
            <span className="flex items-center gap-1.5">
              <span className="text-emerald-400">✓</span> 100% Gratis & Open
            </span>
          </div>

          {/* Interactive Cinema Mockup Preview */}
          <div className="w-full max-w-4xl mx-auto rounded-3xl p-2 sm:p-3 bg-gradient-to-b from-purple-500/30 via-cyan-500/20 to-transparent border border-purple-500/30 shadow-[0_20px_60px_-15px_rgba(139,92,246,0.3)]">
            <div className="rounded-2xl bg-[#090a18] border border-slate-800 overflow-hidden text-left">
              {/* Fake player top bar */}
              <div className="h-10 sm:h-12 bg-[#0e1026] px-4 flex items-center justify-between border-b border-slate-800/80">
                <div className="flex items-center gap-2">
                  <div className="flex gap-1.5">
                    <div className="w-2.5 h-2.5 rounded-full bg-rose-500/80" />
                    <div className="w-2.5 h-2.5 rounded-full bg-amber-500/80" />
                    <div className="w-2.5 h-2.5 rounded-full bg-emerald-500/80" />
                  </div>
                  <span className="text-xs font-semibold text-slate-300 ml-2 hidden sm:inline">
                    🎬 DarfinWatch Cinema Room #DW-8821
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-2 py-0.5 rounded-full">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                    LIVE · 8 Peers
                  </span>
                </div>
              </div>

              {/* Fake screen theater viewport */}
              <div className="relative aspect-[16/9] sm:aspect-[21/9] bg-gradient-to-tr from-[#05060f] via-[#0f102e] to-[#080918] flex items-center justify-center overflow-hidden">
                {/* Cinema Screen Glow */}
                <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(139,92,246,0.25)_0%,transparent_70%)]" />

                {/* Floating Mockup Reactions */}
                <div className="absolute bottom-6 left-8 text-3xl animate-bounce">🍿</div>
                <div className="absolute bottom-16 right-16 text-3xl animate-pulse">🔥</div>
                <div className="absolute top-10 left-1/4 text-2xl animate-float">😂</div>
                <div className="absolute bottom-10 right-1/3 text-2xl animate-bounce">❤️</div>

                {/* Screen Content Showcase */}
                <div className="relative z-10 text-center px-4">
                  <div className="inline-flex items-center justify-center w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-purple-600/30 border border-purple-400/40 text-cyan-300 text-3xl sm:text-4xl shadow-[0_0_30px_rgba(6,182,212,0.4)] mb-3">
                    ▶
                  </div>
                  <p className="text-sm sm:text-base font-bold text-white tracking-wide">
                    Streaming Player Aktif
                  </p>
                  <p className="text-xs text-slate-400 mt-1">
                    Host: Darfin · Sync Playback Active · 1080p WebRTC Direct
                  </p>
                </div>

                {/* Bottom Overlay Controls */}
                <div className="absolute bottom-3 left-4 right-4 flex items-center justify-between text-xs text-slate-300 bg-black/60 backdrop-blur-md px-3 py-2 rounded-xl border border-white/10">
                  <div className="flex items-center gap-2">
                    <span className="text-purple-400 font-mono">01:24:45</span>
                    <div className="w-24 sm:w-48 h-1.5 rounded-full bg-slate-700 overflow-hidden">
                      <div className="w-2/3 h-full bg-gradient-to-r from-purple-500 to-cyan-400" />
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <span>⭐ 4.9/5 (18 votes)</span>
                    <span className="hidden sm:inline text-cyan-300">🔊 Soundboard: ON</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* How It Works Section */}
        <section className="w-full py-16 sm:py-24 border-t border-purple-500/10 flex flex-col items-center">
          <div className="text-center max-w-3xl mx-auto mb-12 sm:mb-16">
            <span className="text-xs sm:text-sm font-bold tracking-wider uppercase text-cyan-400">
              Simpel & Cepat
            </span>
            <h2 className="text-3xl sm:text-5xl font-black mt-2 mb-4 text-white">
              Cara Kerja DarfinWatch
            </h2>
            <p className="text-slate-400 text-sm sm:text-base">
              Hanya butuh 4 langkah mudah untuk mulai nonton bareng tanpa perlu install aplikasi tambahan.
            </p>
          </div>

          <div className="w-full grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
            {[
              {
                step: '01',
                icon: '🏠',
                title: 'Buat Room',
                desc: 'Tentukan nama room dan password opsional, dapatkan link unik 8-karakter instan.',
              },
              {
                step: '02',
                icon: '🖥️',
                title: 'Host Capture',
                desc: 'Host pilih jendela atau tab pemutar film (Netflix, web player, MP4 lokal) via browser.',
              },
              {
                step: '03',
                icon: '👥',
                title: 'Undang Teman',
                desc: 'Bagikan link room ke teman. Teman masuk waiting room dan diapprove oleh Host.',
              },
              {
                step: '04',
                icon: '🎉',
                title: 'Nonton Bareng!',
                desc: 'Nikmati sync video otomatis, live chat anti-spoiler, reaksi emoji, dan soundboard!',
              },
            ].map((item) => (
              <div
                key={item.step}
                className="group relative p-6 sm:p-7 rounded-2xl bg-[#0f1029]/70 border border-purple-500/20 hover:border-cyan-500/40 transition-all duration-300 card-hover text-left"
              >
                <div className="flex items-center justify-between mb-4">
                  <span className="text-2xl sm:text-3xl p-2.5 rounded-xl bg-purple-950/60 border border-purple-500/30">
                    {item.icon}
                  </span>
                  <span className="text-xs font-black tracking-widest text-cyan-400 font-mono px-2 py-0.5 rounded-md bg-cyan-950/50 border border-cyan-500/20">
                    STEP {item.step}
                  </span>
                </div>
                <h3 className="text-lg font-bold text-white mb-2 group-hover:text-cyan-300 transition-colors">
                  {item.title}
                </h3>
                <p className="text-xs sm:text-sm text-slate-400 leading-relaxed">
                  {item.desc}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* Complete Features Section */}
        <section className="w-full py-16 sm:py-24 border-t border-purple-500/10 flex flex-col items-center">
          <div className="text-center max-w-3xl mx-auto mb-12 sm:mb-16">
            <span className="text-xs sm:text-sm font-bold tracking-wider uppercase text-purple-400">
              Kaya Fitur
            </span>
            <h2 className="text-3xl sm:text-5xl font-black mt-2 mb-4 text-white">
              Semua yang Kamu Butuhkan
            </h2>
            <p className="text-slate-400 text-sm sm:text-base">
              Dirancang khusus untuk menghadirkan sensasi nobar bioskop yang hidup, privat, dan seru.
            </p>
          </div>

          <div className="w-full grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6">
            {FEATURES.map((f) => (
              <div
                key={f.title}
                className="group p-6 rounded-2xl bg-[#0e0f26]/80 border border-purple-500/15 hover:border-purple-400/40 transition-all duration-300 card-hover relative overflow-hidden text-left"
              >
                {/* Subtle card ambient highlight */}
                <div
                  className={`absolute top-0 right-0 w-32 h-32 bg-gradient-to-br ${f.gradient} blur-2xl pointer-events-none rounded-full`}
                />

                <div className="relative z-10">
                  <div className="flex items-center justify-between mb-4">
                    <span className="text-3xl group-hover:scale-110 transition-transform inline-block">
                      {f.icon}
                    </span>
                    <span className="text-[11px] font-semibold text-purple-300 bg-purple-950/60 border border-purple-500/30 px-2.5 py-0.5 rounded-full">
                      {f.tag}
                    </span>
                  </div>

                  <h3 className="text-base sm:text-lg font-bold text-white mb-2 group-hover:text-purple-300 transition-colors">
                    {f.title}
                  </h3>

                  <p className="text-xs sm:text-sm text-slate-400 leading-relaxed">
                    {f.desc}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* 6 Cinema Room Themes Showcase */}
        <section className="w-full py-16 sm:py-24 border-t border-purple-500/10 flex flex-col items-center">
          <div className="text-center max-w-3xl mx-auto mb-12">
            <span className="text-xs sm:text-sm font-bold tracking-wider uppercase text-cyan-400">
              Suasana Sinematik
            </span>
            <h2 className="text-3xl sm:text-5xl font-black mt-2 mb-4 text-white">
              6 Tema Ruangan Unik
            </h2>
            <p className="text-slate-400 text-sm sm:text-base">
              Sesuaikan palet warna room dengan genre film yang sedang kamu tonton bersama kawan.
            </p>
          </div>

          <div className="w-full grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 sm:gap-4">
            {ROOM_THEMES.map((theme) => (
              <button
                key={theme.id}
                type="button"
                onClick={() => {
                  setSelectedTheme(theme.id);
                  setShowCreate(true);
                }}
                className={`group p-4 rounded-2xl border text-center transition-all duration-200 hover:-translate-y-1.5 cursor-pointer flex flex-col items-center justify-between ${
                  selectedTheme === theme.id
                    ? 'bg-purple-950/40 border-purple-400 shadow-[0_0_20px_rgba(168,85,247,0.35)]'
                    : 'bg-[#0e0f26] hover:bg-[#151736] border-slate-800 hover:border-purple-400/50'
                }`}
                style={{ borderColor: selectedTheme === theme.id ? theme.colors.accent : theme.colors.accent + '40' }}
                title={`Pilih tema ${theme.name} & buat room`}
              >
                <div className="text-3xl mb-2 group-hover:scale-115 transition-transform">{theme.icon}</div>
                <div className="text-xs sm:text-sm font-bold text-white mb-2">{theme.name}</div>
                <div className="flex gap-1.5 justify-center items-center mb-2">
                  <span
                    className="w-3.5 h-3.5 rounded-full border border-white/20 shadow-sm"
                    style={{ background: theme.colors.bg }}
                    title="Background Color"
                  />
                  <span
                    className="w-3.5 h-3.5 rounded-full border border-white/20 shadow-sm"
                    style={{ background: theme.colors.accent }}
                    title="Accent Color"
                  />
                </div>
                <span className="text-[10px] font-bold text-purple-300 bg-purple-950/80 px-2 py-0.5 rounded-full border border-purple-500/40 group-hover:bg-purple-600 group-hover:text-white transition-colors">
                  Pilih Tema ✨
                </span>
              </button>
            ))}
          </div>
        </section>

        {/* Tech Stack & Privacy Guarantee */}
        <section className="w-full py-16 sm:py-24 border-t border-purple-500/10 text-center flex flex-col items-center">
          <div className="max-w-3xl mx-auto mb-10">
            <span className="text-xs sm:text-sm font-bold tracking-wider uppercase text-emerald-400">
              Architecture & Security
            </span>
            <h2 className="text-3xl sm:text-4xl font-black mt-2 mb-4 text-white">
              Privasi Penuh: Zero Server Storage
            </h2>
            <p className="text-slate-400 text-sm sm:text-base">
              Streaming langsung antar perangkat via WebRTC peer-to-peer terenkripsi (DTLS-SRTP). Tidak ada rekaman film yang diunggah atau disimpan di server mana pun.
            </p>
          </div>

          <div className="w-full grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4 max-w-4xl mx-auto">
            {[
              { title: 'WebRTC', sub: 'Peer Media P2P' },
              { title: 'DataChannel', sub: 'Low Latency Chat' },
              { title: 'Web Audio API', sub: 'Synthesized FX' },
              { title: 'Cloudflare DO', sub: 'Signaling Gateway' },
              { title: 'Next.js App', sub: 'Modern Frontend' },
              { title: 'Tailwind CSS', sub: 'Zero-Runtime Style' },
              { title: 'DTLS-SRTP', sub: 'End-to-End Encrypted' },
              { title: 'Turnstile', sub: 'Bot Protection' },
            ].map((t) => (
              <div
                key={t.title}
                className="p-4 rounded-xl bg-[#0c0d22]/90 border border-purple-500/20 text-center"
              >
                <div className="font-bold text-sm text-cyan-300">{t.title}</div>
                <div className="text-[11px] text-slate-400 mt-0.5">{t.sub}</div>
              </div>
            ))}
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="w-full relative z-10 border-t border-purple-500/15 bg-[#060612] py-10 sm:py-12 px-4 sm:px-6 lg:px-8 flex justify-center">
        <div className="w-full max-w-6xl flex flex-col md:flex-row items-center justify-between gap-6">
          <div className="flex flex-col sm:flex-row items-center gap-4 text-center sm:text-left">
            <DarfinLogo size="sm" />
            <span className="hidden sm:inline text-slate-600">|</span>
            <p className="text-xs text-slate-400">
              © {new Date().getFullYear()} DarfinWatch. P2P Watch Party Cinema.
            </p>
          </div>

          <div className="flex flex-wrap justify-center items-center gap-4 text-xs text-slate-400">
            <button
              onClick={() => setShowLegal(true)}
              className="hover:text-cyan-300 transition-colors"
            >
              Legal Disclaimer
            </button>
            <span>•</span>
            <button
              onClick={() => setShowLegal(true)}
              className="hover:text-cyan-300 transition-colors"
            >
              DMCA Policy
            </button>
            <span>•</span>
            <button
              onClick={() => setShowLegal(true)}
              className="hover:text-cyan-300 transition-colors"
            >
              Kebijakan Privasi
            </button>
          </div>
        </div>
      </footer>

      {/* ================= MODALS ================= */}

      {/* Create Room Modal */}
      {showCreate && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setShowCreate(false)}
        >
          <div className="absolute inset-0 bg-black/80 backdrop-blur-md transition-opacity" />
          <div
            className="relative w-full sm:max-w-md bg-[#0e1026] border border-purple-500/30 rounded-t-3xl sm:rounded-2xl p-6 sm:p-8 animate-sheet-up sm:animate-slide-up shadow-2xl safe-bottom z-10"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-12 h-1 bg-slate-700 rounded-full mx-auto mb-4 sm:hidden" />
            <button
              onClick={() => setShowCreate(false)}
              className="touch-target absolute top-4 right-4 flex items-center justify-center text-slate-400 hover:text-white text-xl"
              aria-label="Tutup"
            >
              ✕
            </button>

            <div className="flex items-center gap-3 mb-6">
              <span className="text-2xl">🎬</span>
              <div>
                <h2 className="text-xl sm:text-2xl font-black text-white">Buat Room Nobar</h2>
                <p className="text-xs text-slate-400">Kamu akan menjadi Host di room ini</p>
              </div>
            </div>

            <div className="space-y-4">
              <div>
                <label
                  htmlFor="create-name"
                  className="block text-xs font-semibold text-slate-300 mb-1.5"
                >
                  Nama Kamu (Host) <span className="text-rose-400">*</span>
                </label>
                <input
                  id="create-name"
                  type="text"
                  className="w-full bg-[#151736] border border-purple-500/30 rounded-xl px-4 py-3 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-cyan-400 focus:ring-1 focus:ring-cyan-400 transition-all"
                  placeholder="Misal: Darfin"
                  value={userName}
                  onChange={(e) => {
                    setUserName(e.target.value);
                    if (createNameError) setCreateNameError(null);
                  }}
                  maxLength={25}
                  autoFocus
                />
                {createNameError && (
                  <p className="text-xs text-rose-400 font-medium mt-1.5 flex items-center gap-1">
                    <span>⚠️</span>
                    <span>{createNameError}</span>
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="create-room"
                  className="block text-xs font-semibold text-slate-300 mb-1.5"
                >
                  Judul Room / Film <span className="text-rose-400">*</span>
                </label>
                <input
                  id="create-room"
                  type="text"
                  className="w-full bg-[#151736] border border-purple-500/30 rounded-xl px-4 py-3 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-cyan-400 focus:ring-1 focus:ring-cyan-400 transition-all"
                  placeholder="Misal: Movie Night Interstellar"
                  value={roomName}
                  onChange={(e) => setRoomName(e.target.value)}
                  maxLength={40}
                />
              </div>

              <div>
                <label
                  htmlFor="create-password"
                  className="block text-xs font-semibold text-slate-300 mb-1.5"
                >
                  PIN Room <span className="text-slate-500">(opsional)</span>
                </label>
                <input
                  id="create-password"
                  type="password"
                  className="w-full bg-[#151736] border border-purple-500/30 rounded-xl px-4 py-3 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-cyan-400 focus:ring-1 focus:ring-cyan-400 transition-all"
                  placeholder="PIN untuk penonton"
                  value={roomPassword}
                  onChange={(e) => setRoomPassword(e.target.value)}
                  maxLength={64}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-2">
                  🎨 Suasana / Tema Room
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {ROOM_THEMES.map((theme) => (
                    <button
                      key={theme.id}
                      type="button"
                      onClick={() => setSelectedTheme(theme.id)}
                      className={`p-2 rounded-xl border text-center transition-all flex flex-col items-center gap-1 ${
                        selectedTheme === theme.id
                          ? 'bg-purple-900/60 border-purple-400 shadow-[0_0_15px_rgba(168,85,247,0.3)] ring-1 ring-purple-400'
                          : 'bg-[#151736] border-slate-700/60 hover:border-slate-500 text-slate-300'
                      }`}
                    >
                      <span className="text-xl">{theme.icon}</span>
                      <span className="text-[11px] font-bold text-white truncate max-w-full">{theme.name}</span>
                    </button>
                  ))}
                </div>
              </div>

              <button
                onClick={handleCreate}
                disabled={!roomName.trim() || !userName.trim()}
                className="touch-target w-full mt-2 py-3.5 rounded-xl font-bold text-sm sm:text-base text-white bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed shadow-[0_0_25px_rgba(139,92,246,0.35)] transition-all flex items-center justify-center gap-2"
              >
                <span>🚀</span>
                <span>Buat & Masuk Room</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Join Room Modal */}
      {showJoin && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setShowJoin(false)}
        >
          <div className="absolute inset-0 bg-black/80 backdrop-blur-md transition-opacity" />
          <div
            className="relative w-full sm:max-w-md bg-[#0e1026] border border-cyan-500/30 rounded-t-3xl sm:rounded-2xl p-6 sm:p-8 animate-sheet-up sm:animate-slide-up shadow-2xl safe-bottom z-10"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-12 h-1 bg-slate-700 rounded-full mx-auto mb-4 sm:hidden" />
            <button
              onClick={() => setShowJoin(false)}
              className="touch-target absolute top-4 right-4 flex items-center justify-center text-slate-400 hover:text-white text-xl"
              aria-label="Tutup"
            >
              ✕
            </button>

            <div className="flex items-center gap-3 mb-6">
              <span className="text-2xl">🔗</span>
              <div>
                <h2 className="text-xl sm:text-2xl font-black text-white">Gabung Room</h2>
                <p className="text-xs text-slate-400">Masukkan kode room dari temanmu</p>
              </div>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleJoin();
              }}
              className="space-y-4"
            >
              <div>
                <label
                  htmlFor="join-id"
                  className="block text-xs font-semibold text-slate-300 mb-1.5"
                >
                  Room ID (8 Karakter) <span className="text-rose-400">*</span>
                </label>
                <input
                  id="join-id"
                  type="text"
                  autoFocus
                  required
                  className="w-full bg-[#151736] border border-cyan-500/30 rounded-xl px-4 py-3 text-sm text-white placeholder-slate-500 font-mono uppercase focus:outline-none focus:border-cyan-400 focus:ring-1 focus:ring-cyan-400 transition-all font-semibold tracking-wider"
                  placeholder="Misal: a1b2c3d4"
                  value={joinRoomId}
                  onChange={(e) => setJoinRoomId(e.target.value)}
                />
              </div>

              <button
                type="submit"
                disabled={!joinRoomId.trim()}
                className="touch-target w-full mt-2 py-3.5 rounded-xl font-bold text-sm sm:text-base text-white bg-gradient-to-r from-cyan-600 to-teal-600 hover:from-cyan-500 hover:to-teal-500 disabled:opacity-50 disabled:cursor-not-allowed shadow-[0_0_25px_rgba(6,182,212,0.35)] transition-all flex items-center justify-center gap-2 active:scale-95"
              >
                <span>🔗</span>
                <span>Masuk ke Room</span>
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Legal & DMCA Modal */}
      {showLegal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          onClick={() => setShowLegal(false)}
        >
          <div className="absolute inset-0 bg-black/80 backdrop-blur-md" />
          <div
            className="relative w-full max-w-2xl bg-[#0d0e24] border border-purple-500/30 rounded-2xl p-6 sm:p-8 max-h-[85vh] overflow-y-auto animate-slide-up shadow-2xl z-10"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              onClick={() => setShowLegal(false)}
              className="touch-target absolute top-4 right-4 flex items-center justify-center text-slate-400 hover:text-white text-xl"
              aria-label="Tutup"
            >
              ✕
            </button>

            <h2 className="text-xl sm:text-2xl font-black text-white mb-6 flex items-center gap-2">
              <span>⚖️</span>
              <span>Legal Disclaimer & DMCA Policy</span>
            </h2>

            <div className="space-y-6 text-xs sm:text-sm text-slate-300 leading-relaxed">
              <section className="p-4 rounded-xl bg-purple-950/20 border border-purple-500/20">
                <h3 className="font-bold text-white text-sm sm:text-base mb-1.5 flex items-center gap-2">
                  <span>🛡️</span>
                  <span>Arsitektur Peer-to-Peer</span>
                </h3>
                <p>
                  DarfinWatch adalah aplikasi utilitas WebRTC peer-to-peer (P2P). Layanan ini <strong>tidak menyimpan, meng-hosting, mentransmisikan ulang melalui server, maupun mendistribusikan berkas media atau konten apa pun</strong>. Aliran video dan audio dikirimkan secara langsung terenkripsi (P2P) dari browser Host ke browser peserta.
                </p>
              </section>

              <section>
                <h3 className="font-bold text-white mb-1.5">Kebijakan DMCA</h3>
                <p>
                  Karena seluruh transmisi bersifat peer-to-peer dan ephemeral (sementara), server DarfinWatch tidak memiliki salinan konten berhak cipta apa pun. Pengguna bertanggung jawab penuh atas hak siar materi layar yang mereka bagikan.
                </p>
                <p className="mt-2">
                  Untuk pertanyaan seputar kepatuhan atau laporan: <span className="text-cyan-400 font-mono">dmca@darfinwatch.app</span>
                </p>
              </section>

              <section>
                <h3 className="font-bold text-white mb-1.5">Privasi Tanpa Akun</h3>
                <ul className="list-disc list-inside space-y-1 text-slate-400">
                  <li>Tidak memerlukan pembuatan akun atau pendaftaran email.</li>
                  <li>Data obrolan dan reaksi hanya disimpan di memori browser peserta saat sesi aktif.</li>
                  <li>Semua koneksi ditransmisikan lewat WebRTC DTLS-SRTP standar industri.</li>
                </ul>
              </section>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
