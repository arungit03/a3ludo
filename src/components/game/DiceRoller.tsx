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
  red: 'from-rose-500/40 via-indigo-600/30 to-sky-500/30 border-rose-300/60 shadow-[0_0_44px_rgba(244,63,94,0.44)]',
  green: 'from-emerald-500/40 via-indigo-600/30 to-sky-500/30 border-emerald-300/60 shadow-[0_0_44px_rgba(34,197,94,0.4)]',
  yellow: 'from-amber-400/40 via-indigo-600/30 to-sky-500/30 border-amber-300/65 shadow-[0_0_44px_rgba(245,158,11,0.44)]',
  blue: 'from-sky-400/45 via-indigo-600/30 to-violet-600/35 border-sky-300/65 shadow-[0_0_44px_rgba(56,189,248,0.46)]',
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
    <div className="flex flex-row lg:flex-col items-center justify-between lg:justify-center gap-3 w-full">
      <div
        className={`relative flex items-center justify-center rounded-full p-3 sm:p-3.5 lg:p-4.5 bg-gradient-to-br border-2 transition-all shrink-0 ${COLOR_AURA[activeColor]} ${
          canRoll ? 'ring-4 ring-sky-400/35' : 'opacity-90'
        }`}
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -inset-2 rounded-full bg-gradient-to-tr from-sky-400/30 via-violet-500/35 to-fuchsia-500/25 blur-xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-1.5 rounded-full border border-sky-300/45"
        />
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute inset-0 rounded-full border-2 border-dashed border-cyan-300/40 ${
            canRoll && animationsEnabled ? 'animate-spin' : ''
          }`}
          style={{ animationDuration: '9s' }}
        />

        <motion.button
          type="button"
          disabled={!canRoll || isRolling}
          onClick={onRoll}
          animate={
            isRolling && animationsEnabled
              ? { rotate: [0, 120, 240, 360], scale: [1, 1.18, 0.9, 1.12, 1] }
              : { rotate: canRoll ? -6 : 0, scale: 1 }
          }
          transition={{ duration: 0.42 }}
          aria-label={canRoll ? 'Roll dice' : label}
          className={`relative h-14 w-14 sm:h-16 sm:w-16 lg:h-[76px] lg:w-[76px] rounded-2xl p-1 lg:p-1.5 shadow-[0_18px_36px_rgba(7,2,28,0.8)] transition-transform cursor-pointer disabled:opacity-65 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 ${
            canRoll ? 'hover:scale-105 active:scale-95' : ''
          }`}
        >
          <svg viewBox="0 0 100 100" className="w-full h-full drop-shadow-[0_6px_12px_rgba(124,58,237,0.45)]" aria-hidden="true">
            <defs>
              <linearGradient id="dieFaceGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#FFFFFF" />
                <stop offset="72%" stopColor="#EEF2FF" />
                <stop offset="100%" stopColor="#C7D2FE" />
              </linearGradient>
            </defs>
            <rect
              x="4"
              y="4"
              width="92"
              height="92"
              rx="23"
              fill="url(#dieFaceGrad)"
              stroke="#A5B4FC"
              strokeWidth="4"
            />
            <rect
              x="11"
              y="11"
              width="78"
              height="78"
              rx="17"
              fill="#FFFFFF"
              stroke="#E0E7FF"
              strokeWidth="2"
            />
            {pips.map(([cx, cy], idx) => (
              <circle
                key={idx}
                cx={cx}
                cy={cy}
                r={shownFace === 1 ? 13 : 9.4}
                fill={shownFace === 6 || shownFace === 1 ? '#DC2626' : '#1E1B4B'}
              />
            ))}
          </svg>
        </motion.button>
      </div>

      <div className="text-left lg:text-center space-y-1 flex-1 lg:flex-none min-w-0">
        <div className="flex items-center lg:justify-center gap-2 flex-wrap">
          <p className="font-display text-base sm:text-lg font-black tracking-wider text-white uppercase truncate">
            {canRoll ? 'ROLL DICE' : value !== null && !canRoll ? `Rolled ${value}` : label}
          </p>
          {value === 6 && !canRoll && (
            <span className="rounded-full bg-amber-400/20 border border-amber-300/50 px-2.5 py-0.5 text-[10px] font-extrabold text-amber-200 uppercase">
              Bonus Turn
            </span>
          )}
        </div>
        <p className="text-xs font-medium text-indigo-200/90 leading-snug">
          {canRoll ? 'Click dice or press [Space]' : label}
        </p>
      </div>
    </div>
  );
}
