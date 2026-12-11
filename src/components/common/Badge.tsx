import type { ReactNode } from 'react';

type BadgeTone = 'indigo' | 'emerald' | 'amber' | 'red' | 'blue' | 'slate';

const toneClasses: Record<BadgeTone, string> = {
  indigo:
    'bg-violet-600/32 text-violet-50 border-violet-300/50 shadow-[inset_0_1px_0_rgba(255,255,255,0.18)]',
  emerald:
    'bg-emerald-500/22 text-emerald-100 border-emerald-400/50 shadow-[inset_0_1px_0_rgba(255,255,255,0.14)]',
  amber:
    'bg-amber-400/20 text-amber-100 border-amber-300/55 shadow-[inset_0_1px_0_rgba(254,240,138,0.2)]',
  red: 'bg-rose-500/25 text-rose-100 border-rose-400/50 shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]',
  blue: 'bg-sky-500/22 text-sky-100 border-sky-400/50 shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]',
  slate:
    'bg-[#1B0740]/95 text-violet-100 border-violet-300/38 shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]',
};

interface BadgeProps {
  tone?: BadgeTone;
  children: ReactNode;
  className?: string;
}

export function Badge({ tone = 'indigo', children, className = '' }: BadgeProps) {
  return (
    <span
      className={`inline-flex max-w-full items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-bold tracking-wide leading-tight ${toneClasses[tone]} ${className}`}
    >
      {children}
    </span>
  );
}
