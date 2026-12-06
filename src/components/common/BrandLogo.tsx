import { Link } from 'react-router-dom';

interface BrandLogoProps {
  size?: 'sm' | 'md' | 'lg';
  to?: string;
}

export function BrandLogo({ size = 'md', to = '/' }: BrandLogoProps) {
  const iconSizes = {
    sm: 'h-8 w-8 sm:h-9 sm:w-9',
    md: 'h-11 w-11',
    lg: 'h-14 w-14',
  };

  const titleSizes = {
    sm: 'text-[15px] sm:text-lg',
    md: 'text-xl',
    lg: 'text-2xl',
  };

  const content = (
    <span className="inline-flex items-center gap-2 sm:gap-2.5 select-none shrink-0">
      <svg
        viewBox="0 0 72 72"
        className={`${iconSizes[size]} shrink-0 drop-shadow-[0_6px_16px_rgba(168,85,247,0.5)]`}
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="laCrownGrad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#FEF08A" />
            <stop offset="50%" stopColor="#FBBF24" />
            <stop offset="100%" stopColor="#D97706" />
          </linearGradient>
          <linearGradient id="laDieMain" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="100%" stopColor="#E9D5FF" />
          </linearGradient>
        </defs>
        {/* Golden Crown above Die */}
        <path
          d="M21 20L24.5 9L36 15.5L47.5 9L51 20H21Z"
          fill="url(#laCrownGrad)"
          stroke="#78350F"
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
        <circle cx="24.5" cy="8.5" r="2.2" fill="#FEF08A" />
        <circle cx="36" cy="14" r="2.4" fill="#FEF08A" />
        <circle cx="47.5" cy="8.5" r="2.2" fill="#FEF08A" />

        {/* Primary 3D Die */}
        <g transform="translate(8, 22) rotate(-8 24 24)">
          <rect
            x="2"
            y="2"
            width="42"
            height="42"
            rx="11"
            fill="url(#laDieMain)"
            stroke="#C084FC"
            strokeWidth="2.4"
          />
          <circle cx="13" cy="13" r="3.6" fill="#2E1065" />
          <circle cx="33" cy="13" r="3.6" fill="#2E1065" />
          <circle cx="23" cy="23" r="3.8" fill="#DC2626" />
          <circle cx="13" cy="33" r="3.6" fill="#2E1065" />
          <circle cx="33" cy="33" r="3.6" fill="#2E1065" />
        </g>

        {/* Mini accent die */}
        <g transform="translate(46, 36) rotate(12 10 10)">
          <rect x="0" y="0" width="20" height="20" rx="5" fill="#FFFFFF" stroke="#A855F7" strokeWidth="1.8" />
          <circle cx="6.5" cy="6.5" r="2" fill="#2E1065" />
          <circle cx="13.5" cy="13.5" r="2" fill="#2E1065" />
        </g>
      </svg>

      <span className="flex flex-col leading-none">
        <span className={`font-display font-black tracking-wide flex items-center gap-1 ${titleSizes[size]}`}>
          <span className="text-white drop-shadow-[0_2px_6px_rgba(0,0,0,0.6)]">LUDO</span>
          <span className="bg-gradient-to-b from-yellow-200 via-amber-400 to-amber-500 bg-clip-text text-transparent">
            ARENA
          </span>
        </span>
        <span
          className={`mt-0.5 whitespace-nowrap text-[9px] sm:text-[10px] font-bold tracking-[0.11em] sm:tracking-[0.16em] text-violet-200/90 uppercase ${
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
