import React from 'react';

interface LogoProps {
  size?: 'sm' | 'md' | 'lg' | 'xl' | number;
  showText?: boolean;
  className?: string;
}

export function DarfinLogo({
  size = 'md',
  showText = true,
  className = '',
}: LogoProps) {
  let iconPx = 40;
  let textClass = 'text-xl';
  let badgeClass = 'text-[10px]';

  if (typeof size === 'number') {
    iconPx = size;
  } else {
    switch (size) {
      case 'sm':
        iconPx = 32;
        textClass = 'text-base';
        badgeClass = 'text-[9px]';
        break;
      case 'md':
        iconPx = 42;
        textClass = 'text-xl';
        badgeClass = 'text-[10px]';
        break;
      case 'lg':
        iconPx = 56;
        textClass = 'text-2xl';
        badgeClass = 'text-xs';
        break;
      case 'xl':
        iconPx = 76;
        textClass = 'text-3xl sm:text-4xl';
        badgeClass = 'text-xs sm:text-sm';
        break;
    }
  }

  return (
    <div className={`inline-flex items-center gap-3 select-none ${className}`}>
      {/* Icon Mark: Geometric 'D' + Cinema Play Arrow */}
      <div
        className="relative shrink-0 flex items-center justify-center group"
        style={{ width: iconPx, height: iconPx }}
      >
        {/* Luminous Neon Aura */}
        <div
          className="absolute -inset-1 rounded-2xl bg-gradient-to-br from-purple-600 via-indigo-500 to-cyan-400 opacity-60 blur-md group-hover:opacity-100 transition-opacity duration-300"
          aria-hidden="true"
        />

        {/* SVG Container */}
        <svg
          viewBox="0 0 100 100"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className="w-full h-full relative z-10 transition-transform duration-200 group-hover:scale-105"
        >
          <defs>
            <linearGradient id="dw-main-grad" x1="10" y1="10" x2="90" y2="90" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#c084fc" />
              <stop offset="50%" stopColor="#8b5cf6" />
              <stop offset="100%" stopColor="#06b6d4" />
            </linearGradient>

            <linearGradient id="dw-play-grad" x1="36" y1="30" x2="76" y2="55" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#a855f7" />
              <stop offset="50%" stopColor="#22d3ee" />
              <stop offset="100%" stopColor="#38bdf8" />
            </linearGradient>

            <filter id="dw-glow" x="-20%" y="-20%" width="140%" height="140%">
              <feDropShadow dx="0" dy="0" stdDeviation="4" floodColor="#8b5cf6" floodOpacity="0.6" />
            </filter>
          </defs>

          {/* Dark Glass Icon Backdrop */}
          <rect
            x="5"
            y="5"
            width="90"
            height="90"
            rx="22"
            fill="#090a1c"
            stroke="url(#dw-main-grad)"
            strokeWidth="3"
            strokeOpacity="0.75"
          />

          {/* Subtle Cinema Film Perforations on Top and Bottom */}
          <rect x="22" y="11" width="8" height="4" rx="1.5" fill="#383e5f" opacity="0.6" />
          <rect x="38" y="11" width="8" height="4" rx="1.5" fill="#383e5f" opacity="0.6" />
          <rect x="54" y="11" width="8" height="4" rx="1.5" fill="#383e5f" opacity="0.6" />
          <rect x="70" y="11" width="8" height="4" rx="1.5" fill="#383e5f" opacity="0.6" />

          <rect x="22" y="85" width="8" height="4" rx="1.5" fill="#383e5f" opacity="0.6" />
          <rect x="38" y="85" width="8" height="4" rx="1.5" fill="#383e5f" opacity="0.6" />
          <rect x="54" y="85" width="8" height="4" rx="1.5" fill="#383e5f" opacity="0.6" />
          <rect x="70" y="85" width="8" height="4" rx="1.5" fill="#383e5f" opacity="0.6" />

          {/* Geometric Letter 'D' Backbone and Arc */}
          <path
            d="M28 24 C28 21.5 30 19.5 32.5 19.5 H50 C67 19.5 78 33 78 50 C78 67 67 80.5 50 80.5 H32.5 C30 80.5 28 78.5 28 76 V24 Z"
            fill="none"
            stroke="url(#dw-main-grad)"
            strokeWidth="7"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* Center Play Button Arrow (▶) Embedded in D */}
          <path
            d="M42 34 L70 50 L42 66 Z"
            fill="url(#dw-play-grad)"
            stroke="#ffffff"
            strokeWidth="2.5"
            strokeLinejoin="round"
            filter="url(#dw-glow)"
          />

          {/* Central Horizontal Projection Beam */}
          <path
            d="M28 50 H38"
            stroke="url(#dw-play-grad)"
            strokeWidth="5"
            strokeLinecap="round"
          />
        </svg>
      </div>

      {/* Typography */}
      {showText && (
        <div className="flex flex-col leading-none justify-center">
          <div className={`font-black tracking-tight ${textClass} flex items-center`}>
            <span className="text-white">Darfin</span>
            <span className="bg-gradient-to-r from-purple-400 via-cyan-400 to-teal-300 bg-clip-text text-transparent">
              Watch
            </span>
          </div>
          <span className={`tracking-widest text-slate-400 font-semibold uppercase mt-0.5 ${badgeClass}`}>
            P2P Cinema
          </span>
        </div>
      )}
    </div>
  );
}

export default DarfinLogo;
