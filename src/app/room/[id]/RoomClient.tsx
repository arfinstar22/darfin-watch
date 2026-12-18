'use client';

import { Suspense, useEffect, useRef, useState, useCallback } from 'react';
import { useParams, useSearchParams } from 'next/navigation';
import { useRoom } from '@/hooks/useRoom';
import { SOUNDBOARD_SOUNDS, QUICK_REACTIONS, ROOM_THEMES, ACHIEVEMENTS, type RoomTheme } from '@/lib/types';
import { copyToClipboard, getAvatarColor, getInitials, formatTime, validateDisplayName } from '@/lib/utils';
import {
  Maximize,
  Minimize,
  RotateCw,
  Scan,
  Scaling,
  Play,
  Pause,
  Mic,
  MicOff,
  Lock,
  Share2,
  Check,
  PanelRightClose,
  PanelRightOpen,
  MessageSquare,
  Sparkles,
  Gamepad2,
  Users,
  Square,
  Monitor,
  Film,
  Coffee,
  Dices,
  ShieldAlert,
  Send,
  Volume2,
  VolumeX,
  Crown,
  UserX,
  Eye,
  EyeOff,
  LogIn,
  X,
  Palette,
  Pin,
  Clock,
  ChevronUp,
  ChevronDown,
} from 'lucide-react';
import type { ChatMessage } from '@/lib/types';
import { DarfinLogo } from '@/components/Logo';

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
          {msg.isPinned && <Pin className="w-3 h-3 text-purple-400 shrink-0" />}
        </div>
        {msg.isSpoiler && !revealed ? (
          <button
            onClick={() => setRevealed(true)}
            className="text-xs text-amber-300 bg-amber-950/40 border border-amber-500/30 rounded-lg px-2 py-1 mt-1 hover:bg-amber-900/50 transition-colors flex items-center gap-1.5 text-left"
          >
            <ShieldAlert className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <span>Spoiler tersensor — ketuk untuk baca</span>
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
          <Pin className="w-3.5 h-3.5" />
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
  const searchName = searchParams.get('name') || '';
  const searchPassword = searchParams.get('password') || '';
  const roomName = searchParams.get('roomName') || `Room ${roomId}`;
  const isHostParam = searchParams.get('host') === '1' || searchParams.get('host') === 'true';
  const initialTheme = (searchParams.get('theme') as RoomTheme) || 'default';

  // User must enter their name before joining (unless host who already configured it with valid name)
  const hostInitialValid = Boolean(isHostParam && searchName && validateDisplayName(searchName).isValid);
  const [hasEnteredName, setHasEnteredName] = useState(() => hostInitialValid);
  const [guestNameInput, setGuestNameInput] = useState(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('darfinwatch_user_name') || '';
      return searchName || saved;
    }
    return searchName || '';
  });
  const [nameValidationError, setNameValidationError] = useState<string | null>(null);
  const [passwordInput, setPasswordInput] = useState(searchPassword);

  const room = useRoom();
  const videoRef = useRef<HTMLVideoElement>(null);
  const videoContainerRef = useRef<HTMLDivElement>(null);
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
  const [videoFit, setVideoFit] = useState<'contain' | 'cover'>('contain');
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isForceLandscape, setIsForceLandscape] = useState(false);
  const [showOverlayControls, setShowOverlayControls] = useState(true);
  const [isVideoMuted, setIsVideoMuted] = useState(false);
  const [isAutoplayBlocked, setIsAutoplayBlocked] = useState(false);
  const [hasRemoteAudioTrack, setHasRemoteAudioTrack] = useState(false);
  const [volumeBoost, setVolumeBoost] = useState<number>(200); // 200% default volume boost as requested
  const audioCtxRef = useRef<AudioContext | null>(null);
  const volumeBoostRef = useRef(volumeBoost);
  const gainNodeRef = useRef<GainNode | null>(null);
  const sourceNodeRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const boostedStreamRef = useRef<MediaStream | null>(null);
  const controlsTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastTouchTimeRef = useRef<number>(0);
  const touchStartPosRef = useRef<{ x: number; y: number; time: number } | null>(null);

  const ensureAudioContextRunning = useCallback(() => {
    if (audioCtxRef.current && audioCtxRef.current.state === 'suspended') {
      audioCtxRef.current.resume().catch(() => {});
    }
  }, []);

  const handleUnmuteAudio = useCallback(() => {
    if (videoRef.current) {
      videoRef.current.muted = false;
      setIsVideoMuted(false);
      setIsAutoplayBlocked(false);
      videoRef.current.play().catch(() => {});
    }
    ensureAudioContextRunning();
  }, [ensureAudioContextRunning]);

  // Autoplay policies can block the hidden voice <audio> elements too; retry on any gesture.
  useEffect(() => {
    const retry = () => {
      ensureAudioContextRunning();
      document.querySelectorAll('audio').forEach((a) => {
        if (a.paused) a.play().catch(() => {});
      });
    };
    document.addEventListener('pointerdown', retry);
    document.addEventListener('keydown', retry);
    return () => {
      document.removeEventListener('pointerdown', retry);
      document.removeEventListener('keydown', retry);
    };
  }, [ensureAudioContextRunning]);

  // If the film element was autoplay-blocked, the first gesture unmutes it.
  useEffect(() => {
    if (!isAutoplayBlocked) return;
    const onGesture = () => handleUnmuteAudio();
    document.addEventListener('pointerdown', onGesture, { once: true });
    document.addEventListener('keydown', onGesture, { once: true });
    return () => {
      document.removeEventListener('pointerdown', onGesture);
      document.removeEventListener('keydown', onGesture);
    };
  }, [isAutoplayBlocked, handleUnmuteAudio]);

  const handleVolumeChange = useCallback((newVol: number) => {
    setVolumeBoost(newVol);
    volumeBoostRef.current = newVol;
    ensureAudioContextRunning();
    if (videoRef.current) {
      if (newVol === 0) {
        videoRef.current.muted = true;
        setIsVideoMuted(true);
      } else {
        if (isVideoMuted) {
          videoRef.current.muted = false;
          setIsVideoMuted(false);
          setIsAutoplayBlocked(false);
        }
      }
    }
    if (gainNodeRef.current && audioCtxRef.current) {
      gainNodeRef.current.gain.setTargetAtTime(
        newVol / 100,
        audioCtxRef.current.currentTime,
        0.03
      );
    }
  }, [isVideoMuted, ensureAudioContextRunning]);

  const applyAudioBooster = useCallback((rawStream: MediaStream, targetVolume: number): MediaStream => {
    try {
      const audioTracks = rawStream.getAudioTracks();
      if (audioTracks.length === 0) {
        return rawStream;
      }

      if (!audioCtxRef.current || audioCtxRef.current.state === 'closed') {
        const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
        if (AudioCtx) {
          audioCtxRef.current = new AudioCtx();
        }
      }
      const audioCtx = audioCtxRef.current;
      if (!audioCtx) return rawStream;

      // A suspended context produces a silent boosted track. Try to resume;
      // until it runs, keep native audio so the viewer still hears something.
      if (audioCtx.state !== 'running') {
        audioCtx.resume().catch(() => {});
        return rawStream;
      }

      if (sourceNodeRef.current) {
        try { sourceNodeRef.current.disconnect(); } catch {}
      }
      if (gainNodeRef.current) {
        try { gainNodeRef.current.disconnect(); } catch {}
      }

      const source = audioCtx.createMediaStreamSource(rawStream);
      sourceNodeRef.current = source;

      const gainNode = audioCtx.createGain();
      gainNode.gain.value = targetVolume / 100;
      gainNodeRef.current = gainNode;

      const compressor = audioCtx.createDynamicsCompressor();
      // Gentle limiter: keeps peaks in check without pumping the film audio.
      compressor.threshold.setValueAtTime(-6, audioCtx.currentTime);
      compressor.knee.setValueAtTime(6, audioCtx.currentTime);
      compressor.ratio.setValueAtTime(4, audioCtx.currentTime);
      compressor.attack.setValueAtTime(0.005, audioCtx.currentTime);
      compressor.release.setValueAtTime(0.25, audioCtx.currentTime);

      const destination = audioCtx.createMediaStreamDestination();

      source.connect(gainNode);
      gainNode.connect(compressor);
      compressor.connect(destination);

      const boostedAudioTrack = destination.stream.getAudioTracks()[0];
      const boostedStream = new MediaStream([
        ...rawStream.getVideoTracks(),
        boostedAudioTrack,
      ]);
      boostedStreamRef.current = boostedStream;
      return boostedStream;
    } catch (err) {
      console.warn('Audio booster setup fallback to raw stream:', err);
      return rawStream;
    }
  }, []);

  const resetControlsTimer = useCallback(() => {
    setShowOverlayControls(true);
    if (controlsTimerRef.current) {
      clearTimeout(controlsTimerRef.current);
    }
    controlsTimerRef.current = setTimeout(() => {
      setShowOverlayControls(false);
    }, 4000);
  }, []);

  const toggleOverlayControls = useCallback(() => {
    setShowOverlayControls((prev) => {
      if (controlsTimerRef.current) {
        clearTimeout(controlsTimerRef.current);
        controlsTimerRef.current = null;
      }
      if (prev) {
        return false;
      } else {
        controlsTimerRef.current = setTimeout(() => {
          setShowOverlayControls(false);
        }, 4000);
        return true;
      }
    });
  }, []);

  const handleVideoTouchStart = useCallback((e: React.TouchEvent) => {
    if (e.touches.length > 1) return;
    touchStartPosRef.current = {
      x: e.touches[0].clientX,
      y: e.touches[0].clientY,
      time: Date.now(),
    };
  }, []);

  const handleVideoTouchEnd = useCallback((e: React.TouchEvent) => {
    if (!touchStartPosRef.current || e.changedTouches.length === 0) return;
    const touch = e.changedTouches[0];
    const dx = Math.abs(touch.clientX - touchStartPosRef.current.x);
    const dy = Math.abs(touch.clientY - touchStartPosRef.current.y);
    const dt = Date.now() - touchStartPosRef.current.time;
    touchStartPosRef.current = null;

    // Detect quick, intentional single-tap (under 400ms, moved less than 15px)
    if (dx < 15 && dy < 15 && dt < 400) {
      lastTouchTimeRef.current = Date.now();
      if (isAutoplayBlocked) {
        handleUnmuteAudio();
      } else {
        toggleOverlayControls();
      }
    }
  }, [isAutoplayBlocked, handleUnmuteAudio, toggleOverlayControls]);

  const handleVideoClick = useCallback(() => {
    // Prevent duplicate trigger from mobile synthesized click event
    if (Date.now() - lastTouchTimeRef.current < 650) return;
    if (isAutoplayBlocked) {
      handleUnmuteAudio();
      return;
    }
    toggleOverlayControls();
  }, [isAutoplayBlocked, handleUnmuteAudio, toggleOverlayControls]);

  const handleVideoMouseMove = useCallback(() => {
    // Only reset timer on desktop mouse moves
    if (Date.now() - lastTouchTimeRef.current < 1000) return;
    resetControlsTimer();
  }, [resetControlsTimer]);

  useEffect(() => {
    if (isPlaying) {
      resetControlsTimer();
    } else {
      setShowOverlayControls(true);
      if (controlsTimerRef.current) clearTimeout(controlsTimerRef.current);
    }
  }, [isPlaying, resetControlsTimer]);

  useEffect(() => {
    return () => {
      if (controlsTimerRef.current) clearTimeout(controlsTimerRef.current);
    };
  }, []);

  // Auto-open sidebar on larger screens
  useEffect(() => {
    if (typeof window !== 'undefined' && window.innerWidth >= 768) {
      setShowSidebar(true);
    }
  }, []);

  // A rejected join returns to the name form with the reason.
  useEffect(() => {
    if (room.joinError) {
      setHasEnteredName(false);
      setNameValidationError(room.joinError);
      room.clearJoinError();
    }
  }, [room.joinError, room.clearJoinError]);

  // Join room on mount ONLY IF host already entered a valid name on homepage
  useEffect(() => {
    if (hostInitialValid && searchName.trim()) {
      const val = validateDisplayName(searchName);
      if (val.isValid) {
        room.joinRoom(roomId, val.cleanName, searchPassword, isHostParam, initialTheme);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Attach remote stream or local preview to video, manage audio tracks, apply 200% volume booster & handle autoplay policies
  useEffect(() => {
    if (!videoRef.current) return;
    if (room.remoteStream) {
      const stream = room.remoteStream;
      const updateAudioStatus = () => {
        const audioTracks = stream.getAudioTracks();
        setHasRemoteAudioTrack(audioTracks.length > 0 && audioTracks.some(t => t.enabled));
      };
      updateAudioStatus();

      const boosted = applyAudioBooster(stream, volumeBoostRef.current);
      if (videoRef.current.srcObject !== boosted) {
        videoRef.current.srcObject = boosted;
      }
      videoRef.current.muted = isVideoMuted;

      const handleTrackChange = () => {
        updateAudioStatus();
        if (videoRef.current && stream.getAudioTracks().length > 0) {
          const reboosted = applyAudioBooster(stream, volumeBoostRef.current);
          if (videoRef.current.srcObject !== reboosted) {
            videoRef.current.srcObject = reboosted;
          }
        }
      };

      stream.addEventListener('addtrack', handleTrackChange);
      stream.addEventListener('removetrack', updateAudioStatus);

      const playPromise = videoRef.current.play();
      if (playPromise !== undefined) {
        playPromise.catch((err) => {
          console.warn('Playback with audio blocked by browser policy:', err);
          setIsAutoplayBlocked(true);
          // Keep UI state in sync with the element: it is muted until unmuted.
          setIsVideoMuted(true);
          if (videoRef.current) {
            videoRef.current.muted = true;
            videoRef.current.play().catch(() => {});
          }
        });
      }
      return () => {
        stream.removeEventListener('addtrack', handleTrackChange);
        stream.removeEventListener('removetrack', updateAudioStatus);
      };
    } else if (room.localStream) {
      if (videoRef.current.srcObject !== room.localStream) {
        videoRef.current.srcObject = room.localStream;
      }
      videoRef.current.muted = true; // Host local preview muted to avoid local echo
      videoRef.current.play().catch(() => {});
      setHasRemoteAudioTrack(false);
      setIsAutoplayBlocked(false);
    } else {
      videoRef.current.srcObject = null;
      setHasRemoteAudioTrack(false);
      setIsAutoplayBlocked(false);
    }
  }, [room.remoteStream, room.localStream, isVideoMuted, applyAudioBooster]);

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

const checkIsMobile = () => {
  if (typeof window === 'undefined') return false;
  const isTouch = 'ontouchstart' in window || (typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0);
  const isMobileUA = typeof navigator !== 'undefined' && /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);
  const isSmallScreen = window.innerWidth < 800;
  return isMobileUA || (isTouch && isSmallScreen);
};

  const handleToggleHorizontalCinema = useCallback(async () => {
    const isMobile = checkIsMobile();
    const isPortrait = typeof window !== 'undefined' && window.innerHeight > window.innerWidth;
    const container = videoContainerRef.current;
    const video = videoRef.current;

    const isCurrentlyFullscreen = Boolean(
      document.fullscreenElement ||
      (document as any).webkitFullscreenElement ||
      (document as any).mozFullScreenElement
    ) || isFullscreen || isForceLandscape;

    if (!isCurrentlyFullscreen) {
      // 1. Prioritize container-level fullscreen so ONLY video player fills the whole screen (100vw x 100vh)
      try {
        if (container?.requestFullscreen) {
          await container.requestFullscreen();
        } else if ((container as any)?.webkitRequestFullscreen) {
          await (container as any).webkitRequestFullscreen();
        } else if ((container as any)?.mozRequestFullScreen) {
          await (container as any).mozRequestFullScreen();
        } else if ((container as any)?.msRequestFullscreen) {
          await (container as any).msRequestFullscreen();
        } else if (video && (video as any).webkitEnterFullscreen) {
          (video as any).webkitEnterFullscreen();
        } else if (document.documentElement.requestFullscreen) {
          await document.documentElement.requestFullscreen();
        }
      } catch (err) {
        console.warn('Container fullscreen request failed, falling back:', err);
        try {
          if (document.documentElement.requestFullscreen) {
            await document.documentElement.requestFullscreen();
          }
        } catch {}
      }

      // 2. Try native orientation lock to landscape (works on Android Chrome in fullscreen)
      let locked = false;
      if (typeof screen !== 'undefined' && screen.orientation && 'lock' in screen.orientation) {
        try {
          await (screen.orientation as any).lock('landscape');
          locked = true;
        } catch {
          locked = false;
        }
      }

      // 3. For mobile portrait without native orientation lock: activate forced landscape CSS rotation
      // On desktop, NEVER force landscape rotation.
      if (isMobile && isPortrait && !locked) {
        setIsForceLandscape(true);
      } else {
        setIsForceLandscape(false);
      }

      setVideoFit('contain');
      setIsFullscreen(true);
    } else {
      // Exit fullscreen & return to normal layout
      try {
        if (document.fullscreenElement && document.exitFullscreen) {
          await document.exitFullscreen().catch(() => {});
        } else if ((document as any).webkitExitFullscreen) {
          await (document as any).webkitExitFullscreen().catch(() => {});
        } else if ((document as any).mozCancelFullScreen) {
          await (document as any).mozCancelFullScreen().catch(() => {});
        }
        if (typeof screen !== 'undefined' && screen.orientation && 'unlock' in screen.orientation) {
          try { (screen.orientation as any).unlock(); } catch {}
        }
      } catch {}
      setIsFullscreen(false);
      setIsForceLandscape(false);
    }
  }, [isFullscreen, isForceLandscape]);

  const handleToggleRotate = useCallback(() => {
    setIsForceLandscape((prev) => !prev);
  }, []);

  const handleToggleFullscreen = useCallback(() => {
    handleToggleHorizontalCinema();
  }, [handleToggleHorizontalCinema]);

  useEffect(() => {
    const handleOrientationOrResize = () => {
      if (typeof window === 'undefined') return;
      const isLandscapePhysical = window.innerWidth > window.innerHeight;
      if (isLandscapePhysical && isForceLandscape) {
        // Device is already physically horizontal, disable CSS rotation
        setIsForceLandscape(false);
      }
    };
    window.addEventListener('resize', handleOrientationOrResize);
    window.addEventListener('orientationchange', handleOrientationOrResize);
    return () => {
      window.removeEventListener('resize', handleOrientationOrResize);
      window.removeEventListener('orientationchange', handleOrientationOrResize);
    };
  }, [isForceLandscape]);

  useEffect(() => {
    const handleFsChange = () => {
      const isFs = Boolean(
        document.fullscreenElement ||
        (document as any).webkitFullscreenElement ||
        (document as any).mozFullScreenElement
      );
      setIsFullscreen(isFs);
      if (!isFs) {
        setIsForceLandscape(false);
        if (typeof screen !== 'undefined' && screen.orientation && 'unlock' in screen.orientation) {
          try { (screen.orientation as any).unlock(); } catch {}
        }
      }
    };
    document.addEventListener('fullscreenchange', handleFsChange);
    document.addEventListener('webkitfullscreenchange', handleFsChange);
    document.addEventListener('mozfullscreenchange', handleFsChange);
    return () => {
      document.removeEventListener('fullscreenchange', handleFsChange);
      document.removeEventListener('webkitfullscreenchange', handleFsChange);
      document.removeEventListener('mozfullscreenchange', handleFsChange);
    };
  }, []);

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
              {tab === 'chat' && <MessageSquare className="w-3.5 h-3.5" />}
              {tab === 'peers' && <Users className="w-3.5 h-3.5" />}
              {tab === 'fun' && <Gamepad2 className="w-3.5 h-3.5" />}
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
              <div className="text-[10px] text-purple-400 font-bold tracking-wider mb-1 flex items-center gap-1.5">
                <Pin className="w-3 h-3 text-purple-400" />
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
                <MessageSquare className="w-8 h-8 mb-2 text-slate-600" />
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
              <div className="text-center text-xs text-rose-400 py-2 font-medium flex items-center justify-center gap-1.5">
                <VolumeX className="w-3.5 h-3.5" />
                <span>Kamu sedang di-mute oleh host</span>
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
                    className={`touch-target flex items-center justify-center text-xs p-1.5 rounded-lg transition-colors ${
                      isSpoiler
                        ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                    title="Tandai spoiler"
                    aria-label="Toggle spoiler"
                  >
                    <ShieldAlert className="w-3.5 h-3.5" />
                  </button>
                </div>
                <button
                  onClick={handleSendChat}
                  disabled={!chatInput.trim()}
                  className="touch-target px-3.5 py-2 rounded-xl text-white font-bold text-xs sm:text-sm bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 disabled:opacity-40 transition-all flex items-center justify-center gap-1.5 shrink-0"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Kirim</span>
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
                <Clock className="w-3.5 h-3.5 text-amber-400" />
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
                      {peer.micOn ? (
                        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-emerald-950/80 border border-emerald-500/50 text-emerald-300 flex items-center gap-1" title="Mic Aktif">
                          <Mic className="w-2.5 h-2.5 text-emerald-400 animate-pulse" />
                          <span className="text-[9px]">Mic</span>
                        </span>
                      ) : (
                        <span className="text-xs text-slate-500" title="Mic Mati"><MicOff className="w-3 h-3" /></span>
                      )}
                      {peer.isMuted && (
                        <span className="text-xs text-rose-400 flex items-center gap-0.5">
                          <VolumeX className="w-3 h-3" />
                          <span>Muted</span>
                        </span>
                      )}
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
                    {peer.isMuted ? (
                      <button
                        onClick={() => room.unmutePeer(peer.id)}
                        className="touch-target p-1.5 rounded-lg text-emerald-400 hover:text-emerald-300 hover:bg-emerald-950/40 text-xs"
                        title="Unmute Peserta"
                        aria-label="Unmute Peserta"
                      >
                        <Volume2 className="w-3.5 h-3.5" />
                      </button>
                    ) : (
                      <button
                        onClick={() => room.mutePeer(peer.id)}
                        className="touch-target p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-950/30 text-xs"
                        title="Mute Peserta"
                        aria-label="Mute Peserta"
                      >
                        <VolumeX className="w-3.5 h-3.5" />
                      </button>
                    )}
                    <button
                      onClick={() => room.transferHost(peer.id)}
                      className="touch-target p-1.5 rounded-lg text-slate-400 hover:text-amber-400 hover:bg-white/10 text-xs"
                      title="Oper Host"
                      aria-label="Oper Host"
                    >
                      <Crown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => room.kickPeer(peer.id)}
                      className="touch-target p-1.5 rounded-lg text-rose-400 hover:text-rose-300 hover:bg-rose-950/40 text-xs"
                      title="Keluarkan"
                      aria-label="Keluarkan"
                    >
                      <UserX className="w-3.5 h-3.5" />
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
                <span className="font-bold">Pencapaian Kamu</span>
                <span className="flex items-center gap-1">
                  <span>({room.localPeer.achievements.length}/{ACHIEVEMENTS.length})</span>
                  {showAchievements ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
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
      className={`h-dvh flex flex-col overflow-hidden text-slate-100 ${
        room.bioskopMode ? 'popcorn-cursor' : ''
      }`}
      style={{
        backgroundColor: currentTheme.colors.bg,
        '--theme-accent': currentTheme.colors.accent,
      } as React.CSSProperties}
    >
      {/* Waiting room: the host must approve this peer before it joins */}
      {room.isWaiting && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/85 backdrop-blur-md p-6">
          <div className="w-full max-w-sm rounded-2xl border border-purple-500/40 bg-[#0e1026] p-6 text-center shadow-2xl">
            <div className="text-4xl mb-3 animate-pulse">⏳</div>
            <h2 className="text-lg font-black text-white mb-1">Menunggu Persetujuan Host</h2>
            <p className="text-xs text-slate-400 mb-5 leading-relaxed">
              Kamu sudah masuk antrean. Host akan menyetujui permintaanmu sebentar lagi.
            </p>
            <button
              onClick={() => {
                room.leaveRoom();
                setHasEnteredName(false);
              }}
              className="px-4 py-2 rounded-xl border border-slate-600 text-xs font-semibold text-slate-300 hover:text-white hover:border-slate-400 transition-all"
            >
              Batalkan
            </button>
          </div>
        </div>
      )}

      {/* Bioskop Dim Mode Overlay */}
      {room.bioskopMode && <div className="bioskop-overlay" />}

      {/* Dynamic Theme Ambient Glow */}
      <div
        className="fixed inset-0 pointer-events-none transition-all duration-700 z-0 opacity-40"
        style={{
          background: `radial-gradient(ellipse at 50% 30%, ${currentTheme.colors.accent}40 0%, transparent 65%), radial-gradient(circle at 10% 80%, ${currentTheme.colors.accent}20 0%, transparent 50%)`,
        }}
        aria-hidden="true"
      />

      {/* Remote Voice Audio Elements for WebRTC Voice Chat */}
      {Object.entries(room.voiceStreams).map(([peerId, stream]) => {
        const peer = room.peers.find((p) => p.id === peerId);
        const isPeerSilenced = peer?.isMuted;
        return (
          <audio
            key={peerId}
            autoPlay
            playsInline
            muted={isPeerSilenced}
            ref={(el) => {
              if (el && el.srcObject !== stream) {
                el.srcObject = stream;
                el.play().catch(() => {});
              }
            }}
          />
        );
      })}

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

          {/* Quick Theme Picker Toggle */}
          <button
            onClick={() => setShowThemes((v) => !v)}
            className="touch-target px-2.5 sm:px-3 py-1.5 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition-all active:scale-95 bg-[#141535] hover:bg-[#1c1e48] border-slate-700 text-slate-200"
            style={{
              borderColor: showThemes ? currentTheme.colors.accent : undefined,
              boxShadow: showThemes ? `0 0 15px ${currentTheme.colors.accent}40` : undefined,
            }}
            title="Ganti Suasana & Tema Room"
            aria-label="Pilih Tema Room"
          >
            <Palette className="w-3.5 h-3.5 text-cyan-400" />
            <span className="hidden sm:inline">{currentTheme.name}</span>
          </button>

          {/* Voice Chat Mic Toggle Button */}
          <button
            onClick={room.isHostMuted ? () => alert('Kamu telah di-mute oleh Host. Hanya host yang dapat membuka mute.') : room.toggleMic}
            disabled={room.isHostMuted}
            className={`touch-target px-2.5 sm:px-3 py-1.5 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition-all active:scale-95 ${
              room.isHostMuted
                ? 'bg-rose-950/60 border-rose-500/50 text-rose-300 cursor-not-allowed opacity-80'
                : room.isMicOn
                ? 'bg-emerald-950/80 border-emerald-500 text-emerald-300 shadow-[0_0_15px_rgba(16,185,129,0.35)]'
                : 'bg-[#141535] hover:bg-[#1c1e48] border-slate-700 text-slate-300'
            }`}
            title={
              room.isHostMuted
                ? 'Kamu di-mute oleh host (Terkunci)'
                : room.isMicOn
                ? 'Matikan Mikrofon'
                : 'Nyalakan Mikrofon untuk Bicara'
            }
            aria-label="Toggle Microphone"
          >
            {room.isHostMuted ? (
              <Lock className="w-3.5 h-3.5 text-rose-400" />
            ) : room.isMicOn ? (
              <Mic className="w-3.5 h-3.5 text-emerald-400 animate-pulse" />
            ) : (
              <MicOff className="w-3.5 h-3.5 text-slate-400" />
            )}
            <span className="hidden sm:inline">
              {room.isHostMuted ? 'Muted Host' : room.isMicOn ? 'Mic Aktif' : 'Mic Mati'}
            </span>
          </button>

          {/* Share Link Button */}
          <button
            onClick={handleCopyLink}
            className="touch-target px-2.5 sm:px-3 py-1.5 rounded-xl bg-purple-950/40 hover:bg-purple-900/60 border border-purple-500/30 text-purple-300 text-xs font-semibold flex items-center gap-1.5 transition-all active:scale-95"
            title="Salin Link Room"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Share2 className="w-3.5 h-3.5" />}
            <span className="hidden sm:inline">
              {copied ? 'Link Tersalin!' : 'Share Link'}
            </span>
          </button>

          {/* Toggle Panel Button (Desktop) */}
          <button
            onClick={() => setShowSidebar((s) => !s)}
            className="hidden md:flex touch-target px-3 py-1.5 rounded-xl bg-[#141535] hover:bg-[#1c1e48] border border-slate-700 text-slate-200 text-xs font-semibold items-center gap-1.5 transition-all active:scale-95"
            aria-label="Toggle sidebar"
          >
            {showSidebar ? <PanelRightClose className="w-3.5 h-3.5" /> : <PanelRightOpen className="w-3.5 h-3.5" />}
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
        <div
          className="flex-1 flex flex-col min-w-0 transition-colors duration-500 relative"
          style={{ backgroundColor: `${currentTheme.colors.bg}f2` }}
        >
          {/* Main Video Player / Canvas */}
          <div
            ref={videoContainerRef}
            id="video-container-player"
            onClick={handleVideoClick}
            onMouseMove={handleVideoMouseMove}
            onTouchStart={handleVideoTouchStart}
            onTouchEnd={handleVideoTouchEnd}
            className={`flex-1 relative flex items-center justify-center min-h-0 overflow-hidden group select-none transition-all duration-300 cursor-pointer ${
              isForceLandscape
                ? 'mobile-force-landscape'
                : isFullscreen && typeof document !== 'undefined' && !document.fullscreenElement
                ? 'desktop-cinema-fallback'
                : ''
            }`}
            style={{ backgroundColor: `${currentTheme.colors.bg}d9` }}
          >
            {room.localStream || room.remoteStream ? (
              <div
                className={`w-full h-full flex items-center justify-center relative transition-all duration-300 ${
                  isForceLandscape ? 'cinema-rotate-landscape' : ''
                }`}
              >
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted={room.localStream ? true : isVideoMuted}
                  data-darfinwatch="true"
                  className={`w-full h-full ${
                    videoFit === 'cover' ? 'object-cover' : 'object-contain'
                  } max-h-full transition-all duration-200 pointer-events-none`}
                  onDoubleClick={() => setVideoFit((f) => (f === 'contain' ? 'cover' : 'contain'))}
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

                {/* Floating Reaction Emojis inside Cinema Video Player */}
                <div className="absolute inset-0 pointer-events-none z-20 overflow-hidden" aria-hidden="true">
                  {room.reactions.map((r) => (
                    <div
                      key={r.id}
                      className="absolute bottom-20 animate-emoji-float text-4xl sm:text-5xl drop-shadow-[0_2px_10px_rgba(0,0,0,0.8)]"
                      style={{ left: `${r.x}%` }}
                    >
                      {r.emoji}
                    </div>
                  ))}
                </div>

                {/* Autoplay Audio Blocked Prompt Banner */}
                {isAutoplayBlocked && (
                  <div
                    onClick={(e) => {
                      e.stopPropagation();
                      handleUnmuteAudio();
                    }}
                    className="absolute top-4 inset-x-0 mx-auto max-w-sm px-4 z-30 pointer-events-auto"
                  >
                    <button
                      onClick={handleUnmuteAudio}
                      className="w-full py-2.5 px-4 rounded-2xl bg-gradient-to-r from-purple-600 via-pink-600 to-amber-500 text-white font-bold text-xs sm:text-sm shadow-[0_0_25px_rgba(236,72,153,0.6)] flex items-center justify-center gap-2 border border-white/20 active:scale-95 transition-all hover:brightness-110 animate-bounce"
                      aria-label="Aktifkan Suara Film"
                    >
                      <Volume2 className="w-4 h-4 sm:w-5 sm:h-5 animate-pulse text-amber-200" />
                      <span>Ketuk untuk Aktifkan Suara Film</span>
                    </button>
                  </div>
                )}

                {/* Top Video Header Bar: Audio Status & Quick Fullscreen Button */}
                <div
                  className={`absolute inset-x-0 top-0 pointer-events-none transition-all duration-300 ease-out z-20 flex items-center justify-between p-3 sm:p-4 bg-gradient-to-b from-black/85 via-black/40 to-transparent ${
                    showOverlayControls ? 'opacity-100 translate-y-0' : 'opacity-0 -translate-y-3'
                  }`}
                >
                  {/* Left: Audio Status Pill */}
                  {room.remoteStream ? (
                    <div
                      onClick={(e) => e.stopPropagation()}
                      onTouchStart={(e) => e.stopPropagation()}
                      onTouchEnd={(e) => e.stopPropagation()}
                      className={`pointer-events-auto px-2.5 py-1.5 rounded-xl backdrop-blur-md border text-xs font-semibold flex items-center gap-1.5 shadow-lg select-none ${
                        hasRemoteAudioTrack
                          ? 'bg-emerald-950/85 border-emerald-500/50 text-emerald-300 shadow-emerald-500/20'
                          : 'bg-amber-950/85 border-amber-500/50 text-amber-300 shadow-amber-500/20'
                      }`}
                      title={hasRemoteAudioTrack ? 'Audio tab host aktif' : 'Host belum share audio tab'}
                    >
                      {hasRemoteAudioTrack ? (
                        <>
                          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                          <span>Audio On</span>
                        </>
                      ) : (
                        <>
                          <span className="w-2 h-2 rounded-full bg-amber-400" />
                          <span>No Audio</span>
                        </>
                      )}
                    </div>
                  ) : null}
                </div>

                {/* Bottom Video Controls Overlay Bar */}
                <div
                  className={`absolute inset-x-0 bottom-0 pointer-events-none transition-all duration-300 ease-out z-20 flex flex-wrap items-center justify-between gap-2 p-3 sm:p-4 bg-gradient-to-t from-black/95 via-black/60 to-transparent ${
                    showOverlayControls ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-3'
                  }`}
                >
                  {/* Left: Time & Volume */}
                  <div
                    onClick={(e) => e.stopPropagation()}
                    onTouchStart={(e) => e.stopPropagation()}
                    onTouchEnd={(e) => e.stopPropagation()}
                    className="pointer-events-auto flex items-center gap-1.5 sm:gap-2"
                  >
                    {/* Video Playback Time Overlay */}
                    <div className="px-2.5 py-1.5 rounded-xl bg-black/75 backdrop-blur-md border border-white/15 text-purple-300 text-xs font-mono font-semibold flex items-center gap-1.5 shadow-lg select-none">
                      {isPlaying ? (
                        <Play className="w-3 h-3 fill-current text-purple-400" />
                      ) : (
                        <Pause className="w-3 h-3 fill-current text-amber-400" />
                      )}
                      <span>{formatTime(videoTime)}</span>
                    </div>

                    {/* Volume & 200% Booster Controls */}
                    <div className="flex items-center gap-1 sm:gap-1.5 bg-black/80 backdrop-blur-md border border-white/15 px-2 py-1 rounded-xl shadow-lg">
                      {/* Mute/Unmute Button */}
                      <button
                        onClick={() => {
                          if (videoRef.current) {
                            const nextMuted = !isVideoMuted;
                            videoRef.current.muted = nextMuted;
                            setIsVideoMuted(nextMuted);
                            if (!nextMuted) {
                              setIsAutoplayBlocked(false);
                              ensureAudioContextRunning();
                            }
                          }
                        }}
                        className={`touch-target p-1 rounded-lg transition-colors flex items-center gap-1 text-xs font-semibold ${
                          isVideoMuted
                            ? 'text-rose-400 hover:text-rose-300'
                            : volumeBoost > 100
                            ? 'text-amber-400 hover:text-amber-300'
                            : 'text-emerald-400 hover:text-emerald-300'
                        }`}
                        title={isVideoMuted ? 'Buka Suara (Unmute)' : 'Matikan Suara (Mute)'}
                        aria-label="Toggle Audio Mute"
                      >
                        {isVideoMuted ? (
                          <VolumeX className="w-4 h-4 text-rose-400" />
                        ) : (
                          <Volume2
                            className={`w-4 h-4 ${
                              volumeBoost > 100 ? 'text-amber-400 animate-pulse' : 'text-emerald-400'
                            }`}
                          />
                        )}
                        <span className="hidden sm:inline">
                          {isVideoMuted ? 'Mute' : 'Suara'}
                        </span>
                      </button>

                      {/* Interactive Volume Slider (0 - 200%) */}
                      <div className="flex items-center gap-1.5 pl-0.5">
                        <input
                          type="range"
                          min="0"
                          max="200"
                          step="5"
                          value={isVideoMuted ? 0 : volumeBoost}
                          onChange={(e) => handleVolumeChange(Number(e.target.value))}
                          className="w-14 xs:w-16 sm:w-20 md:w-24 h-1.5 bg-slate-700 rounded-lg appearance-none cursor-pointer accent-amber-400 hover:accent-amber-300 touch-pan-x"
                          title={`Volume: ${isVideoMuted ? 0 : volumeBoost}% (Max 200% Booster)`}
                          aria-label="Volume Slider 200%"
                        />
                        <span
                          className={`text-[10px] sm:text-xs font-mono font-bold px-1.5 py-0.5 rounded ${
                            isVideoMuted
                              ? 'bg-rose-950/80 text-rose-300 border border-rose-500/30'
                              : volumeBoost > 100
                              ? 'bg-amber-950/80 text-amber-300 border border-amber-500/40 shadow-[0_0_8px_rgba(245,158,11,0.3)]'
                              : 'bg-emerald-950/80 text-emerald-300 border border-emerald-500/30'
                          }`}
                        >
                          {isVideoMuted ? '0%' : `${volumeBoost}%`}
                        </span>

                        {/* Quick 200% Booster Preset Toggle */}
                        <button
                          onClick={() => handleVolumeChange(volumeBoost === 200 ? 100 : 200)}
                          className={`px-1.5 py-0.5 rounded text-[9px] font-black uppercase tracking-wider border transition-all active:scale-95 ${
                            volumeBoost === 200 && !isVideoMuted
                              ? 'bg-gradient-to-r from-amber-500 to-rose-500 text-white border-amber-300 shadow-[0_0_10px_rgba(245,158,11,0.5)]'
                              : 'bg-white/10 text-slate-300 border-white/15 hover:bg-white/20'
                          }`}
                          title="Klik untuk ubah cepat 200% Booster / 100% Normal"
                          aria-label="Quick Booster 200%"
                        >
                          ⚡200%
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Right: Putar, Pas/Penuh, and Primary Hero Full Layar Button */}
                  <div
                    onClick={(e) => e.stopPropagation()}
                    onTouchStart={(e) => e.stopPropagation()}
                    onTouchEnd={(e) => e.stopPropagation()}
                    className="pointer-events-auto flex items-center gap-1.5"
                  >
                    {/* Manual 90deg Rotate Button */}
                    <button
                      onClick={handleToggleRotate}
                      className={`touch-target px-2.5 py-1.5 rounded-xl text-xs font-semibold backdrop-blur-md border transition-all flex items-center gap-1.5 shadow-lg active:scale-95 ${
                        isForceLandscape
                          ? 'bg-amber-900/90 border-amber-400 text-amber-200 shadow-amber-500/30'
                          : 'bg-black/75 hover:bg-black/90 border-white/20 text-slate-200'
                      }`}
                      title="Putar Orientasi Layar (90° Landscape)"
                      aria-label="Toggle Rotate Orientation"
                    >
                      <RotateCw className="w-3.5 h-3.5" />
                      <span>Putar</span>
                    </button>

                    {/* Fill vs Fit Toggle */}
                    <button
                      onClick={() => setVideoFit((f) => (f === 'contain' ? 'cover' : 'contain'))}
                      className={`touch-target px-2.5 py-1.5 rounded-xl text-xs font-semibold backdrop-blur-md border transition-all flex items-center gap-1.5 shadow-lg active:scale-95 ${
                        videoFit === 'cover'
                          ? 'bg-cyan-900/90 border-cyan-400 text-cyan-200 shadow-cyan-500/30'
                          : 'bg-black/75 hover:bg-black/90 border-white/20 text-slate-200'
                      }`}
                      title={videoFit === 'cover' ? 'Kembali ke ukuran standar (Fit)' : 'Perbesar penuhi layar (Fill)'}
                      aria-label="Toggle Full Size Video"
                    >
                      {videoFit === 'cover' ? (
                        <Scaling className="w-3.5 h-3.5 text-cyan-300" />
                      ) : (
                        <Scan className="w-3.5 h-3.5 text-slate-300" />
                      )}
                      <span>{videoFit === 'cover' ? 'Penuh' : 'Pas'}</span>
                    </button>

                    {/* Primary Hero Full Layar Button */}
                    <button
                      onClick={handleToggleHorizontalCinema}
                      className="touch-target px-3 sm:px-4 py-1.5 rounded-xl bg-gradient-to-r from-purple-600 via-indigo-600 to-purple-600 hover:brightness-110 backdrop-blur-md border border-purple-400/80 text-white text-xs font-bold transition-all flex items-center gap-1.5 shadow-[0_0_20px_rgba(168,85,246,0.55)] active:scale-95 shrink-0"
                      title={isFullscreen || isForceLandscape ? 'Keluar Fullscreen' : 'Putar & Full Layar Horizontal'}
                      aria-label="Toggle Full Horizontal Screen"
                    >
                      {isFullscreen || isForceLandscape ? (
                        <Minimize className="w-4 h-4 text-purple-200" />
                      ) : (
                        <Maximize className="w-4 h-4 text-purple-200" />
                      )}
                      <span className="font-black tracking-wide">
                        {isFullscreen || isForceLandscape ? 'Kecilkan' : 'Full Layar'}
                      </span>
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <div
                onClick={(e) => e.stopPropagation()}
                onTouchStart={(e) => e.stopPropagation()}
                onTouchEnd={(e) => e.stopPropagation()}
                className="text-center p-6 max-w-md mx-auto relative z-10"
              >
                <div
                  className="w-20 h-20 sm:w-24 sm:h-24 rounded-3xl mx-auto mb-4 flex items-center justify-center text-4xl sm:text-5xl shadow-2xl transition-all duration-500 border"
                  style={{
                    backgroundColor: `${currentTheme.colors.accent}20`,
                    boxShadow: `0 0 50px ${currentTheme.colors.accent}40`,
                    borderColor: `${currentTheme.colors.accent}60`,
                  }}
                >
                  {currentTheme.icon}
                </div>
                <h3 className="text-lg sm:text-xl font-black text-white mb-2">
                  Belum Ada Siaran Film
                </h3>
                {room.isHost ? (
                  <div>
                    <p className="text-xs sm:text-sm text-slate-300 mb-2 leading-relaxed">
                      Kamu adalah Host. Mulai share layar pemutar film (browser tab / aplikasi) untuk broadcast ke penonton.
                    </p>
                    <div className="mb-5 p-3 rounded-xl bg-purple-950/40 border border-purple-500/30 text-left text-xs text-purple-200 max-w-sm mx-auto">
                      <span className="font-bold text-amber-300">💡 Tips Suara Film:</span> Saat popup browser muncul, pilih <span className="font-semibold text-white">Tab Chrome</span> (bukan Window) dan pastikan centang <span className="font-semibold text-white">"Also share tab audio"</span> agar peserta bisa dengar suara film.
                    </div>
                    <button
                      onClick={room.startCapture}
                      className="touch-target group px-6 py-3.5 rounded-2xl font-bold text-sm sm:text-base text-white shadow-xl active:scale-95 transition-all inline-flex items-center gap-2.5"
                      style={{
                        background: `linear-gradient(135deg, ${currentTheme.colors.accent}, #6366f1)`,
                        boxShadow: `0 0 30px ${currentTheme.colors.accent}50`,
                      }}
                    >
                      <span>🖥️</span>
                      <span>Mulai Screen Capture</span>
                    </button>
                  </div>
                ) : (
                  <div>
                    <p className="text-xs sm:text-sm text-slate-400 leading-relaxed mb-2">
                      Menunggu Host memulai screen capture player film...
                    </p>
                    <p className="text-[11px] text-slate-500">
                      Pastikan volume perangkat kamu aktif agar langsung mendengar suara film saat siaran dimulai.
                    </p>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Quick Reaction & Action Bar */}
          <div className="shrink-0 h-13 sm:h-14 px-2 sm:px-3 bg-[#0d0e22] border-t border-purple-500/20 flex items-center justify-between gap-1.5 sm:gap-3 overflow-hidden">
            {/* Quick Emoji Reactions - EXPANDED CONTAINER (Takes ~75% of screen on mobile) */}
            <div className="flex-1 min-w-0 relative flex items-center overflow-hidden">
              <div className="w-full flex items-center gap-1 sm:gap-1.5 overflow-x-auto no-scrollbar py-1 scroll-smooth">
                {QUICK_REACTIONS.map((emoji) => (
                  <button
                    key={emoji}
                    onClick={() => room.sendReaction(emoji)}
                    className="touch-target text-xl sm:text-2xl hover:scale-125 active:scale-90 transition-transform p-1 sm:p-1.5 rounded-xl hover:bg-white/10 shrink-0"
                    aria-label={`React ${emoji}`}
                  >
                    {emoji}
                  </button>
                ))}
              </div>
              {/* Subtle scroll indicator gradient on the right */}
              <div className="absolute right-0 top-0 bottom-0 w-3 bg-gradient-to-l from-[#0d0e22] to-transparent pointer-events-none" />
            </div>

            {/* Vertical Separator on Mobile */}
            <div className="h-6 w-px bg-purple-500/20 shrink-0 md:hidden" />

            {/* Mobile Pinned Quick Actions (Sleek, Compact & Space-Efficient) */}
            <div className="flex md:hidden items-center gap-1.5 shrink-0">
              {/* Compact Mic Button */}
              <button
                onClick={room.isHostMuted ? () => alert('Kamu telah di-mute oleh Host. Hanya host yang dapat membuka mute.') : room.toggleMic}
                disabled={room.isHostMuted}
                className={`w-9 h-9 rounded-xl border flex items-center justify-center transition-all active:scale-95 shrink-0 ${
                  room.isHostMuted
                    ? 'bg-rose-950/60 border-rose-500/50 text-rose-300 opacity-80'
                    : room.isMicOn
                    ? 'bg-emerald-950/80 border-emerald-500 text-emerald-300 shadow-[0_0_10px_rgba(16,185,129,0.3)]'
                    : 'bg-[#141535] border-slate-700 text-slate-300'
                }`}
                title={room.isHostMuted ? 'Di-mute Host (Terkunci)' : room.isMicOn ? 'Matikan Mic' : 'Nyalakan Mic'}
                aria-label="Toggle Mobile Mic"
              >
                <span className="flex items-center justify-center">
                  {room.isHostMuted ? <Lock className="w-4 h-4 text-rose-400" /> : room.isMicOn ? <Mic className="w-4 h-4 text-emerald-300 animate-pulse" /> : <MicOff className="w-4 h-4 text-slate-300" />}
                </span>
              </button>

              {/* Compact Chat Button with Count Badge */}
              <button
                onClick={() => openTab('chat')}
                className="h-9 px-2.5 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold flex items-center gap-1.5 shadow-[0_0_12px_rgba(139,92,246,0.3)] active:scale-95 transition-all shrink-0"
                aria-label="Buka Chat"
              >
                <MessageSquare className="w-4 h-4" />
                {room.messages.filter((m) => m.type !== 'system').length > 0 && (
                  <span className="text-[10px] px-1 py-0.2 rounded-full bg-purple-950 text-purple-200 font-extrabold border border-purple-400/40">
                    {room.messages.filter((m) => m.type !== 'system').length}
                  </span>
                )}
              </button>

              {/* Compact Fun Button */}
              <button
                onClick={() => openTab('fun')}
                className="w-9 h-9 rounded-xl bg-[#141535] hover:bg-purple-950/40 border border-purple-500/20 text-cyan-300 flex items-center justify-center active:scale-95 transition-all shrink-0"
                title="Soundboard & Fun"
                aria-label="Buka Fun Menu"
              >
                <Sparkles className="w-4 h-4 text-purple-300" />
              </button>
            </div>
          </div>

          {/* Host Controls Bar (Desktop & Mobile) */}
          {room.isHost && (
            <div className="shrink-0 px-3 py-2 bg-[#090a1a] border-t border-slate-800 flex items-center gap-2 overflow-x-auto custom-scrollbar">
              {room.localStream ? (
                <button
                  onClick={room.stopCapture}
                  className="touch-target px-3 py-1.5 rounded-xl bg-rose-950/50 border border-rose-500/40 text-rose-300 text-xs font-semibold whitespace-nowrap flex items-center gap-1.5"
                >
                  <Square className="w-3.5 h-3.5 fill-current text-rose-400" />
                  <span>Stop Screen</span>
                </button>
              ) : (
                <button
                  onClick={room.startCapture}
                  className="touch-target px-3 py-1.5 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-semibold whitespace-nowrap shadow-sm flex items-center gap-1.5"
                >
                  <Monitor className="w-3.5 h-3.5 text-purple-200" />
                  <span>Capture Layar</span>
                </button>
              )}
              <button
                onClick={room.toggleBioskopMode}
                className={`touch-target px-3 py-1.5 rounded-xl border text-xs font-semibold whitespace-nowrap transition-all flex items-center gap-1.5 ${
                  room.bioskopMode
                    ? 'bg-amber-950/50 border-amber-500 text-amber-300'
                    : 'bg-[#141535] border-slate-700 text-slate-300'
                }`}
              >
                <Film className="w-3.5 h-3.5 text-amber-400" />
                <span>Bioskop</span>
              </button>
              <button
                onClick={room.toggleIntermission}
                className="touch-target px-3 py-1.5 rounded-xl bg-[#141535] border border-slate-700 text-slate-300 text-xs font-semibold whitespace-nowrap flex items-center gap-1.5"
              >
                <Coffee className="w-3.5 h-3.5 text-indigo-300" />
                <span>Jeda</span>
              </button>
              <button
                onClick={room.spinWheel}
                disabled={room.peers.length < 2}
                className="touch-target px-3 py-1.5 rounded-xl bg-[#141535] border border-slate-700 text-slate-300 text-xs font-semibold whitespace-nowrap disabled:opacity-40 flex items-center gap-1.5"
              >
                <Dices className="w-3.5 h-3.5 text-cyan-300" />
                <span>Spin</span>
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
                  className="touch-target absolute right-2 top-1 text-slate-400 hover:text-white p-2 text-sm font-bold flex items-center justify-center"
                  aria-label="Tutup panel"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Sheet Content */}
              {renderSidebarContent()}
            </div>
          </div>
        )}
      </div>

      {/* Theme Selector Modal Popover */}
      {showThemes && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-md animate-fade-in"
          onClick={() => setShowThemes(false)}
        >
          <div
            className="w-full max-w-sm rounded-3xl border p-5 sm:p-6 shadow-2xl relative z-10 animate-scale-up"
            style={{
              backgroundColor: '#0c0d20',
              borderColor: currentTheme.colors.accent + '80',
              boxShadow: `0 0 50px ${currentTheme.colors.accent}40`,
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2.5">
                <span className="text-2xl">🎨</span>
                <div>
                  <h3 className="text-base font-bold text-white">Suasana & Tema Room</h3>
                  <p className="text-xs text-slate-400">Pilih tema suasana nonton bersama</p>
                </div>
              </div>
              <button
                onClick={() => setShowThemes(false)}
                className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-slate-300 flex items-center justify-center transition-all"
                aria-label="Tutup"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              {ROOM_THEMES.map((theme) => (
                <button
                  key={theme.id}
                  onClick={() => {
                    room.setRoomTheme(theme.id);
                    setShowThemes(false);
                  }}
                  className={`p-3 rounded-2xl border text-center transition-all flex flex-col items-center justify-center gap-1.5 active:scale-95 ${
                    room.roomTheme === theme.id
                      ? 'bg-purple-900/60 border-purple-400 shadow-[0_0_20px_rgba(168,85,247,0.35)] ring-1 ring-purple-400'
                      : 'bg-[#151736] border-slate-700/60 hover:border-slate-500 text-slate-300'
                  }`}
                  style={{
                    borderColor: room.roomTheme === theme.id ? theme.colors.accent : undefined,
                  }}
                >
                  <span className="text-3xl mb-0.5">{theme.icon}</span>
                  <span className="text-xs font-bold text-white">{theme.name}</span>
                  <div className="flex gap-1.5 items-center mt-0.5">
                    <span className="w-3 h-3 rounded-full border border-white/20 shadow-sm" style={{ background: theme.colors.bg }} />
                    <span className="w-3 h-3 rounded-full border border-white/20 shadow-sm" style={{ background: theme.colors.accent }} />
                  </div>
                  {room.roomTheme === theme.id && (
                    <span className="text-[10px] font-bold text-purple-300 bg-purple-950 px-2 py-0.2 rounded-full border border-purple-400/40 mt-1">
                      Aktif ✓
                    </span>
                  )}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Mandatory Join Gate Modal (Name & PIN) for Link Joiners */}
      {!hasEnteredName && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-xl animate-fade-in">
          <div
            className="w-full max-w-md rounded-3xl border p-6 sm:p-8 shadow-2xl relative z-10 animate-scale-up"
            style={{
              backgroundColor: '#0c0d20',
              borderColor: currentTheme.colors.accent + '80',
              boxShadow: `0 0 60px ${currentTheme.colors.accent}40`,
            }}
          >
            <div className="text-center mb-6">
              <div className="inline-block mb-3 animate-float">
                <DarfinLogo size="md" showText={false} />
              </div>
              <h2 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
                Gabung Room Nobar
              </h2>
              <p className="text-xs sm:text-sm text-slate-400 mt-1">
                Wajib masukkan nama asli kamu untuk mulai nonton bersama
              </p>
              <div className="inline-block mt-2 px-3 py-1 rounded-full bg-purple-950/60 border border-purple-500/30 text-purple-300 text-xs font-mono font-semibold">
                Room: #{roomId}
              </div>
            </div>

            {nameValidationError && (
              <div className="p-3.5 mb-4 rounded-xl bg-rose-950/80 border border-rose-500/50 text-rose-300 text-xs font-semibold flex items-center gap-2.5 animate-shake">
                <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0" />
                <span>{nameValidationError}</span>
              </div>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                const val = validateDisplayName(guestNameInput);
                if (!val.isValid) {
                  setNameValidationError(val.error || 'Nama tidak valid');
                  return;
                }
                setNameValidationError(null);
                if (typeof window !== 'undefined') {
                  localStorage.setItem('darfinwatch_user_name', val.cleanName);
                }
                setHasEnteredName(true);
                room.joinRoom(roomId, val.cleanName, passwordInput, false, initialTheme);
              }}
              className="space-y-4"
            >
              <div>
                <label htmlFor="join-name-input" className="block text-xs font-semibold text-slate-300 mb-1.5">
                  Nama Kamu <span className="text-rose-400">*</span>
                </label>
                <input
                  id="join-name-input"
                  type="text"
                  value={guestNameInput}
                  onChange={(e) => {
                    setGuestNameInput(e.target.value);
                    if (nameValidationError) setNameValidationError(null);
                  }}
                  placeholder="Misal: Budi / Siti"
                  maxLength={25}
                  required
                  autoFocus
                  className={`w-full bg-[#151736] border rounded-xl px-4 py-3 text-sm text-white placeholder-slate-500 focus:outline-none transition-all font-medium ${
                    nameValidationError
                      ? 'border-rose-500 ring-1 ring-rose-500'
                      : 'border-purple-500/30 focus:border-cyan-400 focus:ring-1 focus:ring-cyan-400'
                  }`}
                />
                <p className="text-[11px] text-slate-400 mt-1.5">
                  💡 Hanya huruf dan spasi (min 2 karakter). Tanpa simbol (*, @, $, #) dan tanpa kata kasar.
                </p>
              </div>

              <div>
                <label htmlFor="join-password-input" className="block text-xs font-semibold text-slate-300 mb-1.5">
                  PIN Room <span className="text-slate-500">(opsional)</span>
                </label>
                <input
                  id="join-password-input"
                  type="password"
                  value={passwordInput}
                  onChange={(e) => setPasswordInput(e.target.value)}
                  placeholder="Isi jika room memakai PIN"
                  maxLength={64}
                  className="w-full bg-[#151736] border border-purple-500/30 rounded-xl px-4 py-3 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-cyan-400 focus:ring-1 focus:ring-cyan-400 transition-all font-medium"
                />
              </div>

              <button
                type="submit"
                disabled={!guestNameInput.trim()}
                className="touch-target w-full mt-2 py-3.5 rounded-xl font-bold text-sm sm:text-base text-white shadow-xl transition-all flex items-center justify-center gap-2 active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed"
                style={{
                  background: `linear-gradient(135deg, ${currentTheme.colors.accent}, #6366f1)`,
                  boxShadow: `0 0 25px ${currentTheme.colors.accent}40`,
                }}
              >
                <LogIn className="w-4 h-4" />
                <span>Masuk ke Room Nobar</span>
              </button>
            </form>
          </div>
        </div>
      )}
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
