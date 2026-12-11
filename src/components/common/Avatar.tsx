import { AVATAR_PRESETS } from '@/utils/avatars';

interface AvatarProps {
  name: string;
  preset?: string;
  imageUrl?: string | null;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  isOnline?: boolean;
  className?: string;
}

const sizeMap = {
  sm: 'h-9 w-9',
  md: 'h-11 w-11',
  lg: 'h-16 w-16',
  xl: 'h-24 w-24',
};

const iconSizeMap = {
  sm: 'h-4 w-4',
  md: 'h-5 w-5',
  lg: 'h-7 w-7',
  xl: 'h-10 w-10',
};

const statusSizeMap = {
  sm: 'h-3 w-3 -bottom-0.5 -right-0.5',
  md: 'h-3.5 w-3.5 -bottom-0.5 -right-0.5',
  lg: 'h-4 w-4 bottom-0 right-0',
  xl: 'h-5 w-5 bottom-0.5 right-0.5',
};

export function Avatar({ name, preset = 'crown', imageUrl, size = 'md', isOnline, className = '' }: AvatarProps) {
  const matched = AVATAR_PRESETS.find((p) => p.id === preset) ?? AVATAR_PRESETS[0];
  const Icon = matched.Icon;

  return (
    <div className={`relative inline-flex shrink-0 ${sizeMap[size]} ${className}`}>
      {imageUrl ? (
        <img
          src={imageUrl}
          alt={`${name} avatar`}
          className="h-full w-full rounded-full object-cover border-2 border-amber-200/65 ring-1 ring-violet-300/40 shadow-[0_6px_16px_rgba(10,2,27,0.75)]"
        />
      ) : (
        <div
          className={`flex h-full w-full items-center justify-center rounded-full bg-gradient-to-br ${matched.bg} border-2 border-violet-200/80 text-white shadow-[inset_0_1px_1px_rgba(255,255,255,0.45),0_6px_16px_rgba(124,58,237,0.48)]`}
          role="img"
          aria-label={`${name} avatar`}
        >
          <Icon className={iconSizeMap[size]} aria-hidden="true" />
        </div>
      )}
      {typeof isOnline === 'boolean' && (
        <span
          title={isOnline ? 'Online' : 'Offline'}
          aria-label={isOnline ? 'Online' : 'Offline'}
          className={`absolute rounded-full border-2 border-[#0E0322] ${statusSizeMap[size]} ${
            isOnline
              ? 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.85)]'
              : 'bg-slate-400'
          }`}
        />
      )}
    </div>
  );
}
