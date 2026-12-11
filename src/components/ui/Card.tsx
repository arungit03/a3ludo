import type { HTMLAttributes, ReactNode } from 'react';

type GlowColor =
  | 'none'
  | 'indigo'
  | 'amber'
  | 'emerald'
  | 'purple'
  | 'red'
  | 'blue'
  | 'gold'
  | 'rose'
  | 'sky';

interface CardProps extends HTMLAttributes<HTMLDivElement> {
  variant?: 'glass' | 'elevated' | 'interactive' | 'bezel' | 'surface' | 'premium';
  padding?: 'none' | 'sm' | 'md' | 'lg' | 'xl';
  glow?: GlowColor;
  hoverLift?: boolean;
  children: ReactNode;
}

const paddingMap: Record<string, string> = {
  none: '',
  sm: 'p-3',
  md: 'p-4 sm:p-5',
  lg: 'p-5 sm:p-6',
  xl: 'p-6 sm:p-8',
};

const variantMap: Record<string, string> = {
  glass: 'glass-card',
  elevated: 'arena-surface-raised',
  interactive: 'glass-card glass-card-hover',
  bezel: 'arena-bezel',
  surface: 'glass-surface',
  premium:
    'glass-card border-amber-300/25 hover:border-amber-300/55 hover:shadow-glow-primary transition-all duration-300',
};

const glowMap: Record<GlowColor, string> = {
  none: '',
  indigo: 'border-violet-300/35 shadow-[0_14px_34px_-20px_rgba(147,51,234,0.55)]',
  amber: 'border-amber-300/45 shadow-[0_14px_34px_-20px_rgba(251,191,36,0.38)]',
  emerald: 'border-emerald-400/38 shadow-[0_14px_34px_-20px_rgba(34,197,94,0.34)]',
  purple: 'border-purple-400/38 shadow-[0_14px_34px_-20px_rgba(192,38,211,0.45)]',
  red: 'border-rose-400/38 shadow-[0_14px_34px_-20px_rgba(244,63,94,0.36)]',
  blue: 'border-sky-400/38 shadow-[0_14px_34px_-20px_rgba(56,189,248,0.34)]',
  gold: 'border-amber-300/45 shadow-[0_14px_34px_-20px_rgba(251,191,36,0.42)]',
  rose: 'border-rose-400/38 shadow-[0_14px_34px_-20px_rgba(244,63,94,0.36)]',
  sky: 'border-sky-400/38 shadow-[0_14px_34px_-20px_rgba(56,189,248,0.34)]',
};

export function Card({
  variant = 'glass',
  padding = 'md',
  glow = 'none',
  hoverLift = false,
  className = '',
  children,
  ...props
}: CardProps) {
  return (
    <div
      className={`min-w-0 rounded-2xl ${variantMap[variant]} ${hoverLift ? 'glass-card-hover' : ''} ${glowMap[glow]} ${paddingMap[padding]} ${className}`}
      {...props}
    >
      {children}
    </div>
  );
}
