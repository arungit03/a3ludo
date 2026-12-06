import { AVATAR_PRESETS } from '@/utils/avatars';

interface AvatarProps {
  name: string;
  preset?: string;
  imageUrl?: string | null;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  isOnline?: boolean;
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

export function Avatar({ name, preset = 'crown', imageUrl, size = 'md', isOnline }: AvatarProps) {
  const matched = AVATAR_PRESETS.find((p) => p.id === preset) ?? AVATAR_PRESETS[0];
  const Icon = matched.Icon;

  return (
    <div className={`relative inline-flex shrink-0 ${sizeMap[size]}`}>
      {imageUrl ? (
        <img
          src={imageUrl}
          alt={`${name} avatar`}
          className="h-full w-full rounded-full object-cover border-2 border-violet-300/75 shadow-md"
        />
      ) : (
        <div
          className={`flex h-full w-full items-center justify-center rounded-full bg-gradient-to-br ${matched.bg} border-2 border-violet-200/80 text-white shadow-[0_4px_14px_rgba(124,58,237,0.45)]`}
          aria-label={`${name} avatar`}
        >
          <Icon className={iconSizeMap[size]} aria-hidden="true" />
        </div>
      )}
      {typeof isOnline === 'boolean' && (
        <span
          title={isOnline ? 'Online' : 'Offline'}
          aria-label={isOnline ? 'Online' : 'Offline'}
          className={`absolute -bottom-0.5 -right-0.5 h-3.5 w-3.5 rounded-full border-2 border-[#1A0840] ${
            isOnline ? 'bg-emerald-400' : 'bg-slate-400'
          }`}
        />
      )}
    </div>
  );
}
