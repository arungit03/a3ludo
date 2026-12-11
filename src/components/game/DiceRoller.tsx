import { useEffect, useId, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import { motion } from 'framer-motion';
import { Sparkles } from 'lucide-react';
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

const TUMBLE_PROFILES = [
  { x15: 410, y15: -285, x42: 915, y42: 540, x58: 1290, y58: 895, x74: 1595, y74: 1285, x86: 1745, y86: 1635 },
  { x15: -285, y15: 410, x42: 540, y42: 915, x58: 895, y58: 1290, x74: 1285, y74: 1595, x86: 1635, y86: 1745 },
  { x15: 520, y15: 180, x42: 1050, y42: 780, x58: 1360, y58: 1130, x74: 1625, y74: 1485, x86: 1755, y86: 1700 },
] as const;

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

function DieFaceArtwork({ face, idPrefix }: { face: number; idPrefix: string }) {
  const pips = PIP_LAYOUTS[face] ?? PIP_LAYOUTS[5]!;
  const isCrimsonPip = face === 1 || face === 6;
  const shellGradId = `${idPrefix}-shell-${face}`;
  const dishGradId = `${idPrefix}-dish-${face}`;
  const pipGradId = `${idPrefix}-pip-${face}-${isCrimsonPip ? 'red' : 'dark'}`;

  return (
    <svg viewBox="0 0 100 100" className="w-full h-full block" aria-hidden="true">
      <defs>
        <linearGradient id={shellGradId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="42%" stopColor="#FBF8FF" />
          <stop offset="78%" stopColor="#E9DEFF" />
          <stop offset="100%" stopColor="#C9B5F1" />
        </linearGradient>
        {/* Machined circular concave dish: darker top-left wall, glowing bottom-right bowl */}
        <linearGradient id={dishGradId} x1="15%" y1="15%" x2="88%" y2="88%">
          <stop offset="0%" stopColor="#CAB9F5" />
          <stop offset="48%" stopColor="#F5F0FF" />
          <stop offset="100%" stopColor="#FFFFFF" />
        </linearGradient>
        <radialGradient id={pipGradId} cx="55%" cy="62%" r="65%">
          <stop offset="0%" stopColor={isCrimsonPip ? '#FB7185' : '#4C1D95'} />
          <stop offset="55%" stopColor={isCrimsonPip ? '#E11D48' : '#1E0B44'} />
          <stop offset="100%" stopColor={isCrimsonPip ? '#881337' : '#090118'} />
        </radialGradient>
      </defs>

      {/* Seamless chamfered die body */}
      <rect
        x="1"
        y="1"
        width="98"
        height="98"
        rx="10"
        fill={`url(#${shellGradId})`}
        stroke="rgba(255,255,255,0.95)"
        strokeWidth="1.5"
      />
      <rect
        x="4"
        y="4"
        width="92"
        height="92"
        rx="8"
        fill="none"
        stroke="rgba(124,58,237,0.14)"
        strokeWidth="1"
      />

      {/* Top-left crisp studio catchlight */}
      <path
        d="M12 3 H88 C94 3 97 6 97 12"
        fill="none"
        stroke="rgba(255,255,255,0.9)"
        strokeWidth="2.2"
        strokeLinecap="round"
      />

      {/* Sculpted concave circular face cup */}
      <circle
        cx="50"
        cy="50"
        r="39"
        fill={`url(#${dishGradId})`}
        stroke="rgba(124, 58, 237, 0.22)"
        strokeWidth="1.2"
      />
      <circle
        cx="50"
        cy="50"
        r="37.2"
        fill="none"
        stroke="rgba(255, 255, 255, 0.65)"
        strokeWidth="0.9"
      />

      {/* Deeply drilled recessed pips */}
      {pips.map(([cx, cy], idx) => {
        const radius = face === 1 ? 15.2 : 9.8;
        return (
          <g key={idx}>
            <circle
              cx={cx + 0.8}
              cy={cy + 1.1}
              r={radius + 0.8}
              fill="rgba(255, 255, 255, 0.85)"
            />
            <circle
              cx={cx - 0.5}
              cy={cy - 0.6}
              r={radius + 0.5}
              fill="rgba(30, 11, 68, 0.35)"
            />
            <circle cx={cx} cy={cy} r={radius} fill={`url(#${pipGradId})`} />
            <ellipse
              cx={cx - radius * 0.24}
              cy={cy - radius * 0.26}
              rx={radius * 0.28}
              ry={radius * 0.16}
              fill="rgba(255, 255, 255, 0.42)"
              transform={`rotate(-28 ${cx - radius * 0.24} ${cy - radius * 0.26})`}
            />
          </g>
        );
      })}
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
  const artworkId = useId().replace(/:/g, '');
  const [landBurstKey, setLandBurstKey] = useState<number>(0);
  const [isLanding, setIsLanding] = useState<boolean>(false);
  const [tumbleProfileIndex, setTumbleProfileIndex] = useState(0);
  const wasRollingRef = useRef<boolean>(false);

  // Trigger landing shockwave + bounce settle only when die transitions out of rolling or settles
  useEffect(() => {
    const finishedRoll = wasRollingRef.current && !isRolling;
    if (isRolling && !wasRollingRef.current) {
      const profileStep = 1 + Math.floor(Math.random() * (TUMBLE_PROFILES.length - 1));
      setTumbleProfileIndex((current) => (current + profileStep) % TUMBLE_PROFILES.length);
    }
    wasRollingRef.current = isRolling;

    if (isRolling || value === null || !animationsEnabled) return;

    const startTimer = window.setTimeout(() => {
      setLandBurstKey((k) => k + 1);
      if (finishedRoll) {
        setIsLanding(true);
      }
    }, 0);

    const endLandingTimer = finishedRoll
      ? window.setTimeout(() => setIsLanding(false), 380)
      : null;

    return () => {
      window.clearTimeout(startTimer);
      if (endLandingTimer) window.clearTimeout(endLandingTimer);
    };
  }, [value, isRolling, animationsEnabled]);

  const targetFace = value ?? 5;
  const targetRot = FACE_CUBE_TRANSFORM[targetFace] ?? FACE_CUBE_TRANSFORM[5]!;
  const tumbleProfile = TUMBLE_PROFILES[tumbleProfileIndex]!;
  const rollingActive = isRolling && animationsEnabled;
  const cubeStyle = {
    transform: `rotateX(${targetRot.rx}deg) rotateY(${targetRot.ry}deg)`,
    '--die-target-rx': `${targetRot.rx}deg`,
    '--die-target-ry': `${targetRot.ry}deg`,
    '--die-roll-x-15': `${tumbleProfile.x15}deg`,
    '--die-roll-y-15': `${tumbleProfile.y15}deg`,
    '--die-roll-x-42': `${tumbleProfile.x42}deg`,
    '--die-roll-y-42': `${tumbleProfile.y42}deg`,
    '--die-roll-x-58': `${tumbleProfile.x58}deg`,
    '--die-roll-y-58': `${tumbleProfile.y58}deg`,
    '--die-roll-x-74': `${tumbleProfile.x74}deg`,
    '--die-roll-y-74': `${tumbleProfile.y74}deg`,
    '--die-roll-x-86': `${tumbleProfile.x86}deg`,
    '--die-roll-y-86': `${tumbleProfile.y86}deg`,
  } as CSSProperties & Record<string, string>;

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
        {/* Precision calibrated dial ticks around orbit rim */}
        <svg
          viewBox="0 0 120 120"
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full opacity-55"
        >
          {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => (
            <line
              key={deg}
              x1="60"
              y1="4"
              x2="60"
              y2={deg % 90 === 0 ? '9' : '7'}
              stroke={deg % 90 === 0 ? '#FDE047' : 'rgba(216, 180, 254, 0.55)'}
              strokeWidth={deg % 90 === 0 ? '1.8' : '1.1'}
              strokeLinecap="round"
              transform={`rotate(${deg} 60 60)`}
            />
          ))}
        </svg>

        {rollingActive && (
          <>
            <div
              aria-hidden="true"
              className="match-dice-orbit__vortex pointer-events-none absolute -inset-1 rounded-full"
            />
            <div
              aria-hidden="true"
              className="match-dice-orbit__counter pointer-events-none absolute rounded-full border-2"
            />
            <span
              aria-hidden="true"
              data-bounce="1"
              className="ludo-dice-bounce-ring match-dice-shockwave pointer-events-none absolute inset-1 rounded-full border-2"
            />
            <span
              aria-hidden="true"
              data-bounce="2"
              className="ludo-dice-bounce-ring match-dice-shockwave pointer-events-none absolute inset-2 rounded-full border-2"
            />
            {[0, 60, 120, 180, 240, 300].map((deg, idx) => {
              const rad = (deg * Math.PI) / 180;
              const tx = Math.cos(rad) * 58;
              const ty = Math.sin(rad) * 58;
              return (
                <motion.span
                  key={deg}
                  aria-hidden="true"
                  initial={{ x: tx * 0.45, y: ty * 0.45, opacity: 0.9, scale: 0.7 }}
                  animate={{
                    x: [tx * 0.45, tx * 0.75, tx, tx * 0.55],
                    y: [ty * 0.45, ty * 0.75, ty, ty * 0.55],
                    opacity: [0.15, 1, 0.9, 0],
                    scale: [0.65, 1.2, 0.95, 0.3],
                  }}
                  transition={{
                    duration: 0.82,
                    repeat: Infinity,
                    delay: idx * 0.11,
                    ease: 'easeOut',
                  }}
                  className={`pointer-events-none absolute z-[2] h-2 w-2 rounded-full ${
                    idx % 2 === 0 ? 'bg-amber-300 shadow-[0_0_10px_#fde047]' : 'bg-fuchsia-300 shadow-[0_0_10px_#f0abfc]'
                  }`}
                />
              );
            })}
          </>
        )}
        <div
          aria-hidden="true"
          className="match-dice-orbit__inner pointer-events-none absolute inset-1.5 rounded-full border"
        />
        <div
          aria-hidden="true"
          className={`match-dice-orbit__dash pointer-events-none absolute inset-0 rounded-full border ${
            (canRoll || isRolling) && animationsEnabled ? 'animate-spin' : ''
          }`}
          style={{ animationDuration: isRolling ? '0.68s' : '7s' }}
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
            initial={{ opacity: 0, y: -4, scale: 0.75 }}
            animate={{ opacity: [0, 1, 1, 0], y: [2, 10, 16, 22], scale: [0.85, 1.12, 1, 0.92] }}
            transition={{ duration: 1.05, ease: 'easeOut' }}
            aria-hidden="true"
            className="match-dice-bonus pointer-events-none absolute -bottom-2 right-1 z-20 rounded-full px-2 py-0.5 text-[10px] font-black whitespace-nowrap"
          >
            EXTRA TURN
          </motion.span>
        )}

        <button
          type="button"
          disabled={!canRoll || isRolling || isHandoff}
          onClick={onRoll}
          aria-label={
            isRolling
              ? 'Rolling dice'
              : canRoll && !isHandoff
                ? 'Roll dice'
                : value !== null
                  ? `Dice shows ${value}. ${label}`
                  : label
          }
          className={`ludo-dice-scene match-dice-button relative flex flex-col items-center justify-center p-1 sm:p-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 rounded-[22px] sm:rounded-[26px] ${
            canRoll && !isHandoff
              ? 'cursor-pointer hover:scale-105 active:scale-95 transition-transform'
              : 'cursor-default'
          }`}
        >
          <div
            className={`ludo-dice-camera ${
              rollingActive
                ? 'is-rolling'
                : isLanding && animationsEnabled
                  ? 'is-landing'
                  : canRoll && animationsEnabled
                    ? 'is-ready'
                    : ''
            }`}
            style={
              !rollingActive && !isLanding && !canRoll
                ? { transform: 'rotateX(-16deg) rotateY(20deg)' }
                : undefined
            }
          >
            <div
              className={`ludo-dice-cube ${rollingActive ? 'is-rolling' : ''}`}
              data-roll-profile={tumbleProfileIndex}
              style={cubeStyle}
            >
              <span className="ludo-dice-core ludo-dice-core--xy" aria-hidden="true" />
              <span className="ludo-dice-core ludo-dice-core--xz" aria-hidden="true" />
              <span className="ludo-dice-core ludo-dice-core--yz" aria-hidden="true" />
              {ALL_FACES.map((face) => (
                <div key={face} className="ludo-dice-face" data-face={face} aria-hidden="true">
                  <DieFaceArtwork face={face} idPrefix={artworkId} />
                </div>
              ))}
            </div>
          </div>
          <span
            aria-hidden="true"
            className={`ludo-dice-shadow match-dice-shadow mt-1.5 h-2 w-11 lg:w-14 rounded-full blur-[3px] ${
              rollingActive ? 'is-rolling' : canRoll && animationsEnabled ? 'is-ready' : ''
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
          {rollingActive && (
            <span aria-hidden="true" className="inline-flex items-center gap-1">
              {[0, 1, 2].map((dotIdx) => (
                <motion.span
                  key={dotIdx}
                  animate={{ y: [0, -4, 0], opacity: [0.45, 1, 0.45] }}
                  transition={{ duration: 0.48, repeat: Infinity, delay: dotIdx * 0.11 }}
                  className="h-1.5 w-1.5 rounded-full bg-amber-300"
                />
              ))}
            </span>
          )}
          {value === 6 && !canRoll && !isRolling && !isHandoff && (
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-400/20 border border-amber-300/50 px-2.5 py-0.5 text-[10px] font-extrabold text-amber-200 uppercase animate-pulse motion-reduce:animate-none">
              <Sparkles className="h-2.5 w-2.5 text-amber-300" aria-hidden="true" />
              Bonus Turn
            </span>
          )}
          {isHandoff && (
            <span className="inline-flex items-center gap-1 rounded-full bg-violet-500/25 border border-violet-300/45 px-2 py-0.5 text-[10px] font-bold text-violet-100 uppercase">
              Passing
            </span>
          )}
        </div>
        <p className="match-dice-hint text-xs font-medium text-violet-200/90 leading-snug">
          {isRolling
            ? 'Rolling dice...'
            : canRoll && !isHandoff
              ? 'Tap the die or press Space'
              : label}
        </p>
        {canRoll && !isHandoff && !isRolling && (
          <div className="hidden lg:inline-flex items-center justify-center gap-1.5 pt-0.5">
            <kbd className="rounded-md border border-violet-300/35 bg-[#1B0740] px-1.5 py-0.5 font-mono-code text-[10px] font-bold text-amber-200 shadow-inner">
              SPACE
            </kbd>
            <span className="text-[10px] font-semibold text-violet-200/75">to roll</span>
          </div>
        )}
      </div>
    </div>
  );
}
