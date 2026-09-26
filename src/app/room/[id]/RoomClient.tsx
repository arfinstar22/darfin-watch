'use client';

import { Suspense, useEffect, useRef, useState, useCallback } from 'react';
import { useParams, useSearchParams } from 'next/navigation';
import { useRoom } from '@/hooks/useRoom';
import { SOUNDBOARD_SOUNDS, QUICK_REACTIONS, ROOM_THEMES, ACHIEVEMENTS } from '@/lib/types';
import { copyToClipboard, getAvatarColor, getInitials, formatTime } from '@/lib/utils';
import { DarfinLogo } from '@/components/Logo';
import type { ChatMessage } from '@/lib/types';

function Avatar({ name, size = 32 }: { name: string; size?: number }) {
  const [c1, c2] = getAvatarColor(name);
  return (
    <div
      className="rounded-full flex items-center justify-center font-bold text-white shrink-0 shadow-sm"
      style={{
        width: size,
        height: size,
        background: `linear-gradient(135deg, ${c1}, ${c2})`,
        fontSize: Math.max(10, size * 0.38),
      }}
    >
      {getInitials(name)}
    </div>
  );
}

function ChatBubble({
  msg,
  onPin,
  isHost,
}: {
  msg: ChatMessage;
  onPin: (id: string) => void;
  isHost: boolean;
}) {
  const [revealed, setRevealed] = useState(false);

  if (msg.type === 'system') {
    return (
      <div className="text-center py-1">
        <span className="text-[11px] text-slate-400 bg-purple-950/40 border border-purple-500/20 px-3 py-0.5 rounded-full inline-block">
          {msg.text}
        </span>
      </div>
    );
  }

  return (
    <div
      className={`group flex gap-2.5 items-start py-1.5 px-2.5 rounded-xl hover:bg-white/[0.03] transition-colors ${
        msg.isPinned ? 'bg-purple-500/10 border-l-2 border-purple-400' : ''
      }`}
    >
      <Avatar name={msg.peerName} size={30} />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <span className="text-xs font-semibold text-purple-300 truncate max-w-[120px]">
            {msg.peerName}
          </span>
          <span className="text-[10px] text-slate-400">
            {new Date(msg.timestamp).toLocaleTimeString('id-ID', {
              hour: '2-digit',
              minute: '2-digit',
            })}
          </span>
          {msg.isPinned && <span className="text-[10px] text-purple-400">📌</span>}
        </div>
        {msg.isSpoiler && !revealed ? (
          <button
            onClick={() => setRevealed(true)}
            className="text-xs text-amber-300 bg-amber-950/40 border border-amber-500/30 rounded-lg px-2 py-1 mt-1 hover:bg-amber-900/50 transition-colors block text-left"
          >
            ⚠️ Spoiler tersensor — ketuk untuk baca
          </button>
        ) : (
          <p className="text-xs sm:text-sm text-slate-200 break-words mt-0.5 leading-snug">
            {msg.text}
          </p>
        )}
      </div>
      {isHost && (
        <button
          onClick={() => onPin(msg.id)}
          className="opacity-0 group-hover:opacity-100 text-xs text-slate-400 hover:text-purple-400 transition-all shrink-0 p-1"
          aria-label="Pin message"
          title="Sematkan pesan"
        >
          📌
        </button>
      )}
    </div>
  );
}

function RoomPageInner() {
  const params = useParams();
  const searchParams = useSearchParams();
  const rawId = (params?.id as string) || '';
  const pathname = typeof window !== 'undefined' ? window.location.pathname : '';
  const pathMatch = pathname.match(/\/room\/([a-zA-Z0-9_-]+)/);
  const pathId = pathMatch ? pathMatch[1] : '';
  const roomId = (pathId && pathId !== 'demo' && !pathId.startsWith('[')) ? pathId : (rawId || 'demo');
  const userName = searchParams.get('name') || 'Guest';
  const roomPassword = searchParams.get('password') || '';
  const roomName = searchParams.get('roomName') || `Room ${roomId}`;
  const isHostParam = searchParams.get('host') === '1' || searchParams.get('host') === 'true';

  const room = useRoom();
  const videoRef = useRef<HTMLVideoElement>(null);
  const chatEndRef = useRef<HTMLDivElement>(null);
  const [chatInput, setChatInput] = useState('');
  const [isSpoiler, setIsSpoiler] = useState(false);
  const [showSidebar, setShowSidebar] = useState(false);
  const [sidebarTab, setSidebarTab] = useState<'chat' | 'peers' | 'fun'>('chat');
  const [copied, setCopied] = useState(false);
  const [showThemes, setShowThemes] = useState(false);
  const [showAchievements, setShowAchievements] = useState(false);
  const [videoTime, setVideoTime] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);

  // Auto-open sidebar on larger screens
  useEffect(() => {
    if (typeof window !== 'undefined' && window.innerWidth >= 768) {
      setShowSidebar(true);
    }
  }, []);

  // Join room on mount
  useEffect(() => {
    room.joinRoom(roomId, userName, roomPassword, isHostParam);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Attach remote stream or local preview to video, clear on stop
  useEffect(() => {
    if (!videoRef.current) return;
    if (room.remoteStream) {
      videoRef.current.srcObject = room.remoteStream;
      videoRef.current.play().catch(() => {});
    } else if (room.localStream) {
      videoRef.current.srcObject = room.localStream;
      videoRef.current.play().catch(() => {});
    } else {
      videoRef.current.srcObject = null;
    }
  }, [room.remoteStream, room.localStream]);

  // Auto-scroll chat
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [room.messages]);

  const handleSendChat = useCallback(() => {
    if (!chatInput.trim()) return;
    room.sendMessage(chatInput, isSpoiler);
    setChatInput('');
    setIsSpoiler(false);
  }, [chatInput, isSpoiler, room]);

  const handleCopyLink = useCallback(async () => {
    const url = `${window.location.origin}/room/${roomId}`;
    const success = await copyToClipboard(url);
    if (success) {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  }, [roomId]);

  const handleVideoSync = useCallback(
    (action: 'play' | 'pause') => {
      if (room.isHost && videoRef.current) {
        room.syncPlayback(action, videoRef.current.currentTime);
      }
    },
    [room]
  );

  const handleSeek = useCallback(() => {
    if (room.isHost && videoRef.current) {
      room.syncPlayback('seek', videoRef.current.currentTime);
    }
  }, [room]);

  // Pinned messages
  const pinnedMessages = room.messages.filter((m) => m.isPinned);

  // Vibe meter calculation
  const vibeEmojis = room.vibeVotes.map((v) => v.vibe);
  const vibeCounts: Record<string, number> = {};
  vibeEmojis.forEach((e) => {
    vibeCounts[e] = (vibeCounts[e] || 0) + 1;
  });
  const topVibe = Object.entries(vibeCounts).sort((a, b) => b[1] - a[1])[0];

  // Scene rating average
  const recentRatings = room.sceneRatings.filter((r) => Date.now() - r.timestamp < 60000);
  const avgRating =
    recentRatings.length > 0
      ? (recentRatings.reduce((s, r) => s + r.rating, 0) / recentRatings.length).toFixed(1)
      : null;

  const currentTheme = ROOM_THEMES.find((t) => t.id === room.roomTheme) || ROOM_THEMES[0];

  // Open sidebar to specific tab (useful on mobile)
  const openTab = (tab: 'chat' | 'peers' | 'fun') => {
    setSidebarTab(tab);
    setShowSidebar(true);
  };

  // Reusable Sidebar Tabs & Content
  const renderSidebarContent = () => (
    <div className="flex-1 flex flex-col min-h-0 bg-[#0c0d20]">
      {/* Sidebar Tabs */}
      <div className="flex border-b border-purple-500/20 shrink-0 bg-[#090a18]">
        {(['chat', 'peers', 'fun'] as const).map((tab) => (
          <button
            key={tab}
            onClick={() => setSidebarTab(tab)}
            className={`flex-1 py-3 text-xs sm:text-sm font-semibold transition-all relative touch-target flex items-center justify-center gap-1.5 ${
              sidebarTab === tab
                ? 'text-cyan-300 border-b-2 border-cyan-400 bg-purple-950/20'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <span>
              {tab === 'chat' && '💬'}
              {tab === 'peers' && '👥'}
              {tab === 'fun' && '🎮'}
            </span>
            <span className="capitalize">{tab}</span>
            {tab === 'chat' && (
              <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-purple-900/60 text-purple-300">
                {room.messages.filter((m) => m.type !== 'system').length}
              </span>
            )}
            {tab === 'peers' && (
              <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-cyan-900/60 text-cyan-300">
                {room.peers.length}
              </span>
            )}
          </button>
        ))}
      </div>

      {/* Tab: Chat */}
      {sidebarTab === 'chat' && (
        <div className="flex-1 flex flex-col min-h-0">
          {/* Pinned Messages */}
          {pinnedMessages.length > 0 && (
            <div className="shrink-0 px-3 py-2 border-b border-purple-500/20 bg-purple-950/30">
              <div className="text-[10px] text-purple-400 font-bold tracking-wider mb-1 flex items-center gap-1">
                <span>📌</span>
                <span>PINNED MESSAGE</span>
              </div>
              {pinnedMessages.slice(-2).map((m) => (
                <div key={m.id} className="text-xs text-slate-300 truncate">
                  <span className="font-semibold text-purple-300">{m.peerName}:</span> {m.text}
                </div>
              ))}
            </div>
          )}

          {/* Message List */}
          <div className="flex-1 overflow-y-auto p-2.5 sm:p-3 space-y-1.5 custom-scrollbar">
            {room.messages.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center p-4 text-slate-500 text-xs">
                <span className="text-3xl mb-2">💬</span>
                <p>Belum ada pesan. Mulai obrolan seru sekarang!</p>
              </div>
            ) : (
              room.messages.map((msg) => (
                <ChatBubble
                  key={msg.id}
                  msg={msg}
                  onPin={room.pinMessage}
                  isHost={room.isHost}
                />
              ))
            )}
            <div ref={chatEndRef} />
          </div>

          {/* Chat Input Bar */}
          <div className="shrink-0 p-2.5 sm:p-3 border-t border-purple-500/20 bg-[#0a0b1c] safe-bottom">
            {room.isMuted ? (
              <div className="text-center text-xs text-rose-400 py-2 font-medium">
                🔇 Kamu sedang di-mute oleh host
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <div className="flex-1 flex items-center gap-1.5 bg-[#141533] border border-purple-500/30 rounded-xl px-2.5 py-1">
                  <input
                    type="text"
                    className="w-full bg-transparent text-xs sm:text-sm text-white placeholder-slate-500 focus:outline-none py-1.5"
                    placeholder="Ketik pesan..."
                    value={chatInput}
                    onChange={(e) => setChatInput(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && handleSendChat()}
                    maxLength={500}
                    id="chat-input"
                  />
                  <button
                    onClick={() => setIsSpoiler((s) => !s)}
                    className={`touch-target flex items-center justify-center text-xs px-2 py-1 rounded-lg transition-colors ${
                      isSpoiler
                        ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                    title="Tandai spoiler"
                    aria-label="Toggle spoiler"
                  >
                    ⚠️
                  </button>
                </div>
                <button
                  onClick={handleSendChat}
                  disabled={!chatInput.trim()}
                  className="touch-target px-4 py-2 rounded-xl text-white font-bold text-xs sm:text-sm bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 disabled:opacity-40 transition-all flex items-center justify-center shrink-0"
                >
                  Kirim
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Tab: Peers */}
      {sidebarTab === 'peers' && (
        <div className="flex-1 overflow-y-auto p-3 space-y-2.5 custom-scrollbar">
          {/* Waiting room */}
          {room.isHost && room.waitingPeers.length > 0 && (
            <div className="p-3 rounded-xl bg-amber-950/30 border border-amber-500/30 mb-3">
              <div className="text-xs font-bold text-amber-300 mb-2 flex items-center gap-1.5">
                <span>⏳</span>
                <span>Waiting Room ({room.waitingPeers.length})</span>
              </div>
              {room.waitingPeers.map((p) => (
                <div
                  key={p.id}
                  className="flex items-center justify-between py-1.5 border-b border-amber-500/10 last:border-0"
                >
                  <div className="flex items-center gap-2">
                    <Avatar name={p.name} size={26} />
                    <span className="text-xs sm:text-sm text-slate-200">{p.name}</span>
                  </div>
                  <div className="flex gap-2">
                    <button
                      onClick={() => room.approvePeer(p.id)}
                      className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition-all"
                    >
                      Terima
                    </button>
                    <button
                      onClick={() => room.rejectPeer(p.id)}
                      className="px-2.5 py-1 rounded-lg bg-rose-600/80 hover:bg-rose-500 text-white text-xs font-bold transition-all"
                    >
                      Tolak
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Peer List */}
          <div className="space-y-2">
            <span className="text-[11px] font-bold tracking-wider text-slate-400 uppercase">
              Peserta Nobar ({room.peers.length}/10)
            </span>
            {room.peers.map((peer) => (
              <div
                key={peer.id}
                className="p-3 rounded-xl bg-[#131433] border border-purple-500/20 flex items-center justify-between"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <Avatar name={peer.name} size={34} />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs sm:text-sm font-bold text-white truncate max-w-[120px]">
                        {peer.name}
                      </span>
                      {peer.isHost && (
                        <span className="text-[9px] font-black px-1.5 py-0.2 rounded-full bg-purple-900/60 text-purple-300 border border-purple-500/30">
                          HOST
                        </span>
                      )}
                      {peer.isMuted && <span className="text-xs text-rose-400">🔇</span>}
                    </div>
                    <div className="flex gap-1 mt-1">
                      {peer.achievements.slice(0, 3).map((a) => (
                        <span key={a.id} className="text-xs" title={a.name}>
                          {a.icon}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>

                {room.isHost && peer.id !== room.localPeer?.id && (
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      onClick={() => room.mutePeer(peer.id)}
                      className="touch-target p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 text-xs"
                      title="Mute Peserta"
                    >
                      🔇
                    </button>
                    <button
                      onClick={() => room.transferHost(peer.id)}
                      className="touch-target p-1.5 rounded-lg text-slate-400 hover:text-amber-400 hover:bg-white/10 text-xs"
                      title="Oper Host"
                    >
                      👑
                    </button>
                    <button
                      onClick={() => room.kickPeer(peer.id)}
                      className="touch-target p-1.5 rounded-lg text-rose-400 hover:text-rose-300 hover:bg-rose-950/40 text-xs"
                      title="Keluarkan"
                    >
                      🚫
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>

          {/* Self Achievements */}
          {room.localPeer && (
            <div className="mt-4 pt-3 border-t border-purple-500/20">
              <button
                onClick={() => setShowAchievements((s) => !s)}
                className="w-full flex items-center justify-between text-xs font-semibold text-slate-300 hover:text-cyan-300 p-2 rounded-xl bg-purple-950/20"
              >
                <span>🏆 Pencapaian Kamu</span>
                <span>
                  ({room.localPeer.achievements.length}/{ACHIEVEMENTS.length}) {showAchievements ? '▲' : '▼'}
                </span>
              </button>
              {showAchievements && (
                <div className="mt-2 space-y-1.5 animate-slide-down">
                  {ACHIEVEMENTS.map((a) => {
                    const unlocked = room.localPeer?.achievements.find((ua) => ua.id === a.id);
                    return (
                      <div
                        key={a.id}
                        className={`p-2.5 rounded-xl border flex items-center gap-2.5 ${
                          unlocked
                            ? 'bg-[#15173a] border-emerald-500/30'
                            : 'bg-[#0f1026] border-slate-800 opacity-40'
                        }`}
                      >
                        <span className="text-xl">{a.icon}</span>
                        <div>
                          <div className="text-xs font-bold text-white">{a.name}</div>
                          <div className="text-[10px] text-slate-400">{a.description}</div>
                        </div>
                        {unlocked && (
                          <span className="text-xs text-emerald-400 font-bold ml-auto">✓</span>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Tab: Fun */}
      {sidebarTab === 'fun' && (
        <div className="flex-1 overflow-y-auto p-3 space-y-4 custom-scrollbar">
          {/* Soundboard */}
          <div>
            <h3 className="text-[11px] font-bold tracking-wider text-slate-400 uppercase mb-2">
              🔊 Soundboard Reaksi Lucu
            </h3>
            <div className="grid grid-cols-3 gap-2">
              {SOUNDBOARD_SOUNDS.map((sound) => (
                <button
                  key={sound.id}
                  onClick={() => room.playSoundboard(sound.id)}
                  className="touch-target p-2.5 rounded-xl bg-[#131433] hover:bg-purple-950/60 border border-purple-500/20 hover:border-purple-400/50 active:scale-95 transition-all text-center flex flex-col items-center justify-center"
                >
                  <span className="text-xl sm:text-2xl mb-1">{sound.emoji}</span>
                  <span className="text-[11px] font-semibold text-slate-200 truncate w-full">
                    {sound.label}
                  </span>
                </button>
              ))}
            </div>
          </div>

          {/* Vibe Check */}
          <div>
            <h3 className="text-[11px] font-bold tracking-wider text-slate-400 uppercase mb-2">
              📊 Vibe Check Nobar
            </h3>
            <div className="p-3 rounded-xl bg-[#131433] border border-purple-500/20">
              <div className="flex justify-between items-center mb-2">
                {['🔥', '😴', '😱', '😂', '🥰', '😤'].map((vibe) => (
                  <button
                    key={vibe}
                    onClick={() => room.voteVibe(vibe as '🔥')}
                    className="touch-target text-2xl hover:scale-125 active:scale-90 transition-transform p-1"
                    title={`Vote ${vibe}`}
                  >
                    {vibe}
                  </button>
                ))}
              </div>
              {room.vibeVotes.length > 0 && (
                <div className="flex gap-1.5 flex-wrap pt-2 border-t border-purple-500/10">
                  {Object.entries(vibeCounts).map(([emoji, count]) => (
                    <span
                      key={emoji}
                      className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-purple-900/40 text-purple-300 border border-purple-500/20"
                    >
                      {emoji} ×{count}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Spin the Wheel */}
          {room.isHost && (
            <div>
              <h3 className="text-[11px] font-bold tracking-wider text-slate-400 uppercase mb-2">
                🎡 Spin the Wheel Challenge
              </h3>
              <button
                onClick={room.spinWheel}
                disabled={room.peers.length < 2}
                className="touch-target w-full py-3 rounded-xl text-white font-bold text-xs sm:text-sm bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 disabled:opacity-40 shadow-[0_0_20px_rgba(139,92,246,0.3)] transition-all flex items-center justify-center gap-2"
              >
                <span>🎡</span>
                <span>Putar Roda Tantangan!</span>
              </button>
              {room.spinResult && (
                <div className="mt-2 p-3 rounded-xl bg-cyan-950/40 border border-cyan-500/30 animate-bounce-in">
                  <div className="text-xs font-bold text-cyan-300">
                    🎯 Pemenang: {room.spinResult.winner}
                  </div>
                  <div className="text-xs text-slate-200 mt-1 italic">
                    &ldquo;{room.spinResult.challenge}&rdquo;
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Scene Rating */}
          <div>
            <h3 className="text-[11px] font-bold tracking-wider text-slate-400 uppercase mb-2">
              ⭐ Beri Nilai Adegan Ini
            </h3>
            <div className="p-3 rounded-xl bg-[#131433] border border-purple-500/20 text-center">
              <div className="flex items-center justify-center gap-2">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    onClick={() => room.rateScene(n)}
                    className="touch-target text-2xl hover:scale-125 active:scale-90 transition-transform text-amber-400 p-1"
                  >
                    {n <= Math.round(Number(avgRating) || 0) ? '★' : '☆'}
                  </button>
                ))}
              </div>
              {avgRating && (
                <div className="text-[11px] text-slate-400 mt-1.5">
                  Rata-rata: <span className="font-bold text-white">{avgRating}/5</span> (
                  {recentRatings.length} penonton)
                </div>
              )}
            </div>
          </div>

          {/* Room Theme Picker */}
          <div>
            <h3 className="text-[11px] font-bold tracking-wider text-slate-400 uppercase mb-2">
              🎨 Tema Suasana Room
            </h3>
            <div className="grid grid-cols-2 gap-2">
              {ROOM_THEMES.map((theme) => (
                <button
                  key={theme.id}
                  onClick={() => room.setRoomTheme(theme.id)}
                  className={`p-2.5 rounded-xl border text-center transition-all ${
                    room.roomTheme === theme.id
                      ? 'bg-purple-900/40 border-purple-400 text-white shadow-[0_0_15px_rgba(139,92,246,0.25)]'
                      : 'bg-[#131433] border-slate-800 text-slate-300 hover:border-purple-500/40'
                  }`}
                >
                  <div className="text-xl mb-1">{theme.icon}</div>
                  <div className="text-xs font-bold truncate">{theme.name}</div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );

  return (
    <div
      className={`h-dvh flex flex-col overflow-hidden bg-[#070714] text-slate-100 ${
        room.bioskopMode ? 'popcorn-cursor' : ''
      }`}
      style={
        room.roomTheme !== 'default'
          ? ({ '--color-bg-primary': currentTheme.colors.bg } as React.CSSProperties)
          : undefined
      }
    >
      {/* Bioskop Dim Mode Overlay */}
      {room.bioskopMode && <div className="bioskop-overlay" />}

      {/* Floating Reaction Emojis */}
      <div className="fixed inset-0 pointer-events-none z-30 overflow-hidden" aria-hidden="true">
        {room.reactions.map((r) => (
          <div
            key={r.id}
            className="absolute bottom-24 animate-emoji-float text-4xl sm:text-5xl drop-shadow-[0_2px_10px_rgba(0,0,0,0.8)]"
            style={{ left: `${r.x}%` }}
          >
            {r.emoji}
          </div>
        ))}
      </div>

      {/* Top Header Bar */}
      <header className="shrink-0 h-14 sm:h-16 px-3 sm:px-4 bg-[#0a0a1c]/80 backdrop-blur-md border-b border-purple-500/20 flex items-center justify-between z-20 relative">
        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
          <a href="/" className="shrink-0" aria-label="Home">
            <DarfinLogo size="sm" showText={false} />
          </a>
          <div className="min-w-0">
            <h1 className="font-bold text-xs sm:text-sm text-white truncate max-w-[130px] sm:max-w-xs">
              {roomName}
            </h1>
            <div className="flex items-center gap-2 text-[10px] sm:text-xs text-slate-400">
              <span
                className={`inline-block w-2 h-2 rounded-full ${
                  room.isConnected ? 'bg-emerald-400 animate-pulse' : 'bg-rose-500'
                }`}
              />
              <span>{room.peers.length}/10 peers</span>
              {room.isHost && (
                <span className="px-1.5 py-0.2 rounded-md bg-purple-900/60 text-purple-300 font-bold border border-purple-500/30 text-[9px]">
                  HOST
                </span>
              )}
              {room.bioskopMode && <span className="hidden sm:inline">🎬 Bioskop</span>}
            </div>
          </div>
        </div>

        {/* Top Header Right Actions */}
        <div className="flex items-center gap-1.5 sm:gap-2">
          {/* Top Vibe Badge */}
          {topVibe && (
            <div className="hidden sm:flex items-center gap-1 px-2.5 py-1 rounded-full bg-cyan-950/60 border border-cyan-500/30 text-cyan-300 text-xs font-semibold">
              <span>{topVibe[0]}</span>
              <span>×{topVibe[1]}</span>
            </div>
          )}

          {/* Share Link Button */}
          <button
            onClick={handleCopyLink}
            className="touch-target px-2.5 sm:px-3 py-1.5 rounded-xl bg-purple-950/40 hover:bg-purple-900/60 border border-purple-500/30 text-purple-300 text-xs font-semibold flex items-center gap-1 transition-all"
            title="Salin Link Room"
          >
            <span>{copied ? '✅' : '🔗'}</span>
            <span className="hidden sm:inline">{copied ? 'Tersalin!' : 'Share Link'}</span>
          </button>

          {/* Toggle Panel Button (Desktop) */}
          <button
            onClick={() => setShowSidebar((s) => !s)}
            className="hidden md:flex touch-target px-3 py-1.5 rounded-xl bg-[#141535] hover:bg-[#1c1e48] border border-slate-700 text-slate-200 text-xs font-semibold items-center gap-1 transition-all"
            aria-label="Toggle sidebar"
          >
            <span>{showSidebar ? '▶' : '◀'}</span>
            <span>Panel</span>
          </button>
        </div>
      </header>

      {/* Intermission Overlay */}
      {room.intermission && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/85 backdrop-blur-md p-4">
          <div className="text-center max-w-md animate-bounce-in">
            <div className="text-7xl sm:text-8xl mb-4 animate-float">🍿</div>
            <h2 className="text-3xl sm:text-4xl font-black bg-gradient-to-r from-purple-400 to-cyan-400 bg-clip-text text-transparent mb-2">
              INTERMISSION
            </h2>
            <p className="text-base sm:text-lg text-slate-300 mb-2">Ambil camilan dulu, bro!</p>
            <p className="text-xs sm:text-sm text-slate-400">
              Host akan melanjutkan film sebentar lagi...
            </p>
            {room.isHost && (
              <button
                onClick={room.toggleIntermission}
                className="touch-target mt-6 px-6 py-3 rounded-xl font-bold text-white bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 shadow-[0_0_20px_rgba(139,92,246,0.4)]"
              >
                ▶️ Lanjutkan Film
              </button>
            )}
          </div>
        </div>
      )}

      {/* Main Video & Content Split */}
      <div className="flex-1 flex min-h-0 relative z-10">
        {/* Video Area */}
        <div className="flex-1 flex flex-col min-w-0 bg-black">
          {/* Main Video Player / Canvas */}
          <div className="flex-1 relative flex items-center justify-center bg-black min-h-0 overflow-hidden">
            {room.localStream || room.remoteStream ? (
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted={Boolean(room.localStream && !room.remoteStream)}
                data-darfinwatch="true"
                className="w-full h-full object-contain max-h-full"
                onPlay={() => {
                  setIsPlaying(true);
                  handleVideoSync('play');
                }}
                onPause={() => {
                  setIsPlaying(false);
                  handleVideoSync('pause');
                }}
                onSeeked={handleSeek}
                onTimeUpdate={() =>
                  videoRef.current && setVideoTime(videoRef.current.currentTime)
                }
              />
            ) : (
              <div className="text-center p-6 max-w-md mx-auto">
                <div className="text-5xl sm:text-6xl mb-4 animate-float">🎬</div>
                <h3 className="text-lg sm:text-xl font-black text-white mb-2">
                  Belum Ada Siaran Film
                </h3>
                {room.isHost ? (
                  <div>
                    <p className="text-xs sm:text-sm text-slate-300 mb-5 leading-relaxed">
                      Kamu adalah Host. Mulai share layar pemutar film (browser tab / aplikasi) untuk broadcast ke penonton.
                    </p>
                    <button
                      onClick={room.startCapture}
                      className="touch-target group px-6 py-3.5 rounded-2xl font-bold text-sm sm:text-base text-white bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 shadow-[0_0_30px_rgba(139,92,246,0.4)] active:scale-95 transition-all inline-flex items-center gap-2.5"
                    >
                      <span>🖥️</span>
                      <span>Mulai Screen Capture</span>
                    </button>
                  </div>
                ) : (
                  <p className="text-xs sm:text-sm text-slate-400 leading-relaxed">
                    Menunggu Host memulai screen capture player film...
                  </p>
                )}
              </div>
            )}

            {/* Video Playback Time Overlay */}
            {(room.localStream || room.remoteStream) && (
              <div className="absolute bottom-3 left-3 px-2.5 py-1 rounded-lg bg-black/70 backdrop-blur-md border border-white/10 text-purple-300 text-xs font-mono font-semibold">
                {isPlaying ? '▶' : '⏸'} {formatTime(videoTime)}
              </div>
            )}
          </div>

          {/* Quick Reaction Bar */}
          <div className="shrink-0 h-12 sm:h-14 px-3 bg-[#0d0e22] border-t border-purple-500/20 flex items-center justify-between gap-2 overflow-x-auto custom-scrollbar">
            {/* Quick Emoji Reactions */}
            <div className="flex items-center gap-1 shrink-0">
              {QUICK_REACTIONS.map((emoji) => (
                <button
                  key={emoji}
                  onClick={() => room.sendReaction(emoji)}
                  className="touch-target text-xl sm:text-2xl hover:scale-125 active:scale-90 transition-transform p-1.5 rounded-xl hover:bg-white/5"
                  aria-label={`React ${emoji}`}
                >
                  {emoji}
                </button>
              ))}
            </div>

            {/* Mobile Bottom Quick Actions (Opens Drawer) */}
            <div className="flex md:hidden items-center gap-1.5 shrink-0">
              <button
                onClick={() => openTab('chat')}
                className="touch-target px-2.5 py-1 rounded-xl bg-purple-950/60 border border-purple-500/30 text-purple-300 text-xs font-semibold flex items-center gap-1"
              >
                <span>💬</span>
                <span>Chat</span>
              </button>
              <button
                onClick={() => openTab('fun')}
                className="touch-target px-2.5 py-1 rounded-xl bg-cyan-950/60 border border-cyan-500/30 text-cyan-300 text-xs font-semibold flex items-center gap-1"
              >
                <span>🎮</span>
                <span>Fun</span>
              </button>
            </div>
          </div>

          {/* Host Controls Bar (Desktop & Mobile) */}
          {room.isHost && (
            <div className="shrink-0 px-3 py-2 bg-[#090a1a] border-t border-slate-800 flex items-center gap-2 overflow-x-auto custom-scrollbar">
              {room.localStream ? (
                <button
                  onClick={room.stopCapture}
                  className="touch-target px-3 py-1.5 rounded-xl bg-rose-950/50 border border-rose-500/40 text-rose-300 text-xs font-semibold whitespace-nowrap"
                >
                  ⏹ Stop Screen
                </button>
              ) : (
                <button
                  onClick={room.startCapture}
                  className="touch-target px-3 py-1.5 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-semibold whitespace-nowrap shadow-sm"
                >
                  🖥️ Capture Layar
                </button>
              )}
              <button
                onClick={room.toggleBioskopMode}
                className={`touch-target px-3 py-1.5 rounded-xl border text-xs font-semibold whitespace-nowrap transition-all ${
                  room.bioskopMode
                    ? 'bg-amber-950/50 border-amber-500 text-amber-300'
                    : 'bg-[#141535] border-slate-700 text-slate-300'
                }`}
              >
                🎬 Bioskop
              </button>
              <button
                onClick={room.toggleIntermission}
                className="touch-target px-3 py-1.5 rounded-xl bg-[#141535] border border-slate-700 text-slate-300 text-xs font-semibold whitespace-nowrap"
              >
                ⏸️ Jeda
              </button>
              <button
                onClick={room.spinWheel}
                disabled={room.peers.length < 2}
                className="touch-target px-3 py-1.5 rounded-xl bg-[#141535] border border-slate-700 text-slate-300 text-xs font-semibold whitespace-nowrap disabled:opacity-40"
              >
                🎡 Spin
              </button>
            </div>
          )}
        </div>

        {/* Desktop Sidebar (Permanent Column) */}
        {showSidebar && (
          <aside className="hidden md:flex w-80 shrink-0 flex-col border-l border-purple-500/20 bg-[#0c0d20]">
            {renderSidebarContent()}
          </aside>
        )}

        {/* Mobile Slide-Up Bottom Sheet Drawer */}
        {showSidebar && (
          <div className="md:hidden fixed inset-0 z-50 flex flex-col justify-end">
            {/* Backdrop */}
            <div
              className="absolute inset-0 bg-black/70 backdrop-blur-sm"
              onClick={() => setShowSidebar(false)}
            />

            {/* Bottom Sheet Modal */}
            <div className="relative z-10 h-[82dvh] w-full bg-[#0c0d20] border-t border-purple-500/30 rounded-t-3xl shadow-2xl flex flex-col animate-sheet-up overflow-hidden">
              {/* Sheet Drag & Close Header */}
              <div className="h-10 px-4 flex items-center justify-between border-b border-purple-500/20 bg-[#090a18] shrink-0">
                <div className="w-12 h-1 bg-slate-700 rounded-full mx-auto" />
                <button
                  onClick={() => setShowSidebar(false)}
                  className="touch-target absolute right-2 top-1 text-slate-400 hover:text-white p-2 text-sm font-bold"
                  aria-label="Tutup panel"
                >
                  ✕
                </button>
              </div>

              {/* Sheet Content */}
              {renderSidebarContent()}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default function RoomClient() {
  return (
    <Suspense
      fallback={
        <div className="h-screen flex items-center justify-center bg-[#070714]">
          <div className="text-center animate-fade-in">
            <div className="mb-4">
              <DarfinLogo size="xl" showText={false} />
            </div>
            <div className="bg-gradient-to-r from-purple-400 to-cyan-400 bg-clip-text text-transparent text-xl font-bold">
              Memuat DarfinWatch Cinema...
            </div>
          </div>
        </div>
      }
    >
      <RoomPageInner />
    </Suspense>
  );
}
