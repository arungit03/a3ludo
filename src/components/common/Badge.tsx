import type { ReactNode } from 'react';

type BadgeTone = 'indigo' | 'emerald' | 'amber' | 'red' | 'blue' | 'slate';

const toneClasses: Record<BadgeTone, string> = {
  indigo: 'bg-indigo-500/25 text-indigo-100 border-indigo-300/45 shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]',
  emerald: 'bg-emerald-500/20 text-emerald-200 border-emerald-400/45 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]',
  amber: 'bg-amber-400/20 text-amber-200 border-amber-400/50 shadow-[inset_0_1px_0_rgba(255,255,255,0.1)]',
  red: 'bg-rose-500/25 text-rose-200 border-rose-400/50',
  blue: 'bg-sky-500/20 text-sky-200 border-sky-400/45',
  slate: 'bg-[#1D114A]/85 text-indigo-200 border-indigo-300/30',
};

interface BadgeProps {
  tone?: BadgeTone;
  children: ReactNode;
  className?: string;
}

export function Badge({ tone = 'indigo', children, className = '' }: BadgeProps) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-bold tracking-wide ${toneClasses[tone]} ${className}`}
    >
      {children}
    </span>
  );
}
