import type { CSSProperties } from 'react';

interface SkeletonProps {
  className?: string;
  variant?: 'text' | 'circle' | 'card' | 'button';
  height?: number | string;
  width?: number | string;
}

const baseClasses =
  'animate-shimmer rounded-xl border border-violet-400/20 bg-[#1a084b]/60';

const variantClasses: Record<string, string> = {
  text: 'h-4 w-full',
  circle: 'h-12 w-12 rounded-full',
  card: 'h-48 w-full',
  button: 'h-12 w-32',
};

export function Skeleton({
  className = '',
  variant = 'text',
  height,
  width,
}: SkeletonProps) {
  const style: CSSProperties = {};
  if (height) style.height = typeof height === 'number' ? `${height}px` : height;
  if (width) style.width = typeof width === 'number' ? `${width}px` : width;
  return (
    <div
      className={`${baseClasses} ${variantClasses[variant]} ${className}`}
      aria-hidden="true"
      style={style}
    />
  );
}

export function SkeletonCircle({ className = '' }: { className?: string }) {
  return (
    <div className={`${baseClasses} h-12 w-12 rounded-full ${className}`} aria-hidden="true" />
  );
}

export function SkeletonLine({ count = 3, className = '' }: { count?: number; className?: string }) {
  return (
    <div className="space-y-3">
      {Array.from({ length: count }).map((_, i) => (
        <div
          key={i}
          className={`${baseClasses} h-4 ${i === count - 1 ? 'w-2/3' : 'w-full'} ${className}`}
          aria-hidden="true"
        />
      ))}
    </div>
  );
}

export function DashboardSkeleton() {
  return (
    <div className="space-y-6">
      <div className="grid gap-4 md:grid-cols-3">
        <div className={`${baseClasses} h-32 md:col-span-2`} aria-hidden="true" />
        <div className={`${baseClasses} h-32`} aria-hidden="true" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className={`${baseClasses} h-28`} aria-hidden="true" />
        <div className={`${baseClasses} h-28`} aria-hidden="true" />
        <div className={`${baseClasses} h-28`} aria-hidden="true" />
        <div className={`${baseClasses} h-28`} aria-hidden="true" />
      </div>
    </div>
  );
}

export function SkeletonAvatar({ className = '' }: { className?: string }) {
  return (
    <div className={`${baseClasses} h-16 w-16 rounded-full ${className}`} aria-hidden="true" />
  );
}

export function SkeletonText({ lines = 3, className = '' }: { lines?: number; className?: string }) {
  return (
    <div className="space-y-3">
      {Array.from({ length: lines }).map((_, i) => (
        <div
          key={i}
          className={`${baseClasses} h-4 ${i === lines - 1 ? 'w-2/3' : 'w-full'} ${className}`}
          aria-hidden="true"
        />
      ))}
    </div>
  );
}