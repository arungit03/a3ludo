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
  red: 'from-rose-500/48 via-purple-700/42 to-fuchsia-600/36 border-rose-300/70 shadow-[0_0_52px_rgba(244,63,94,0.55)]',
  green: 'from-emerald-500/48 via-purple-700/42 to-violet-600/36 border-emerald-300/70 shadow-[0_0_52px_rgba(34,197,94,0.5)]',
  yellow: 'from-amber-400/48 via-purple-700/42 to-fuchsia-600/36 border-amber-300/75 shadow-[0_0_52px_rgba(245,158,11,0.55)]',
  blue: 'from-sky-400/48 via-violet-700/45 to-purple-600/42 border-violet-300/75 shadow-[0_0_52px_rgba(168,85,247,0.58)]',
};

const SHOCKWAVE_RING: Record<PlayerColor, string> = {
  red: 'border-rose-400/90',
  green: 'border-emerald-400/90',
  yellow: 'border-amber-400/90',
  blue: 'border-sky-400/90',
};

interface DiceRollerProps {
  value: number | null;
  activeColor: PlayerColor;
  canRoll: boolean;
  isRolling: boolean;
  isHandoff?: boolean;
  animationsEnabled: boolean;
  label: string;
  onRoll: () => void;
}

function DieFaceArtwork({ face }: { face: number }) {
  const pips = PIP_LAYOUTS[face] ?? PIP_LAYOUTS[5]!;
  return (
    <svg viewBox="0 0 100 100" className="w-[88%] h-[88%]" aria-hidden="true">
      <defs>
        <radialGradient id="dieFaceGrad" cx="40%" cy="40%" r="60%">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.98" />
          <stop offset="60%" stopColor="#F3F4FF" />
          <stop offset="100%" stopColor="#D7DEFE" />
        </radialGradient>
      </defs>
      <rect
        x="6"
        y="6"
        width="88"
        height="88"
        rx="20"
        fill="url(#dieFaceGrad)"
        stroke="#E0E7FF"
        strokeWidth="2.5"
        strokeOpacity="0.9"
      />
      {/* Bevel rim */}
      <rect
        x="6"
        y="6"
        width="88"
        height="88"
        rx="20"
        fill="none"
        stroke="rgba(255,255,255,0.8)"
        strokeWidth="1"
        paintOrder="stroke"
      />
      {pips.map(([cx, cy], idx) => (
        <g key={idx}>
          <circle
            cx={cx}
            cy={cy + 1.5}
            r={face === 1 ? 14 : 10}
            fill="rgba(15, 23, 42, 0.18)"
          />
          <circle
            cx={cx}
            cy={cy}
            r={face === 1 ? 13.6 : 9.6}
            fill={face === 6 || face === 1 ? '#DC2626' : '#1E1B4B'}
          />
          <circle
            cx={cx - 2}
            cy={cy - 2}
            r={face === 1 ? 3.6 : 2.4}
            fill="rgba(255, 255, 255, 0.5)"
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
  isHandoff = false,
  animationsEnabled,
  label,
  onRoll,
}: DiceRollerProps) {
  const [scrambleFace, setScrambleFace] = useState<number>(value ?? 5);
  const [landBurstKey, setLandBurstKey] = useState<number>(0);

  // Smoothly cycle visible face value across the 2.5s roll
  useEffect(() => {
    if (!isRolling) return;
    const interval = window.setInterval(() => {
      setScrambleFace((prev) => ((prev % 6) + 1));
    }, 180);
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
          canRoll ? 'ring-4 ring-violet-400/45' : 'opacity-95'
        }`}
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -inset-2.5 rounded-full bg-gradient-to-tr from-violet-500/45 via-purple-500/48 to-fuchsia-500/38 blur-2xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-1.5 rounded-full border border-violet-300/50"
        />
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute inset-0 rounded-full border-2 border-dashed border-fuchsia-300/48 ${
            (canRoll || isRolling) && animationsEnabled ? 'animate-spin' : ''
          }`}
          style={{ animationDuration: isRolling ? '1.1s' : '7s' }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 rounded-full border border-white/10"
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
          disabled={!canRoll || isRolling || isHandoff}
          onClick={onRoll}
          aria-label={canRoll && !isHandoff ? 'Roll dice' : label}
          className={`ludo-dice-scene relative flex flex-col items-center justify-center p-1 sm:p-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 rounded-[22px] sm:rounded-[26px] ${
            canRoll && !isHandoff ? 'cursor-pointer hover:scale-105 active:scale-95 transition-transform' : 'cursor-default'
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
              : isHandoff && value !== null
                ? `Rolled ${value}`
                : canRoll
                  ? 'ROLL DICE'
                  : value !== null
                    ? `Rolled ${value}`
                    : label}
          </p>
          {value === 6 && !canRoll && !isRolling && !isHandoff && (
            <span className="rounded-full bg-amber-400/20 border border-amber-300/50 px-2.5 py-0.5 text-[10px] font-extrabold text-amber-200 uppercase animate-pulse">
              Bonus Turn
            </span>
          )}
        </div>
        <p className="text-xs font-medium text-violet-200/90 leading-snug">
          {isRolling
            ? 'Rolling dice (2.5s)...'
            : canRoll && !isHandoff
              ? 'Click dice or press [Space]'
              : label}
        </p>
      </div>
    </div>
  );
}
