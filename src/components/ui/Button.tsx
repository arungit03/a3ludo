import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { Loader2 } from 'lucide-react';
import { triggerHaptic } from '@/services/nativeBridge';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'gold';
export type ButtonSize = 'sm' | 'md' | 'lg';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  isLoading?: boolean;
  leftIcon?: ReactNode;
  rightIcon?: ReactNode;
  fullWidth?: boolean;
  glow?: boolean;
}

const variantClasses: Record<ButtonVariant, string> = {
  primary:
    'gradient-arena-btn text-white font-bold border border-violet-200/45 shadow-[inset_0_1px_0_rgba(255,255,255,0.38),inset_0_-2px_0_rgba(46,10,92,0.42),0_12px_28px_-10px_rgba(147,51,234,0.88)]',
  secondary:
    'glass-card text-white border border-violet-300/32 hover:border-amber-300/50 hover:bg-[#2a0e5e]/90 shadow-[inset_0_1px_0_rgba(254,240,138,0.18),inset_0_-1px_0_rgba(8,2,22,0.6),0_8px_22px_-12px_rgba(6,1,18,0.88)]',
  ghost:
    'bg-transparent hover:bg-violet-400/15 text-violet-100 hover:text-white border border-transparent hover:border-violet-300/28',
  danger:
    'bg-gradient-to-b from-rose-500 via-rose-600 to-red-700 hover:brightness-110 text-white font-bold border border-rose-200/50 shadow-[inset_0_1px_0_rgba(255,255,255,0.32),inset_0_-2px_0_rgba(127,29,29,0.45),0_10px_24px_-10px_rgba(244,63,94,0.55)]',
  gold:
    'gradient-gold-btn text-[#1F1206] font-extrabold border border-amber-100/80 shadow-[inset_0_1px_0_rgba(255,255,255,0.68),inset_0_-2px_0_rgba(120,53,15,0.35),0_12px_28px_-10px_rgba(251,191,36,0.68)]',
};

const sizeClasses: Record<ButtonSize, string> = {
  sm: 'min-h-[44px] sm:min-h-[46px] px-3.5 py-2 text-xs rounded-xl gap-1.5',
  md: 'min-h-[48px] sm:min-h-[50px] px-5 py-2.5 text-sm rounded-xl gap-2',
  lg: 'min-h-[54px] sm:min-h-[56px] px-7 py-3 text-base rounded-2xl gap-2.5',
};

export function Button({
  variant = 'primary',
  size = 'md',
  isLoading = false,
  leftIcon,
  rightIcon,
  fullWidth = false,
  glow = false,
  disabled,
  children,
  className = '',
  type = 'button',
  onClick,
  ...props
}: ButtonProps) {
  const handleClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (disabled || isLoading) return;
    void triggerHaptic('light');
    onClick?.(e);
  };

  return (
    <button
      type={type}
      disabled={disabled || isLoading}
      aria-busy={isLoading || undefined}
      onClick={handleClick}
      className={`inline-flex items-center justify-center text-center font-semibold tracking-[0.01em] transition-all duration-150 cursor-pointer select-none active:not-disabled:scale-[0.98] active:not-disabled:translate-y-[1px] disabled:opacity-50 disabled:cursor-not-allowed disabled:transform-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 focus-visible:ring-offset-2 focus-visible:ring-offset-[#0E0322] ${variantClasses[variant]} ${sizeClasses[size]} ${glow ? 'animate-glow' : ''} ${fullWidth ? 'w-full' : ''} ${className}`}
      {...props}
    >
      {isLoading ? (
        <Loader2 className="h-4 w-4 animate-spin shrink-0" aria-hidden="true" />
      ) : (
        leftIcon && <span className="shrink-0 inline-flex">{leftIcon}</span>
      )}
      <span>{children}</span>
      {!isLoading && rightIcon && <span className="shrink-0 inline-flex">{rightIcon}</span>}
    </button>
  );
}
