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
  premium: 'glass-card hover:border-violet-400/40 hover:shadow-glow-primary transition-all duration-300',
};

const glowMap: Record<GlowColor, string> = {
  none: '',
  indigo: 'border-violet-400/30',
  amber: 'border-amber-300/35',
  emerald: 'border-emerald-400/30',
  purple: 'border-purple-400/30',
  red: 'border-rose-400/30',
  blue: 'border-sky-400/30',
  gold: 'border-amber-300/35',
  rose: 'border-rose-400/35',
  sky: 'border-sky-400/35',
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
      className={`rounded-2xl sm:rounded-2xl ${variantMap[variant]} ${hoverLift ? 'glass-card-hover' : ''} ${glowMap[glow]} ${paddingMap[padding]} ${className}`}
      {...props}
    >
      {children}
    </div>
  );
}
