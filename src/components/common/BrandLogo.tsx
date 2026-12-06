import { Link } from 'react-router-dom';

interface BrandLogoProps {
  size?: 'sm' | 'md' | 'lg';
  to?: string;
}

export function BrandLogo({ size = 'md', to = '/' }: BrandLogoProps) {
  const iconSizes = {
    sm: 'h-9 w-9 sm:h-11 sm:w-11',
    md: 'h-12 w-12',
    lg: 'h-16 w-16',
  };

  const titleSizes = {
    sm: 'text-[15px] sm:text-lg',
    md: 'text-xl',
    lg: 'text-2xl sm:text-3xl',
  };

  const content = (
    <span className="inline-flex items-center gap-2 sm:gap-2.5 select-none shrink-0 group">
      <svg
        viewBox="0 0 80 76"
        className={`${iconSizes[size]} shrink-0 drop-shadow-[0_6px_18px_rgba(99,102,241,0.55)] transition-transform duration-200 group-hover:scale-105`}
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="laCrownGrad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#FEF08A" />
            <stop offset="48%" stopColor="#FBBF24" />
            <stop offset="100%" stopColor="#D97706" />
          </linearGradient>
          <linearGradient id="laDieMain" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="68%" stopColor="#EEF2FF" />
            <stop offset="100%" stopColor="#C7D2FE" />
          </linearGradient>
          <radialGradient id="laEmblemAura" cx="50%" cy="55%" r="50%">
            <stop offset="0%" stopColor="#818CF8" stopOpacity="0.45" />
            <stop offset="100%" stopColor="#818CF8" stopOpacity="0" />
          </radialGradient>
        </defs>

        <circle cx="40" cy="42" r="34" fill="url(#laEmblemAura)" />

        {/* Radiant Royal Crown */}
        <path
          d="M23 21L26.5 9.5L39 16L51.5 9.5L55 21H23Z"
          fill="url(#laCrownGrad)"
          stroke="#78350F"
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
        <circle cx="26.5" cy="9" r="2.5" fill="#FEF08A" />
        <circle cx="39" cy="14.5" r="2.7" fill="#FEF08A" />
        <circle cx="51.5" cy="9" r="2.5" fill="#FEF08A" />

        {/* Primary 3D Die */}
        <g transform="translate(8, 22) rotate(-10 24 24)">
          <rect
            x="2"
            y="2"
            width="44"
            height="44"
            rx="12"
            fill="url(#laDieMain)"
            stroke="#A5B4FC"
            strokeWidth="2.4"
          />
          <circle cx="14" cy="14" r="3.8" fill="#1E1B4B" />
          <circle cx="34" cy="14" r="3.8" fill="#1E1B4B" />
          <circle cx="24" cy="24" r="4" fill="#DC2626" />
          <circle cx="14" cy="34" r="3.8" fill="#1E1B4B" />
          <circle cx="34" cy="34" r="3.8" fill="#1E1B4B" />
        </g>

        {/* Secondary Companion Die */}
        <g transform="translate(50, 38) rotate(14 12 12)">
          <rect
            x="0"
            y="0"
            width="23"
            height="23"
            rx="6"
            fill="#FFFFFF"
            stroke="#818CF8"
            strokeWidth="1.9"
          />
          <circle cx="7.5" cy="7.5" r="2.2" fill="#1E1B4B" />
          <circle cx="15.5" cy="15.5" r="2.2" fill="#1E1B4B" />
        </g>
      </svg>

      <span className="flex flex-col leading-none">
        <span className={`font-display font-black tracking-wide flex items-center gap-1 ${titleSizes[size]}`}>
          <span className="bg-gradient-to-b from-[#FEF08A] via-[#FBBF24] to-[#F59E0B] bg-clip-text text-transparent drop-shadow-[0_2px_8px_rgba(245,158,11,0.38)]">
            LUDO
          </span>
          <span className="text-white drop-shadow-[0_2px_6px_rgba(0,0,0,0.6)]">
            ARENA
          </span>
        </span>
        <span
          className={`mt-0.5 whitespace-nowrap text-[9px] sm:text-[10px] font-bold tracking-[0.12em] sm:tracking-[0.16em] text-indigo-200/90 uppercase ${
            size === 'sm' ? 'hidden sm:block' : ''
          }`}
        >
          Play &bull; Connect &bull; Win
        </span>
      </span>
    </span>
  );

  if (!to) return content;

  return (
    <Link
      to={to}
      className="inline-flex items-center rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
    >
      {content}
    </Link>
  );
}
