import { useId, type InputHTMLAttributes, type ReactNode } from 'react';

type InputVariant = 'default' | 'success' | 'error' | 'warning';

interface InputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'prefix'> {
  label?: string;
  error?: string;
  helper?: string;
  variant?: InputVariant;
  prefix?: ReactNode;
  suffix?: ReactNode;
  fullWidth?: boolean;
}

const variantClasses: Record<InputVariant, string> = {
  default: 'border-violet-400/40 focus:border-violet-300 focus:ring-2 focus:ring-violet-500/30',
  success: 'border-emerald-400/50 focus:border-emerald-400 focus:ring-2 focus:ring-emerald-500/30',
  error: 'border-rose-400/50 focus:border-rose-400 focus:ring-2 focus:ring-rose-500/30',
  warning: 'border-amber-400/50 focus:border-amber-400 focus:ring-2 focus:ring-amber-500/30',
};

export function Input({
  label,
  error,
  helper,
  variant = 'default',
  prefix,
  suffix,
  fullWidth = false,
  className = '',
  id,
  ...props
}: InputProps) {
  const generatedId = useId();
  const inputId = id || generatedId;

  return (
    <div className={`w-full ${fullWidth ? 'w-full' : ''}`}>
      {label && (
        <label
          htmlFor={inputId}
          className="block text-xs font-bold text-violet-100 mb-1.5 tracking-wide"
        >
          {label}
        </label>
      )}
      <div className="relative">
        {prefix && (
          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-violet-300 shrink-0">
            {prefix}
          </span>
        )}
        <input
          id={inputId}
          className={`w-full min-h-[44px] rounded-xl bg-[#160738]/90 border px-3.5 text-sm text-white placeholder:text-violet-300/60 transition-all duration-150 ${variantClasses[variant]} ${prefix ? 'pl-10' : ''} ${suffix ? 'pr-10' : ''} ${className}`}
          {...props}
        />
        {suffix && (
          <span className="absolute right-3 top-1/2 -translate-y-1/2 text-violet-300 shrink-0">
            {suffix}
          </span>
        )}
      </div>
      {error && (
        <p className="mt-1 text-xs font-medium text-rose-300">{error}</p>
      )}
      {helper && !error && (
        <p className="mt-1 text-xs text-violet-300/70">{helper}</p>
      )}
    </div>
  );
}