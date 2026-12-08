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
  primary: 'gradient-arena-btn text-white border border-violet-300/35',
  secondary:
    'glass-card text-white border border-violet-300/20 hover:border-violet-200/45 shadow-sm hover:shadow-md',
  ghost:
    'bg-transparent hover:bg-white/5 text-violet-100 hover:text-white border border-transparent hover:border-white/10',
  danger:
    'bg-gradient-to-b from-rose-500 to-red-600 hover:brightness-110 text-white border border-rose-300/50 shadow-[0_0_20px_rgba(244,63,94,0.35)]',
  gold:
    'gradient-gold-btn text-[#1F1206] font-extrabold border border-amber-200/70 shadow-[0_0_24px_rgba(251,191,36,0.45)]',
};

const sizeClasses: Record<ButtonSize, string> = {
  sm: 'min-h-[46px] px-3.5 py-2 text-xs rounded-xl gap-1.5',
  md: 'min-h-[50px] px-5 py-2.5 text-sm rounded-xl gap-2',
  lg: 'min-h-[56px] px-7 py-3 text-base rounded-2xl gap-2.5',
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
      onClick={handleClick}
      className={`inline-flex items-center justify-center font-semibold transition-all duration-150 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed disabled:transform-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-300 focus-visible:ring-offset-2 focus-visible:ring-offset-[#12052C] ${variantClasses[variant]} ${sizeClasses[size]} ${glow ? 'animate-glow' : ''} ${fullWidth ? 'w-full' : ''} ${className}`}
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
