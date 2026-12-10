import { Link } from 'react-router-dom';

interface BrandLogoProps {
  size?: 'sm' | 'md' | 'lg';
  to?: string;
}

export function BrandLogo({ size = 'md', to = '/' }: BrandLogoProps) {
  const iconSizes = {
    sm: 'h-8 w-8 sm:h-11 sm:w-11 rounded-xl',
    md: 'h-12 w-12 rounded-2xl',
    lg: 'h-16 w-16 rounded-2xl',
  };

  const titleSizes = {
    sm: 'text-sm sm:text-lg',
    md: 'text-xl',
    lg: 'text-2xl sm:text-3xl',
  };

  const imgSrc = size === 'lg' ? '/icons/logo-full.png' : '/icons/logo-crest.png';

  const content = (
    <span className="inline-flex items-center gap-2 sm:gap-2.5 select-none shrink-0 group">
      <img
        src={imgSrc}
        alt=""
        aria-hidden="true"
        className={`${iconSizes[size]} shrink-0 object-cover border border-amber-300/45 shadow-[0_6px_18px_rgba(251,191,36,0.28)] transition-transform duration-200 group-hover:scale-105`}
      />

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
          className={`mt-0.5 whitespace-nowrap text-[9px] sm:text-[10px] font-bold tracking-[0.12em] sm:tracking-[0.16em] text-violet-200/90 uppercase ${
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
      className="inline-flex items-center min-h-[44px] py-1 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
    >
      {content}
    </Link>
  );
}
