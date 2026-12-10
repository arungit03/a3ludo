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
  const isCrimsonPip = face === 1 || face === 6;
  const pipFill = isCrimsonPip ? '#DC2626' : '#1E103C';
  const gradId = `dieFaceGrad-${face}`;

  return (
    <svg viewBox="0 0 100 100" className="w-[88%] h-[88%]" aria-hidden="true">
      <defs>
        <radialGradient id={gradId} cx="36%" cy="32%" r="70%">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.99" />
          <stop offset="58%" stopColor="#F6F1FF" />
          <stop offset="100%" stopColor="#E4D4FF" />
        </radialGradient>
      </defs>
      <rect
        x="6"
        y="6"
        width="88"
        height="88"
        rx="20"
        fill={`url(#${gradId})`}
        stroke="#C4B5FD"
        strokeWidth="2.4"
        strokeOpacity="0.95"
      />
      <path
        d="M18 11 H82 Q88 11 88 20 Q52 29 12 20 Q12 11 18 11 Z"
        fill="rgba(255,255,255,0.68)"
      />
      {/* Bevel rim */}
      <rect
        x="10"
        y="10"
        width="80"
        height="80"
        rx="16"
        fill="none"
        stroke="rgba(139, 92, 246, 0.24)"
        strokeWidth="1.1"
        paintOrder="stroke"
      />
      {pips.map(([cx, cy], idx) => (
        <g key={idx}>
          <circle
            cx={cx}
            cy={cy + 1.4}
            r={face === 1 ? 14 : 10}
            fill="rgba(30, 16, 60, 0.2)"
          />
          <circle
            cx={cx}
            cy={cy}
            r={face === 1 ? 13.6 : 9.6}
            fill={pipFill}
          />
          <circle
            cx={cx - 2}
            cy={cy - 2}
            r={face === 1 ? 3.5 : 2.3}
            fill="rgba(255, 255, 255, 0.42)"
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
    <div className="match-dice-control" data-color={activeColor}>
      <div
        className={`match-dice-orbit ${canRoll && !isHandoff ? 'is-ready' : ''} ${isRolling ? 'is-rolling' : ''}`}
        data-color={activeColor}
      >
        <div
          aria-hidden="true"
          className="match-dice-aura pointer-events-none absolute -inset-2.5 rounded-full blur-2xl"
        />
        <div
          aria-hidden="true"
          className="match-dice-orbit__inner pointer-events-none absolute inset-1.5 rounded-full border"
        />
        <div
          aria-hidden="true"
          className={`match-dice-orbit__dash pointer-events-none absolute inset-0 rounded-full border ${
            (canRoll || isRolling) && animationsEnabled ? 'animate-spin' : ''
          }`}
          style={{ animationDuration: isRolling ? '1.1s' : '7s' }}
        />
        <div
          aria-hidden="true"
          className="match-dice-orbit__line pointer-events-none absolute inset-0 rounded-full border"
        />

        {/* Landing Shockwave Pulse */}
        {landBurstKey > 0 && animationsEnabled && !isRolling && (
          <span
            key={landBurstKey}
            aria-hidden="true"
            data-bonus={value === 6}
            className="ludo-shockwave match-dice-shockwave pointer-events-none absolute inset-1 rounded-full border-2"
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
            className="match-dice-bonus pointer-events-none absolute -top-2 z-20 rounded-full px-2 py-0.5 text-[10px] font-black"
          >
            +6!
          </motion.span>
        )}

        <button
          type="button"
          disabled={!canRoll || isRolling || isHandoff}
          onClick={onRoll}
          aria-label={isRolling ? 'Rolling dice' : canRoll && !isHandoff ? 'Roll dice' : value !== null ? `Dice shows ${value}. ${label}` : label}
          className={`ludo-dice-scene match-dice-button relative flex flex-col items-center justify-center p-1 sm:p-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 rounded-[22px] sm:rounded-[26px] ${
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
            className={`ludo-dice-shadow match-dice-shadow mt-1.5 h-2 w-10 lg:w-12 rounded-full blur-[3px] ${
              rollingActive ? 'is-rolling' : ''
            }`}
          />
        </button>
      </div>

      <div className="match-dice-copy text-left lg:text-center space-y-1 flex-1 lg:flex-none min-w-0">
        <div className="flex items-center lg:justify-center gap-2 flex-wrap">
          <p className="match-dice-title font-display text-base sm:text-lg font-black tracking-wider text-white uppercase truncate">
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
        <p className="match-dice-hint text-xs font-medium text-violet-200/90 leading-snug">
          {isRolling
            ? 'Rolling dice (2.5s)...'
            : canRoll && !isHandoff
              ? 'Tap the die or press Space'
              : label}
        </p>
        {(isRolling || isHandoff) && animationsEnabled && (
          <div
            aria-hidden="true"
            className="mt-1.5 h-1.5 w-full max-w-[180px] lg:mx-auto overflow-hidden rounded-full bg-violet-950/90 border border-violet-300/25"
          >
            <motion.div
              key={isRolling ? 'roll-sweep' : `handoff-${value}`}
              initial={{ width: '0%' }}
              animate={{ width: '100%' }}
              transition={{ duration: isRolling ? 2.45 : 1.95, ease: 'linear' }}
              className={`h-full rounded-full ${
                isRolling
                  ? 'bg-gradient-to-r from-violet-400 via-fuchsia-400 to-amber-300'
                  : 'bg-gradient-to-r from-amber-300 to-amber-500'
              }`}
            />
          </div>
        )}
      </div>
    </div>
  );
}
