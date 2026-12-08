import { useEffect, useState } from 'react';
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

// Rotation of the 3D cube that brings each [data-face="N"] directly toward the viewer (+Z)
const FACE_CUBE_TRANSFORM: Record<number, { rx: number; ry: number }> = {
  1: { rx: 0, ry: 0 },
  2: { rx: 0, ry: -90 },
  3: { rx: -90, ry: 0 },
  4: { rx: 90, ry: 0 },
  5: { rx: 0, ry: 90 },
  6: { rx: 0, ry: 180 },
};

const ALL_FACES = [1, 2, 3, 4, 5, 6] as const;

const COLOR_AURA: Record<PlayerColor, string> = {
  red: 'from-rose-500/45 via-indigo-600/35 to-sky-500/30 border-rose-300/65 shadow-[0_0_46px_rgba(244,63,94,0.48)]',
  green: 'from-emerald-500/45 via-indigo-600/35 to-sky-500/30 border-emerald-300/65 shadow-[0_0_46px_rgba(34,197,94,0.44)]',
  yellow: 'from-amber-400/45 via-indigo-600/35 to-sky-500/30 border-amber-300/70 shadow-[0_0_46px_rgba(245,158,11,0.48)]',
  blue: 'from-sky-400/50 via-indigo-600/35 to-violet-600/40 border-sky-300/70 shadow-[0_0_46px_rgba(56,189,248,0.5)]',
};

const SHOCKWAVE_RING: Record<PlayerColor, string> = {
  red: 'border-rose-300/80',
  green: 'border-emerald-300/80',
  yellow: 'border-amber-300/85',
  blue: 'border-sky-300/85',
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

function DieFaceArtwork({ face }: { face: number }) {
  const pips = PIP_LAYOUTS[face] ?? PIP_LAYOUTS[5]!;
  return (
    <svg viewBox="0 0 100 100" className="w-[88%] h-[88%]" aria-hidden="true">
      <rect
        x="7"
        y="7"
        width="86"
        height="86"
        rx="18"
        fill="#FFFFFF"
        stroke="#E0E7FF"
        strokeWidth="2.2"
      />
      {pips.map(([cx, cy], idx) => (
        <g key={idx}>
          <circle
            cx={cx}
            cy={cy + 1.5}
            r={face === 1 ? 13.5 : 9.6}
            fill="rgba(15, 23, 42, 0.16)"
          />
          <circle
            cx={cx}
            cy={cy}
            r={face === 1 ? 13.2 : 9.4}
            fill={face === 6 || face === 1 ? '#DC2626' : '#1E1B4B'}
          />
          <circle
            cx={cx - 2.2}
            cy={cy - 2.2}
            r={face === 1 ? 3.2 : 2.1}
            fill="rgba(255, 255, 255, 0.45)"
          />
        </g>
      ))}
    </svg>
  );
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
  const [scrambleFace, setScrambleFace] = useState<number>(value ?? 5);
  const [landBurstKey, setLandBurstKey] = useState<number>(0);

  // Rapidly cycle visible face value while rolling
  useEffect(() => {
    if (!isRolling) return;
    const interval = window.setInterval(() => {
      setScrambleFace((prev) => ((prev % 6) + 1));
    }, 80);
    return () => window.clearInterval(interval);
  }, [isRolling]);

  // Trigger landing shockwave ripple when a value settles
  useEffect(() => {
    if (isRolling || value === null || !animationsEnabled) return;
    const t = window.setTimeout(() => {
      setLandBurstKey((k) => k + 1);
    }, 0);
    return () => window.clearTimeout(t);
  }, [value, isRolling, animationsEnabled]);

  const targetFace = isRolling ? scrambleFace : (value ?? 5);
  const targetRot = FACE_CUBE_TRANSFORM[targetFace] ?? FACE_CUBE_TRANSFORM[5]!;
  const rollingActive = isRolling && animationsEnabled;

  return (
    <div className="flex flex-row lg:flex-col items-center justify-between lg:justify-center gap-3 w-full">
      <div
        className={`relative flex items-center justify-center rounded-full p-4 sm:p-4.5 lg:p-5 bg-gradient-to-br border-2 transition-all shrink-0 ${COLOR_AURA[activeColor]} ${
          canRoll ? 'ring-4 ring-sky-400/35' : 'opacity-95'
        }`}
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -inset-2.5 rounded-full bg-gradient-to-tr from-sky-400/35 via-violet-500/40 to-fuchsia-500/30 blur-xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-1.5 rounded-full border border-sky-300/45"
        />
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute inset-0 rounded-full border-2 border-dashed border-cyan-300/45 ${
            (canRoll || isRolling) && animationsEnabled ? 'animate-spin' : ''
          }`}
          style={{ animationDuration: isRolling ? '1.2s' : '8s' }}
        />

        {/* Landing Shockwave Pulse */}
        {landBurstKey > 0 && animationsEnabled && !isRolling && (
          <span
            key={landBurstKey}
            aria-hidden="true"
            className={`ludo-shockwave pointer-events-none absolute inset-1 rounded-full border-[3px] ${
              value === 6 ? 'border-amber-300' : SHOCKWAVE_RING[activeColor]
            }`}
          />
        )}

        {/* Bonus 6 Floating Spark */}
        {value === 6 && !isRolling && animationsEnabled && (
          <motion.span
            key={`six-${landBurstKey}`}
            initial={{ opacity: 0, y: 6, scale: 0.7 }}
            animate={{ opacity: [0, 1, 1, 0], y: [-6, -24, -34, -42], scale: [0.8, 1.15, 1, 0.9] }}
            transition={{ duration: 1.05, ease: 'easeOut' }}
            aria-hidden="true"
            className="pointer-events-none absolute -top-2 z-20 rounded-full bg-gradient-to-r from-amber-300 via-yellow-200 to-amber-400 px-2 py-0.5 text-[10px] font-black text-[#1F1206] shadow-[0_0_16px_rgba(251,191,36,0.9)]"
          >
            +6!
          </motion.span>
        )}

        <button
          type="button"
          disabled={!canRoll || isRolling}
          onClick={onRoll}
          aria-label={canRoll ? 'Roll dice' : label}
          className={`ludo-dice-scene relative flex flex-col items-center justify-center p-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 rounded-2xl ${
            canRoll ? 'cursor-pointer hover:scale-105 active:scale-95 transition-transform' : 'cursor-default'
          }`}
        >
          <div
            className={`ludo-dice-camera ${
              rollingActive ? 'is-rolling' : canRoll && animationsEnabled ? 'is-ready' : ''
            }`}
            style={
              !rollingActive && !canRoll
                ? { transform: 'rotateX(-12deg) rotateY(14deg)' }
                : undefined
            }
          >
            <div
              className={`ludo-dice-cube ${rollingActive ? 'is-rolling' : ''}`}
              style={
                !rollingActive
                  ? {
                      transform: `rotateX(${targetRot.rx}deg) rotateY(${targetRot.ry}deg)`,
                    }
                  : undefined
              }
            >
              {ALL_FACES.map((face) => (
                <div key={face} className="ludo-dice-face" data-face={face} aria-hidden="true">
                  <DieFaceArtwork face={face} />
                </div>
              ))}
            </div>
          </div>
          <span
            aria-hidden="true"
            className={`ludo-dice-shadow mt-1.5 h-2 w-10 lg:w-12 rounded-full bg-[#060214]/75 blur-[3px] ${
              rollingActive ? 'is-rolling' : ''
            }`}
          />
        </button>
      </div>

      <div className="text-left lg:text-center space-y-1 flex-1 lg:flex-none min-w-0">
        <div className="flex items-center lg:justify-center gap-2 flex-wrap">
          <p className="font-display text-base sm:text-lg font-black tracking-wider text-white uppercase truncate">
            {isRolling
              ? 'ROLLING...'
              : canRoll
                ? 'ROLL DICE'
                : value !== null
                  ? `Rolled ${value}`
                  : label}
          </p>
          {value === 6 && !canRoll && !isRolling && (
            <span className="rounded-full bg-amber-400/20 border border-amber-300/50 px-2.5 py-0.5 text-[10px] font-extrabold text-amber-200 uppercase animate-pulse">
              Bonus Turn
            </span>
          )}
        </div>
        <p className="text-xs font-medium text-indigo-200/90 leading-snug">
          {isRolling
            ? 'Tumbling dice cube...'
            : canRoll
              ? 'Click dice or press [Space]'
              : label}
        </p>
      </div>
    </div>
  );
}
