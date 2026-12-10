import { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  FINISH_PROGRESS,
  HOME_COLUMN_COORDS,
  OUTER_TRACK_COORDS,
  STAR_TRACK_INDICES,
  START_TRACK_INDICES,
  getFinishSlotGridCoord,
  getMoveStepProgressPath,
  getTokenGridCoord,
  type EngineMatchState,
  type LegalMove,
  type PlayerColor,
  type TokenState,
} from '@/game-engine';
import type { BoardTheme } from '@/stores/settingsStore';

function resolveBoardCoord(color: PlayerColor, tokenIndex: number, progress: number) {
  return progress >= FINISH_PROGRESS
    ? getFinishSlotGridCoord(color, tokenIndex)
    : getTokenGridCoord(color, tokenIndex, progress);
}

interface ActiveHopAnimation {
  tokenId: string;
  xFrames: number[];
  yFrames: number[];
  scaleFrames: number[];
  durationSec: number;
}

interface CaptureBurstEffect {
  id: string;
  x: number;
  y: number;
  color: PlayerColor;
  kind: 'capture' | 'spawn' | 'finish';
}

const CELL = 40; // 15 * 40 = 600px viewBox

const COLOR_HEX: Record<
  PlayerColor,
  { fill: string; bright: string; dark: string; light: string; glow: string }
> = {
  red: { fill: '#EF4444', bright: '#FF6B6B', dark: '#B91C1C', light: '#FECACA', glow: 'rgba(239, 68, 68, 0.5)' },
  green: { fill: '#22C55E', bright: '#4ADE80', dark: '#15803D', light: '#BBF7D0', glow: 'rgba(34, 197, 94, 0.5)' },
  yellow: { fill: '#FBBF24', bright: '#FDE047', dark: '#B45309', light: '#FEF08A', glow: 'rgba(251, 191, 36, 0.55)' },
  blue: { fill: '#3B82F6', bright: '#60A5FA', dark: '#1D4ED8', light: '#BFDBFE', glow: 'rgba(59, 130, 246, 0.5)' },
};

const BOARD_SURFACE_THEME: Record<
  BoardTheme,
  {
    bgStart: string;
    bgEnd: string;
    trackCell: string;
    trackStroke: string;
    starCell: string;
    starBorder: string;
    starIcon: string;
    yardInner: string;
    centerBg: string;
    centerCore: string;
  }
> = {
  ivory: {
    bgStart: '#FFFFFF',
    bgEnd: '#F5F2FF',
    trackCell: '#FFFFFF',
    trackStroke: '#DCD3FA',
    starCell: '#FEF3C7',
    starBorder: '#F59E0B',
    starIcon: '#F59E0B',
    yardInner: '#FAF8FF',
    centerBg: '#FAF8FF',
    centerCore: '#17073B',
  },
  cosmos: {
    bgStart: '#2B1063',
    bgEnd: '#13052E',
    trackCell: '#361578',
    trackStroke: '#7C3AED',
    starCell: '#4C1D95',
    starBorder: '#FBBF24',
    starIcon: '#FDE047',
    yardInner: '#1E0948',
    centerBg: '#18053B',
    centerCore: '#0E0228',
  },
  emerald: {
    bgStart: '#0E3A2E',
    bgEnd: '#07221A',
    trackCell: '#124534',
    trackStroke: '#2F8F5A',
    starCell: '#1A4736',
    starBorder: '#FBBF24',
    starIcon: '#FDE047',
    yardInner: '#0C2E23',
    centerBg: '#0A281E',
    centerCore: '#05160F',
  },
};

const START_INDEX_COLOR: Record<number, PlayerColor> = {
  0: 'red',
  13: 'green',
  26: 'yellow',
  39: 'blue',
};

const START_ARROW_ROTATION: Record<PlayerColor, number> = {
  red: 0,
  green: 90,
  yellow: 180,
  blue: 270,
};

interface LudoBoardSVGProps {
  matchState: EngineMatchState;
  legalMoves: LegalMove[];
  canInteract: boolean;
  animationsEnabled: boolean;
  theme?: BoardTheme;
  highlightedTokenIdx?: number | null;
  onSelectToken: (tokenIndex: number) => void;
}

function cellCenter(row: number, col: number): { x: number; y: number } {
  return {
    x: col * CELL + CELL / 2,
    y: row * CELL + CELL / 2,
  };
}

function getStackOffset(slotIdx: number, groupSize: number): { dx: number; dy: number; scale: number } {
  if (groupSize <= 1) return { dx: 0, dy: 0, scale: 1 };
  if (groupSize === 2) {
    return slotIdx === 0
      ? { dx: -7.5, dy: 0, scale: 0.78 }
      : { dx: 7.5, dy: 0, scale: 0.78 };
  }
  const offsets = [
    { dx: -7.5, dy: -7.5 },
    { dx: 7.5, dy: -7.5 },
    { dx: -7.5, dy: 7.5 },
    { dx: 7.5, dy: 7.5 },
  ];
  const off = offsets[slotIdx % 4]!;
  return { ...off, scale: 0.7 };
}

export function LudoBoardSVG({
  matchState,
  legalMoves,
  canInteract,
  animationsEnabled,
  theme = 'ivory',
  highlightedTokenIdx = null,
  onSelectToken,
}: LudoBoardSVGProps) {
  const [hoveredTokenIdx, setHoveredTokenIdx] = useState<number | null>(null);
  const [activeHop, setActiveHop] = useState<ActiveHopAnimation | null>(null);
  const [captureBurst, setCaptureBurst] = useState<CaptureBurstEffect | null>(null);
  const prevProgressRef = useRef<Map<string, number>>(new Map());
  const prevMatchIdRef = useRef<string>(matchState.matchId);

  useEffect(() => {
    if (prevMatchIdRef.current !== matchState.matchId) {
      prevMatchIdRef.current = matchState.matchId;
      prevProgressRef.current = new Map();
    }

    const prevMap = prevProgressRef.current;
    const nextMap = new Map<string, number>();
    let detectedHop: ActiveHopAnimation | null = null;
    let detectedCapture: CaptureBurstEffect | null = null;

    for (const player of matchState.players) {
      for (const token of player.tokens) {
        nextMap.set(token.id, token.progress);
        const oldProg = prevMap.get(token.id);
        if (animationsEnabled && oldProg !== undefined && token.progress > oldProg) {
          if (oldProg === -1 && token.progress >= 0) {
            const yardPt = resolveBoardCoord(token.color, token.index, -1);
            const startGrid = cellCenter(yardPt.row, yardPt.col);
            const destGrid = resolveBoardCoord(token.color, token.index, token.progress);
            const endPt = cellCenter(destGrid.row, destGrid.col);
            detectedHop = {
              tokenId: token.id,
              xFrames: [startGrid.x, (startGrid.x + endPt.x) / 2, endPt.x],
              yFrames: [startGrid.y, Math.min(startGrid.y, endPt.y) - 18, endPt.y],
              scaleFrames: [0.85, 1.32, 1],
              durationSec: 0.34,
            };
            detectedCapture = {
              id: `spawn-${matchState.version}-${token.id}`,
              x: endPt.x,
              y: endPt.y,
              color: token.color,
              kind: 'spawn',
            };
          } else if (oldProg >= 0 && token.progress - oldProg <= 6) {
            const steps = getMoveStepProgressPath(oldProg, token.progress);
            const startGrid = resolveBoardCoord(token.color, token.index, oldProg);
            const startPx = cellCenter(startGrid.row, startGrid.col);
            const xFrames = [startPx.x];
            const yFrames = [startPx.y];
            const scaleFrames = [1];

            for (const stepProg of steps) {
              const g = resolveBoardCoord(token.color, token.index, stepProg);
              const pt = cellCenter(g.row, g.col);
              xFrames.push(pt.x);
              yFrames.push(pt.y - 4);
              scaleFrames.push(1.18);
            }
            // Settle gently on final square
            const lastIdx = yFrames.length - 1;
            yFrames[lastIdx] = (yFrames[lastIdx] ?? startPx.y) + 4;
            scaleFrames[lastIdx] = 1;

            detectedHop = {
              tokenId: token.id,
              xFrames,
              yFrames,
              scaleFrames,
              durationSec: Math.max(0.22, steps.length * 0.095),
            };

            const endGrid = resolveBoardCoord(token.color, token.index, token.progress);
            const endPt = cellCenter(endGrid.row, endGrid.col);

            if (
              matchState.lastEvent.type === 'TOKEN_MOVED' &&
              (matchState.lastEvent.capturedCount ?? 0) > 0 &&
              matchState.lastEvent.color === token.color
            ) {
              detectedCapture = {
                id: `${matchState.version}-${token.id}`,
                x: endPt.x,
                y: endPt.y,
                color: token.color,
                kind: 'capture',
              };
            } else if (token.progress === FINISH_PROGRESS) {
              detectedCapture = {
                id: `finish-${matchState.version}-${token.id}`,
                x: endPt.x,
                y: endPt.y,
                color: token.color,
                kind: 'finish',
              };
            }
          }
        }
      }
    }

    prevProgressRef.current = nextMap;

    const hopTimer = detectedHop
      ? window.setTimeout(() => {
          setActiveHop(detectedHop);
        }, 0)
      : null;
    const clearHopTimer = detectedHop
      ? window.setTimeout(() => {
          setActiveHop(null);
        }, Math.round(detectedHop.durationSec * 1000) + 60)
      : null;

    const burstTimer = detectedCapture
      ? window.setTimeout(() => {
          setCaptureBurst(detectedCapture);
        }, 0)
      : null;
    const clearBurstTimer = detectedCapture
      ? window.setTimeout(() => {
          setCaptureBurst(null);
        }, 900)
      : null;

    return () => {
      if (hopTimer) window.clearTimeout(hopTimer);
      if (clearHopTimer) window.clearTimeout(clearHopTimer);
      if (burstTimer) window.clearTimeout(burstTimer);
      if (clearBurstTimer) window.clearTimeout(clearBurstTimer);
    };
  }, [matchState, animationsEnabled]);

  const surface = BOARD_SURFACE_THEME[theme] ?? BOARD_SURFACE_THEME.ivory;
  const activePlayer = matchState.players[matchState.currentTurnSeat];

  const legalTokenMap = new Map<number, LegalMove>();
  for (const move of legalMoves) {
    legalTokenMap.set(move.tokenIndex, move);
  }

  const effectivePreviewIdx =
    hoveredTokenIdx !== null
      ? hoveredTokenIdx
      : highlightedTokenIdx !== null
        ? highlightedTokenIdx
        : legalMoves.length === 1
          ? legalMoves[0]!.tokenIndex
          : null;

  const previewMove =
    effectivePreviewIdx !== null && canInteract ? legalTokenMap.get(effectivePreviewIdx) : undefined;

  const previewSourceToken =
    previewMove && activePlayer ? activePlayer.tokens[previewMove.tokenIndex] : undefined;

  const previewStart =
    previewSourceToken && activePlayer
      ? cellCenter(
          resolveBoardCoord(activePlayer.color, previewSourceToken.index, previewSourceToken.progress).row,
          resolveBoardCoord(activePlayer.color, previewSourceToken.index, previewSourceToken.progress).col
        )
      : null;

  const previewDest =
    previewMove && activePlayer
      ? cellCenter(
          resolveBoardCoord(activePlayer.color, previewMove.tokenIndex, previewMove.toProgress).row,
          resolveBoardCoord(activePlayer.color, previewMove.tokenIndex, previewMove.toProgress).col
        )
      : null;

  type RenderToken = {
    token: TokenState;
    seatIndex: number;
    isInteractive: boolean;
    legalMove?: LegalMove;
    basePos: { x: number; y: number };
    coordKey: string;
  };

  const allTokens: RenderToken[] = [];
  for (const player of matchState.players) {
    for (const token of player.tokens) {
      const coord = resolveBoardCoord(player.color, token.index, token.progress);
      const basePos = cellCenter(coord.row, coord.col);
      const legalMove =
        canInteract &&
        activePlayer?.seatIndex === player.seatIndex &&
        matchState.phase === 'MOVE'
          ? legalTokenMap.get(token.index)
          : undefined;
      allTokens.push({
        token,
        seatIndex: player.seatIndex,
        isInteractive: Boolean(legalMove),
        legalMove,
        basePos,
        coordKey: `${coord.row.toFixed(2)},${coord.col.toFixed(2)}`,
      });
    }
  }

  const groups = new Map<string, RenderToken[]>();
  for (const item of allTokens) {
    const arr = groups.get(item.coordKey) ?? [];
    arr.push(item);
    groups.set(item.coordKey, arr);
  }

  const sortedTokens = [...allTokens].sort((a, b) => Number(a.isInteractive) - Number(b.isInteractive));

  const renderYard = (color: PlayerColor, xCell: number, yCell: number) => {
    const palette = COLOR_HEX[color];
    const isActiveTurn = activePlayer?.color === color && matchState.phase !== 'FINISHED';
    const x = xCell * CELL;
    const y = yCell * CELL;
    const size = 6 * CELL;

    const padSlots = [
      { cx: x + 1.5 * CELL + 20, cy: y + 1.5 * CELL + 20 },
      { cx: x + 3.5 * CELL + 20, cy: y + 1.5 * CELL + 20 },
      { cx: x + 1.5 * CELL + 20, cy: y + 3.5 * CELL + 20 },
      { cx: x + 3.5 * CELL + 20, cy: y + 3.5 * CELL + 20 },
    ];

    return (
      <g key={`yard-${color}`}>
        {isActiveTurn && (
          <rect
            x={x - 1.5}
            y={y - 1.5}
            width={size + 3}
            height={size + 3}
            rx={21}
            fill="none"
            stroke="#FDE047"
            strokeWidth={5.5}
            strokeOpacity={0.34}
          />
        )}
        <rect
          x={x + 1.5}
          y={y + 1.5}
          width={size - 3}
          height={size - 3}
          rx={18}
          fill={`url(#yardGrad-${color})`}
          stroke={isActiveTurn ? '#FDE047' : 'rgba(255,255,255,0.68)'}
          strokeWidth={isActiveTurn ? 3.6 : 1.5}
        />
        <rect
          x={x + 27}
          y={y + 23}
          width={size - 54}
          height={size - 54}
          rx={21}
          fill={surface.yardInner}
          stroke={palette.fill}
          strokeOpacity={0.38}
          strokeWidth={2.2}
        />
        {padSlots.map((slot, idx) => (
          <g key={`${color}-slot-${idx}`}>
            <circle
              cx={slot.cx}
              cy={slot.cy}
              r={22}
              fill={theme === 'ivory' ? palette.light : surface.trackCell}
              stroke={palette.fill}
              strokeWidth={1.8}
              strokeOpacity={theme === 'ivory' ? 0.52 : 0.78}
            />
            <circle
              cx={slot.cx}
              cy={slot.cy}
              r={15}
              fill={theme === 'ivory' ? '#FFFFFF' : surface.centerCore}
              fillOpacity={0.92}
              stroke="rgba(255,255,255,0.6)"
              strokeWidth={1}
            />
          </g>
        ))}
        <text
          x={x + size / 2}
          y={y + size - 8.5}
          textAnchor="middle"
          fill={isActiveTurn ? '#FEF08A' : '#FFFFFF'}
          fontSize="11.5"
          fontWeight="900"
          letterSpacing="2.4"
          fontFamily="Plus Jakarta Sans, sans-serif"
        >
          {isActiveTurn ? `★ ${color.toUpperCase()} ★` : color.toUpperCase()}
        </text>
      </g>
    );
  };

  return (
    <div
      data-turn-color={activePlayer?.color ?? 'red'}
      className="arena-board-frame relative w-full mx-auto aspect-square select-none p-1 sm:p-2 rounded-[22px] sm:rounded-[28px]"
    >
      <svg
        viewBox="0 0 600 600"
        className="w-full h-full rounded-[16px] sm:rounded-[20px] shadow-[0_0_32px_rgba(167,139,250,0.32)]"
        role="img"
        aria-label="LUDO ARENA Interactive 15 by 15 Game Board"
      >
        <defs>
          <radialGradient id="boardSurface" cx="50%" cy="50%" r="72%">
            <stop offset="0%" stopColor={surface.bgStart} />
            <stop offset="100%" stopColor={surface.bgEnd} />
          </radialGradient>

          {(Object.keys(COLOR_HEX) as PlayerColor[]).map((c) => (
            <linearGradient key={`yg-${c}`} id={`yardGrad-${c}`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor={COLOR_HEX[c].bright} />
              <stop offset="100%" stopColor={COLOR_HEX[c].fill} />
            </linearGradient>
          ))}

          {(Object.keys(COLOR_HEX) as PlayerColor[]).map((c) => (
            <radialGradient key={`pg-${c}`} id={`pawnGrad-${c}`} cx="34%" cy="28%" r="72%">
              <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.96" />
              <stop offset="32%" stopColor={COLOR_HEX[c].bright} />
              <stop offset="82%" stopColor={COLOR_HEX[c].fill} />
              <stop offset="100%" stopColor={COLOR_HEX[c].dark} />
            </radialGradient>
          ))}
        </defs>

        <rect x={0} y={0} width={600} height={600} rx={20} fill="url(#boardSurface)" />

        {/* 52 Outer Track Cells */}
        {OUTER_TRACK_COORDS.map((coord, trackIdx) => {
          const startColor = START_INDEX_COLOR[trackIdx];
          const isStart = (START_TRACK_INDICES as readonly number[]).includes(trackIdx);
          const isStar =
            matchState.rules.safeSquaresEnabled &&
            (STAR_TRACK_INDICES as readonly number[]).includes(trackIdx);
          const x = coord.col * CELL;
          const y = coord.row * CELL;

          let fill = surface.trackCell;
          if (startColor) fill = COLOR_HEX[startColor].fill;
          else if (isStar) fill = surface.starCell;

          return (
            <g key={`track-${trackIdx}`}>
              <rect
                x={x + 1}
                y={y + 1}
                width={CELL - 2}
                height={CELL - 2}
                rx={5}
                fill={fill}
                stroke={isStar ? surface.starBorder : startColor ? '#FFFFFF' : surface.trackStroke}
                strokeWidth={isStar ? 1.5 : 1}
              />
              {isStart && startColor && (
                <g transform={`translate(${x + 20}, ${y + 20}) rotate(${START_ARROW_ROTATION[startColor]})`}>
                  <path
                    d="M-7 0 H7 M3 -4.5 L8.5 0 L3 4.5"
                    fill="none"
                    stroke="#FFFFFF"
                    strokeWidth={2.4}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </g>
              )}
              {isStar && (
                <path
                  d={`M ${x + 20} ${y + 8.5} L ${x + 23.3} ${y + 16} L ${x + 31.2} ${y + 16.7} L ${x + 25.2} ${y + 22} L ${x + 27} ${y + 29.8} L ${x + 20} ${y + 25.5} L ${x + 13} ${y + 29.8} L ${x + 14.8} ${y + 22} L ${x + 8.8} ${y + 16.7} L ${x + 16.7} ${y + 16} Z`}
                  fill={surface.starIcon}
                />
              )}
            </g>
          );
        })}

        {/* 4x5 Home Columns */}
        {(Object.keys(HOME_COLUMN_COORDS) as PlayerColor[]).map((color) =>
          HOME_COLUMN_COORDS[color].map((coord, idx) => (
            <rect
              key={`homecol-${color}-${idx}`}
              x={coord.col * CELL + 1}
              y={coord.row * CELL + 1}
              width={CELL - 2}
              height={CELL - 2}
              rx={5}
              fill={COLOR_HEX[color].fill}
              stroke="#FFFFFF"
              strokeWidth={1.2}
            />
          ))
        )}

        {/* 4 Home Yards */}
        {renderYard('red', 0, 0)}
        {renderYard('green', 9, 0)}
        {renderYard('yellow', 9, 9)}
        {renderYard('blue', 0, 9)}

        {/* Central Finishing Arena */}
        <g>
          <rect x={240} y={240} width={120} height={120} fill={surface.centerBg} stroke={surface.trackStroke} strokeWidth={1.5} />
          <polygon points="240,240 300,300 240,360" fill={COLOR_HEX.red.fill} stroke="#FFFFFF" strokeWidth={1.6} />
          <polygon points="240,240 360,240 300,300" fill={COLOR_HEX.green.fill} stroke="#FFFFFF" strokeWidth={1.6} />
          <polygon points="360,240 360,360 300,300" fill={COLOR_HEX.yellow.fill} stroke="#FFFFFF" strokeWidth={1.6} />
          <polygon points="240,360 360,360 300,300" fill={COLOR_HEX.blue.fill} stroke="#FFFFFF" strokeWidth={1.6} />
          <circle cx={300} cy={300} r={26} fill={surface.centerCore} stroke="#FBBF24" strokeWidth={3.2} />
          <circle cx={300} cy={300} r={21} fill="none" stroke="#FDE047" strokeOpacity={0.45} strokeWidth={1} />
          <path d="M288 308 L291.5 292 L300 298.5 L308.5 292 L312 308 Z" fill="#FBBF24" />
          <circle cx={291.5} cy={291} r={2.2} fill="#FEF08A" />
          <circle cx={300} cy={297} r={2.4} fill="#FEF08A" />
          <circle cx={308.5} cy={291} r={2.2} fill="#FEF08A" />
        </g>

        {/* Trajectory Connector & Target Reticle on Hover / Focus / Single Move */}
        {previewDest && previewMove && (
          <g pointerEvents="none">
            {previewStart && (
              <line
                x1={previewStart.x}
                y1={previewStart.y}
                x2={previewDest.x}
                y2={previewDest.y}
                stroke={previewMove.capturedTokens.length > 0 ? '#F59E0B' : '#A78BFA'}
                strokeWidth={2.5}
                strokeDasharray="6 4"
                strokeOpacity={0.78}
              />
            )}
            <circle
              cx={previewDest.x}
              cy={previewDest.y}
              r={19}
              fill={previewMove.capturedTokens.length > 0 ? 'rgba(239,68,68,0.24)' : 'rgba(139,92,246,0.26)'}
              stroke={previewMove.capturedTokens.length > 0 ? '#EF4444' : previewMove.willFinish ? '#FBBF24' : '#7C3AED'}
              strokeWidth={2.8}
              strokeDasharray="4 3"
            />
          </g>
        )}

        {/* 3D-Styled Luxury Crown Pawns */}
        {sortedTokens.map(({ token, isInteractive, legalMove, basePos, coordKey }) => {
          const group = groups.get(coordKey) ?? [];
          const slotIdx = group.findIndex((g) => g.token.id === token.id);
          const { dx, dy, scale } = getStackOffset(slotIdx, group.length);
          const x = basePos.x + dx;
          const y = basePos.y + dy;
          const palette = COLOR_HEX[token.color];
          const radius = 15.6 * scale;
          const isHighlighted = isInteractive && highlightedTokenIdx === token.index;
          const hop = activeHop && activeHop.tokenId === token.id ? activeHop : null;

          return (
            <motion.g
              key={token.id}
              initial={false}
              animate={
                hop
                  ? {
                      x: hop.xFrames,
                      y: hop.yFrames,
                      scale: hop.scaleFrames,
                    }
                  : {
                      x,
                      y: isHighlighted ? y - 4 : isInteractive && animationsEnabled ? [y, y - 3.5, y] : y,
                      scale: isHighlighted ? 1.16 : isInteractive ? 1.09 : 1,
                    }
              }
              transition={
                hop
                  ? { duration: hop.durationSec, ease: 'easeInOut' }
                  : isInteractive && !isHighlighted && animationsEnabled
                    ? {
                        y: { duration: 1.15, repeat: Infinity, ease: 'easeInOut' },
                        x: { type: 'spring', stiffness: 360, damping: 24 },
                        scale: { type: 'spring', stiffness: 360, damping: 24 },
                      }
                    : animationsEnabled
                      ? { type: 'spring', stiffness: 360, damping: 24 }
                      : { duration: 0 }
              }
              style={{ cursor: isInteractive ? 'pointer' : 'default' }}
              role={isInteractive ? 'button' : undefined}
              tabIndex={isInteractive ? 0 : undefined}
              aria-label={
                isInteractive && legalMove
                  ? `Move ${token.color} token ${token.index + 1} to step ${legalMove.toProgress}`
                  : `${token.color} token ${token.index + 1}`
              }
              onMouseEnter={() => {
                if (isInteractive) setHoveredTokenIdx(token.index);
              }}
              onMouseLeave={() => {
                if (hoveredTokenIdx === token.index) setHoveredTokenIdx(null);
              }}
              onFocus={() => {
                if (isInteractive) setHoveredTokenIdx(token.index);
              }}
              onBlur={() => {
                if (hoveredTokenIdx === token.index) setHoveredTokenIdx(null);
              }}
              onClick={() => {
                if (isInteractive) {
                  setHoveredTokenIdx(null);
                  onSelectToken(token.index);
                }
              }}
              onKeyDown={(e) => {
                if (isInteractive && (e.key === 'Enter' || e.key === ' ')) {
                  e.preventDefault();
                  setHoveredTokenIdx(null);
                  onSelectToken(token.index);
                }
              }}
            >
              {isInteractive && (
                <>
                  <circle
                    cx={0}
                    cy={0}
                    r={radius + 8.5}
                    fill="none"
                    stroke={legalMove?.capturedTokens.length ? '#F59E0B' : '#A78BFA'}
                    strokeOpacity={0.4}
                    strokeWidth={2}
                    className={animationsEnabled ? 'animate-ping' : ''}
                    style={{ animationDuration: '1.8s' }}
                  />
                  <circle
                    cx={0}
                    cy={0}
                    r={radius + 6.5}
                    fill="none"
                    stroke={legalMove?.capturedTokens.length ? '#F59E0B' : '#7C3AED'}
                    strokeWidth={2.8}
                    strokeDasharray="5 3"
                    className={animationsEnabled ? 'animate-spin' : ''}
                    style={{ animationDuration: '3.2s' }}
                  />
                </>
              )}

              <ellipse
                cx={0}
                cy={4.5 * scale}
                rx={radius * 0.98}
                ry={radius * 0.78}
                fill="#050214"
                fillOpacity={0.42}
              />

              <circle
                cx={0}
                cy={-1 * scale}
                r={radius}
                fill={`url(#pawnGrad-${token.color})`}
                stroke="#FFFFFF"
                strokeWidth={isInteractive ? 3 : 2.2}
                strokeOpacity={0.95}
                style={{ filter: 'drop-shadow(0 2px 4px rgba(0,0,0,0.35))' }}
              />

              {/* Inner gem core */}
              <circle cx={0} cy={-1 * scale} r={radius * 0.62} fill={palette.dark} fillOpacity={0.88} />

              {/* Gem crown facet */}
              <path
                d={`M${-5.6 * scale} ${3.2 * scale} L${-3.8 * scale} ${-3.4 * scale} L0 ${0.2 * scale} L${3.8 * scale} ${-3.4 * scale} L${5.6 * scale} ${3.2 * scale} Z`}
                fill="#FFFFFF"
                fillOpacity={0.92}
              />

              {/* Top rim highlight */}
              <ellipse
                cx={0}
                cy={-1.5 * scale}
                rx={radius * 0.78}
                ry={radius * 0.45}
                fill="none"
                stroke="rgba(255,255,255,0.6)"
                strokeWidth={1}
                strokeOpacity={0.8}
              />

              {/* Outer glow ring for interactive tokens */}
              {isInteractive && (
                <circle
                  cx={0}
                  cy={0}
                  r={radius * 1.45}
                  fill="none"
                  stroke={palette.glow}
                  strokeWidth={2}
                  strokeOpacity={0.45}
                  className={animationsEnabled ? 'animate-pulse-gold' : ''}
                />
              )}
            </motion.g>
          );
        })}

        {/* Multi-Pawn Stack Count Badges */}
        {Array.from(groups.entries()).map(([coordKey, group]) => {
          if (group.length <= 1) return null;
          const anchor = group[0]!.basePos;
          const bx = Math.min(584, anchor.x + 12);
          const by = Math.max(16, anchor.y - 12);
          return (
            <g key={`stack-${coordKey}`} pointerEvents="none">
              <rect
                x={bx - 11}
                y={by - 8.5}
                width={22}
                height={17}
                rx={8.5}
                fill="#14042E"
                stroke="#FBBF24"
                strokeWidth={1.4}
              />
              <text
                x={bx}
                y={by + 3.5}
                textAnchor="middle"
                fill="#FEF08A"
                fontSize="10"
                fontWeight="900"
                fontFamily="Plus Jakarta Sans, sans-serif"
              >
                ×{group.length}
              </text>
            </g>
          );
        })}
        {/* Capture, Spawn & Home-Finish Burst FX */}
        {captureBurst && (
          <g key={captureBurst.id} pointerEvents="none">
            <motion.circle
              cx={captureBurst.x}
              cy={captureBurst.y}
              initial={{ r: 8, opacity: 0.95 }}
              animate={{ r: captureBurst.kind === 'spawn' ? 28 : 40, opacity: 0 }}
              transition={{ duration: 0.72, ease: 'easeOut' }}
              fill="none"
              stroke={captureBurst.kind === 'spawn' ? COLOR_HEX[captureBurst.color].bright : '#FDE047'}
              strokeWidth={captureBurst.kind === 'finish' ? 4.5 : 3.5}
            />
            <motion.circle
              cx={captureBurst.x}
              cy={captureBurst.y}
              initial={{ r: 5, opacity: 0.9 }}
              animate={{ r: captureBurst.kind === 'spawn' ? 20 : 30, opacity: 0 }}
              transition={{ duration: 0.55, ease: 'easeOut' }}
              fill={
                captureBurst.kind === 'capture'
                  ? 'rgba(239, 68, 68, 0.35)'
                  : captureBurst.kind === 'finish'
                    ? 'rgba(251, 191, 36, 0.38)'
                    : 'rgba(139, 92, 246, 0.25)'
              }
              stroke={
                captureBurst.kind === 'capture'
                  ? '#EF4444'
                  : captureBurst.kind === 'finish'
                    ? '#FBBF24'
                    : '#A78BFA'
              }
              strokeWidth={2.5}
            />
            {captureBurst.kind !== 'spawn' &&
              [0, 60, 120, 180, 240, 300].map((deg) => {
                const rad = (deg * Math.PI) / 180;
                const tx = captureBurst.x + Math.cos(rad) * 32;
                const ty = captureBurst.y + Math.sin(rad) * 32;
                return (
                  <motion.circle
                    key={deg}
                    cx={captureBurst.x}
                    cy={captureBurst.y}
                    initial={{ cx: captureBurst.x, cy: captureBurst.y, opacity: 1, r: 3.4 }}
                    animate={{ cx: tx, cy: ty, opacity: 0, r: 1.2 }}
                    transition={{ duration: 0.65, ease: 'easeOut' }}
                    fill={captureBurst.kind === 'finish' ? '#FDE047' : '#FB7185'}
                  />
                );
              })}
          </g>
        )}
      </svg>
    </div>
  );
}
