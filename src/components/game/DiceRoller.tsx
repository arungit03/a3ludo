import { motion } from 'framer-motion';
import type { PlayerColor } from '@/game-engine';

const PIP_LAYOUTS: Record<number, Array<[number, number]>> = {
  1: [[50, 50]],
  2: [
    [28, 28],
    [72, 72],
  ],
  3: [
    [28, 28],
    [50, 50],
    [72, 72],
  ],
  4: [
    [28, 28],
    [72, 28],
    [28, 72],
    [72, 72],
  ],
  5: [
    [28, 28],
    [72, 28],
    [50, 50],
    [28, 72],
    [72, 72],
  ],
  6: [
    [28, 24],
    [72, 24],
    [28, 50],
    [72, 50],
    [28, 76],
    [72, 76],
  ],
};

const COLOR_AURA: Record<PlayerColor, string> = {
  red: 'from-rose-500/35 via-purple-600/25 to-violet-900/35 border-rose-400/60 shadow-[0_0_38px_rgba(244,63,94,0.38)]',
  green: 'from-emerald-500/35 via-purple-600/25 to-violet-900/35 border-emerald-400/60 shadow-[0_0_38px_rgba(34,197,94,0.34)]',
  yellow: 'from-amber-400/35 via-purple-600/25 to-violet-900/35 border-amber-400/65 shadow-[0_0_38px_rgba(245,158,11,0.38)]',
  blue: 'from-sky-500/35 via-purple-600/25 to-violet-900/35 border-sky-400/60 shadow-[0_0_38px_rgba(59,130,246,0.38)]',
};

interface DiceRollerProps {
  value: number | null;
  activeColor: PlayerColor;
  canRoll: boolean;
  isRolling: boolean;
  animationsEnabled: boolean;
  label: string;
  onRoll: () => void;
}

export function DiceRoller({
  value,
  activeColor,
  canRoll,
  isRolling,
  animationsEnabled,
  label,
  onRoll,
}: DiceRollerProps) {
  const shownFace = value ?? 5;
  const pips = PIP_LAYOUTS[shownFace] ?? PIP_LAYOUTS[5]!;

  return (
    <div className="flex flex-row lg:flex-col items-center justify-between lg:justify-center gap-3.5 w-full">
      <div
        className={`relative flex items-center justify-center rounded-full p-2.5 sm:p-3.5 lg:p-5 bg-gradient-to-br border-2 transition-all shrink-0 ${COLOR_AURA[activeColor]} ${
          canRoll ? 'ring-4 ring-violet-400/40' : 'opacity-85'
        }`}
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-1 rounded-full bg-violet-400/25 blur-xl"
        />
        <motion.button
          type="button"
          disabled={!canRoll || isRolling}
          onClick={onRoll}
          animate={
            isRolling && animationsEnabled
              ? { rotate: [0, 110, 230, 360], scale: [1, 1.18, 0.9, 1.1, 1] }
              : { rotate: canRoll ? -4 : 0, scale: 1 }
          }
          transition={{ duration: 0.4 }}
          aria-label={canRoll ? 'Roll dice' : label}
          className={`relative h-14 w-14 sm:h-16 sm:w-16 lg:h-20 lg:w-20 rounded-xl lg:rounded-2xl p-1 lg:p-1.5 shadow-[0_14px_30px_rgba(10,2,32,0.68)] transition-transform cursor-pointer disabled:opacity-65 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 ${
            canRoll ? 'hover:scale-105 active:scale-95' : ''
          }`}
        >
          <svg viewBox="0 0 100 100" className="w-full h-full" aria-hidden="true">
            <defs>
              <linearGradient id="dieFaceGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#FFFFFF" />
                <stop offset="100%" stopColor="#DDD6FE" />
              </linearGradient>
            </defs>
            <rect
              x="4"
              y="4"
              width="92"
              height="92"
              rx="22"
              fill="url(#dieFaceGrad)"
              stroke="#C4B5FD"
              strokeWidth="4"
            />
            <rect
              x="11"
              y="11"
              width="78"
              height="78"
              rx="16"
              fill="#FFFFFF"
              stroke="#EDE9FE"
              strokeWidth="2"
            />
            {pips.map(([cx, cy], idx) => (
              <circle
                key={idx}
                cx={cx}
                cy={cy}
                r={shownFace === 1 ? 13 : 9.2}
                fill={shownFace === 6 || shownFace === 1 ? '#DC2626' : '#1E0B4B'}
              />
            ))}
          </svg>
        </motion.button>
      </div>

      <div className="text-left lg:text-center space-y-1 flex-1 lg:flex-none min-w-0">
        <div className="flex items-center lg:justify-center gap-2 flex-wrap">
          <p className="font-display text-sm font-black tracking-wider text-white uppercase truncate">
            {canRoll ? 'ROLL DICE' : value !== null && !canRoll ? `Rolled ${value}` : label}
          </p>
          {value === 6 && !canRoll && (
            <span className="rounded-full bg-amber-400/20 border border-amber-300/50 px-2 py-0.5 text-[10px] font-extrabold text-amber-200 uppercase">
              Bonus Turn
            </span>
          )}
        </div>
        <p className="text-[11px] font-medium text-violet-200 leading-snug">
          {canRoll ? 'Tap die or press [Space] to roll' : label}
        </p>
      </div>
    </div>
  );
}
