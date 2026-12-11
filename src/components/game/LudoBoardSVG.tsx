import { useEffect, useId, useRef, useState } from 'react';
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
  { fill: string; mid: string; bright: string; dark: string; light: string; glow: string }
> = {
  red: {
    fill: '#E11D48',
    mid: '#BE123C',
    bright: '#FB7185',
    dark: '#881337',
    light: '#FFE4E6',
    glow: 'rgba(244, 63, 94, 0.55)',
  },
  green: {
    fill: '#10B981',
    mid: '#059669',
    bright: '#34D399',
    dark: '#065F46',
    light: '#D1FAE5',
    glow: 'rgba(16, 185, 129, 0.55)',
  },
  yellow: {
    fill: '#F59E0B',
    mid: '#D97706',
    bright: '#FDE047',
    dark: '#92400E',
    light: '#FEF9C3',
    glow: 'rgba(251, 191, 36, 0.6)',
  },
  blue: {
    fill: '#2563EB',
    mid: '#1D4ED8',
    bright: '#60A5FA',
    dark: '#1E3A8A',
    light: '#DBEAFE',
    glow: 'rgba(59, 130, 246, 0.55)',
  },
};

const BOARD_SURFACE_THEME: Record<
  BoardTheme,
  {
    bgStart: string;
    bgEnd: string;
    trackCell: string;
    trackBevel: string;
    trackStroke: string;
    starCell: string;
    starBorder: string;
    starIcon: string;
    starFacet: string;
    yardInner: string;
    yardPlate: string;
    centerBg: string;
    centerCore: string;
  }
> = {
  ivory: {
    bgStart: '#FFFFFF',
    bgEnd: '#EAE1FF',
    trackCell: '#FDFBFF',
    trackBevel: 'rgba(255, 255, 255, 0.92)',
    trackStroke: '#CCC0F7',
    starCell: '#FEF3C7',
    starBorder: '#D97706',
    starIcon: '#F59E0B',
    starFacet: '#FEF08A',
    yardInner: '#F9F6FF',
    yardPlate: '#1D0846',
    centerBg: '#F6F1FF',
    centerCore: '#140533',
  },
  cosmos: {
    bgStart: '#341373',
    bgEnd: '#140533',
    trackCell: '#2A0F62',
    trackBevel: 'rgba(216, 180, 254, 0.22)',
    trackStroke: '#6D28D9',
    starCell: '#4C1D95',
    starBorder: '#FBBF24',
    starIcon: '#FBBF24',
    starFacet: '#FEF08A',
    yardInner: '#19063D',
    yardPlate: '#0D0224',
    centerBg: '#17063A',
    centerCore: '#0D0224',
  },
  emerald: {
    bgStart: '#124937',
    bgEnd: '#072219',
    trackCell: '#15513D',
    trackBevel: 'rgba(167, 243, 208, 0.18)',
    trackStroke: '#2E8B63',
    starCell: '#1E5D47',
    starBorder: '#FBBF24',
    starIcon: '#FBBF24',
    starFacet: '#FEF08A',
    yardInner: '#0C2F23',
    yardPlate: '#051610',
    centerBg: '#0B2A20',
    centerCore: '#051610',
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
  const boardId = useId().replace(/:/g, '');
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

  const previewStepPoints =
    previewMove && previewSourceToken && activePlayer && previewSourceToken.progress >= 0
      ? getMoveStepProgressPath(previewSourceToken.progress, previewMove.toProgress)
          .slice(0, -1)
          .map((prog) => {
            const c = resolveBoardCoord(activePlayer.color, previewSourceToken.index, prog);
            return cellCenter(c.row, c.col);
          })
      : [];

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
            rx={22}
            fill="none"
            stroke="#FDE047"
            strokeWidth={5.5}
            strokeOpacity={0.44}
          />
        )}
        <rect
          x={x + 1.5}
          y={y + 1.5}
          width={size - 3}
          height={size - 3}
          rx={19}
          fill={`url(#${boardId}-yardGrad-${color})`}
          stroke={isActiveTurn ? '#FDE047' : 'rgba(255,255,255,0.72)'}
          strokeWidth={isActiveTurn ? 3.4 : 1.6}
        />
        <rect
          x={x + 5.5}
          y={y + 5.5}
          width={size - 11}
          height={size - 11}
          rx={16}
          fill="none"
          stroke="rgba(255,255,255,0.28)"
          strokeWidth={1.1}
        />

        {/* Recessed Velvet Courtyard */}
        <rect
          x={x + 25}
          y={y + 22}
          width={size - 50}
          height={size - 52}
          rx={22}
          fill={surface.yardInner}
          stroke={palette.dark}
          strokeOpacity={0.32}
          strokeWidth={2.4}
        />
        <rect
          x={x + 28}
          y={y + 25}
          width={size - 56}
          height={size - 58}
          rx={19}
          fill="none"
          stroke={isActiveTurn ? '#FBBF24' : palette.fill}
          strokeOpacity={isActiveTurn ? 0.72 : 0.35}
          strokeWidth={1.2}
        />

        {/* 4 Precision Milled Concave Peg Sockets */}
        {padSlots.map((slot, idx) => (
          <g key={`${color}-slot-${idx}`}>
            <circle cx={slot.cx} cy={slot.cy + 1.2} r={23} fill="rgba(16, 4, 40, 0.16)" />
            <circle
              cx={slot.cx}
              cy={slot.cy}
              r={22.2}
              fill={theme === 'ivory' ? palette.light : surface.trackCell}
              stroke={palette.fill}
              strokeWidth={1.8}
              strokeOpacity={theme === 'ivory' ? 0.62 : 0.8}
            />
            <circle
              cx={slot.cx}
              cy={slot.cy}
              r={16}
              fill={`url(#${boardId}-socketGrad-${color})`}
              stroke="rgba(255,255,255,0.72)"
              strokeWidth={1.1}
            />
            <circle cx={slot.cx} cy={slot.cy} r={4.2} fill={palette.fill} fillOpacity={0.22} />
          </g>
        ))}

        {/* Nameplate Crest Pill */}
        <rect
          x={x + size / 2 - 48}
          y={y + size - 21}
          width={96}
          height={18}
          rx={9}
          fill={surface.yardPlate}
          stroke={isActiveTurn ? '#FDE047' : 'rgba(255,255,255,0.55)'}
          strokeWidth={isActiveTurn ? 1.5 : 1}
        />
        <text
          x={x + size / 2}
          y={y + size - 8.5}
          textAnchor="middle"
          fill={isActiveTurn ? '#FEF08A' : '#FFFFFF'}
          fontSize="10"
          fontWeight="900"
          letterSpacing="2"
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
          <radialGradient id={`${boardId}-boardSurface`} cx="50%" cy="50%" r="72%">
            <stop offset="0%" stopColor={surface.bgStart} />
            <stop offset="100%" stopColor={surface.bgEnd} />
          </radialGradient>

          <linearGradient id={`${boardId}-goldBevel`} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#FEF9C3" />
            <stop offset="45%" stopColor="#FBBF24" />
            <stop offset="100%" stopColor="#B45309" />
          </linearGradient>

          {(Object.keys(COLOR_HEX) as PlayerColor[]).map((c) => (
            <linearGradient key={`yg-${c}`} id={`${boardId}-yardGrad-${c}`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor={COLOR_HEX[c].bright} />
              <stop offset="52%" stopColor={COLOR_HEX[c].fill} />
              <stop offset="100%" stopColor={COLOR_HEX[c].mid} />
            </linearGradient>
          ))}

          {(Object.keys(COLOR_HEX) as PlayerColor[]).map((c) => (
            <linearGradient key={`lg-${c}`} id={`${boardId}-laneGrad-${c}`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor={COLOR_HEX[c].bright} />
              <stop offset="65%" stopColor={COLOR_HEX[c].fill} />
              <stop offset="100%" stopColor={COLOR_HEX[c].dark} />
            </linearGradient>
          ))}

          {(Object.keys(COLOR_HEX) as PlayerColor[]).map((c) => (
            <linearGradient key={`sg-${c}`} id={`${boardId}-socketGrad-${c}`} x1="15%" y1="15%" x2="88%" y2="88%">
              <stop offset="0%" stopColor={theme === 'ivory' ? '#D6CEF2' : surface.centerCore} />
              <stop offset="55%" stopColor={theme === 'ivory' ? '#F8F6FF' : surface.trackCell} />
              <stop offset="100%" stopColor={theme === 'ivory' ? '#FFFFFF' : COLOR_HEX[c].dark} stopOpacity={theme === 'ivory' ? 1 : 0.45} />
            </linearGradient>
          ))}

          {(Object.keys(COLOR_HEX) as PlayerColor[]).map((c) => (
            <radialGradient key={`pg-${c}`} id={`${boardId}-pawnGrad-${c}`} cx="32%" cy="26%" r="74%">
              <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.98" />
              <stop offset="28%" stopColor={COLOR_HEX[c].bright} />
              <stop offset="72%" stopColor={COLOR_HEX[c].fill} />
              <stop offset="100%" stopColor={COLOR_HEX[c].dark} />
            </radialGradient>
          ))}
        </defs>

        <rect x={0} y={0} width={600} height={600} rx={20} fill={`url(#${boardId}-boardSurface)`} />
        <rect
          x={2.5}
          y={2.5}
          width={595}
          height={595}
          rx={18}
          fill="none"
          stroke={`url(#${boardId}-goldBevel)`}
          strokeOpacity={0.42}
          strokeWidth={1.2}
        />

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
          if (startColor) fill = `url(#${boardId}-laneGrad-${startColor})`;
          else if (isStar) fill = surface.starCell;

          return (
            <g key={`track-${trackIdx}`}>
              <rect
                x={x + 1}
                y={y + 1}
                width={CELL - 2}
                height={CELL - 2}
                rx={6}
                fill={fill}
                stroke={isStar ? surface.starBorder : startColor ? '#FFFFFF' : surface.trackStroke}
                strokeWidth={isStar ? 1.6 : 1.05}
              />
              <path
                d={`M ${x + 5} ${y + 3} H ${x + CELL - 5}`}
                stroke={startColor ? 'rgba(255,255,255,0.52)' : surface.trackBevel}
                strokeWidth={1.2}
                strokeLinecap="round"
              />
              {isStart && startColor && (
                <g transform={`translate(${x + 20}, ${y + 20}) rotate(${START_ARROW_ROTATION[startColor]})`}>
                  <circle r={12.5} fill="rgba(255,255,255,0.2)" />
                  <path
                    d="M-6.5 0 H6.5 M2 -5 L7.5 0 L2 5"
                    fill="none"
                    stroke="#FFFFFF"
                    strokeWidth={2.6}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </g>
              )}
              {isStar && (
                <g>
                  <circle
                    cx={x + 20}
                    cy={y + 20}
                    r={13.5}
                    fill="none"
                    stroke={surface.starBorder}
                    strokeOpacity={0.35}
                    strokeWidth={1.1}
                  />
                  <path
                    d={`M ${x + 20} ${y + 8} L ${x + 23.4} ${y + 15.8} L ${x + 31.6} ${y + 16.5} L ${x + 25.4} ${y + 22.1} L ${x + 27.3} ${y + 30.2} L ${x + 20} ${y + 25.8} L ${x + 12.7} ${y + 30.2} L ${x + 14.6} ${y + 22.1} L ${x + 8.4} ${y + 16.5} L ${x + 16.6} ${y + 15.8} Z`}
                    fill={surface.starIcon}
                    stroke={surface.starBorder}
                    strokeWidth={0.9}
                  />
                  <path
                    d={`M ${x + 20} ${y + 8} L ${x + 20} ${y + 25.8} L ${x + 12.7} ${y + 30.2} L ${x + 14.6} ${y + 22.1} L ${x + 8.4} ${y + 16.5} L ${x + 16.6} ${y + 15.8} Z`}
                    fill={surface.starFacet}
                    fillOpacity={0.62}
                  />
                </g>
              )}
            </g>
          );
        })}

        {/* 4x5 Home Columns */}
        {(Object.keys(HOME_COLUMN_COORDS) as PlayerColor[]).map((color) =>
          HOME_COLUMN_COORDS[color].map((coord, idx) => {
            const cx = coord.col * CELL + 20;
            const cy = coord.row * CELL + 20;
            return (
              <g key={`homecol-${color}-${idx}`}>
                <rect
                  x={coord.col * CELL + 1}
                  y={coord.row * CELL + 1}
                  width={CELL - 2}
                  height={CELL - 2}
                  rx={6}
                  fill={`url(#${boardId}-laneGrad-${color})`}
                  stroke="#FFFFFF"
                  strokeOpacity={0.85}
                  strokeWidth={1.2}
                />
                <path
                  d={`M ${coord.col * CELL + 5} ${coord.row * CELL + 3} H ${coord.col * CELL + CELL - 5}`}
                  stroke="rgba(255,255,255,0.45)"
                  strokeWidth={1.1}
                  strokeLinecap="round"
                />
                <g transform={`translate(${cx}, ${cy}) rotate(${START_ARROW_ROTATION[color]})`}>
                  <path
                    d="M-2.5 -4.5 L2.5 0 L-2.5 4.5"
                    fill="none"
                    stroke="rgba(255,255,255,0.48)"
                    strokeWidth={2}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </g>
              </g>
            );
          })
        )}

        {/* 4 Home Yards */}
        {renderYard('red', 0, 0)}
        {renderYard('green', 9, 0)}
        {renderYard('yellow', 9, 9)}
        {renderYard('blue', 0, 9)}

        {/* Central Finishing Arena */}
        <g>
          <rect
            x={240}
            y={240}
            width={120}
            height={120}
            fill={surface.centerBg}
            stroke={surface.trackStroke}
            strokeWidth={1.5}
          />
          <polygon
            points="240,240 300,300 240,360"
            fill={`url(#${boardId}-laneGrad-red)`}
            stroke="#FFFFFF"
            strokeWidth={1.8}
          />
          <polygon
            points="240,240 360,240 300,300"
            fill={`url(#${boardId}-laneGrad-green)`}
            stroke="#FFFFFF"
            strokeWidth={1.8}
          />
          <polygon
            points="360,240 360,360 300,300"
            fill={`url(#${boardId}-laneGrad-yellow)`}
            stroke="#FFFFFF"
            strokeWidth={1.8}
          />
          <polygon
            points="240,360 360,360 300,300"
            fill={`url(#${boardId}-laneGrad-blue)`}
            stroke="#FFFFFF"
            strokeWidth={1.8}
          />

          {/* Diagonal golden trim ribs */}
          <line x1={242} y1={242} x2={358} y2={358} stroke="#FEF08A" strokeOpacity={0.55} strokeWidth={1.4} />
          <line x1={358} y1={242} x2={242} y2={358} stroke="#FEF08A" strokeOpacity={0.55} strokeWidth={1.4} />

          {/* Championship Crown Center Medallion */}
          <circle cx={300} cy={300} r={30} fill="rgba(10, 2, 27, 0.35)" />
          <circle
            cx={300}
            cy={300}
            r={28}
            fill={surface.centerCore}
            stroke={`url(#${boardId}-goldBevel)`}
            strokeWidth={3.8}
          />
          <circle
            cx={300}
            cy={300}
            r={22.5}
            fill="none"
            stroke="#FEF08A"
            strokeOpacity={0.55}
            strokeWidth={1}
            strokeDasharray="3 3"
          />
          <path
            d="M287.5 309 L290.8 292 L300 299.5 L309.2 292 L312.5 309 Z"
            fill={`url(#${boardId}-goldBevel)`}
            stroke="#FEF9C3"
            strokeWidth={0.8}
          />
          <rect x={287.5} y={309.5} width={25} height={3} rx={1.5} fill="#D97706" />
          <circle cx={290.8} cy={290.5} r={2.3} fill="#FEF08A" />
          <circle cx={300} cy={296.5} r={2.7} fill="#FB7185" stroke="#FEF08A" strokeWidth={0.8} />
          <circle cx={309.2} cy={290.5} r={2.3} fill="#FEF08A" />
        </g>

        {/* Trajectory Connector, Step Breadcrumbs & Target Reticle on Hover / Focus / Single Move */}
        {previewDest && previewMove && (
          <g pointerEvents="none">
            {previewStepPoints.map((pt, idx) => (
              <circle
                key={`step-dot-${idx}`}
                cx={pt.x}
                cy={pt.y}
                r={4.2}
                fill={previewMove.capturedTokens.length > 0 ? '#FB7185' : '#FDE047'}
                fillOpacity={0.88}
                stroke="#140533"
                strokeWidth={1.2}
              />
            ))}
            {previewStart && (
              <>
                <line
                  x1={previewStart.x}
                  y1={previewStart.y}
                  x2={previewDest.x}
                  y2={previewDest.y}
                  stroke="#FFFFFF"
                  strokeWidth={4.2}
                  strokeDasharray="6 5"
                  strokeOpacity={0.5}
                />
                <line
                  x1={previewStart.x}
                  y1={previewStart.y}
                  x2={previewDest.x}
                  y2={previewDest.y}
                  stroke={previewMove.capturedTokens.length > 0 ? '#F43F5E' : previewMove.willFinish ? '#F59E0B' : '#8B5CF6'}
                  strokeWidth={2.5}
                  strokeDasharray="6 5"
                  strokeOpacity={0.95}
                />
              </>
            )}
            <circle
              cx={previewDest.x}
              cy={previewDest.y}
              r={19.5}
              fill={previewMove.capturedTokens.length > 0 ? 'rgba(244,63,94,0.22)' : 'rgba(139,92,246,0.24)'}
              stroke={previewMove.capturedTokens.length > 0 ? '#F43F5E' : previewMove.willFinish ? '#FBBF24' : '#7C3AED'}
              strokeWidth={3}
              strokeDasharray="4 3"
            />
            <circle
              cx={previewDest.x}
              cy={previewDest.y}
              r={5}
              fill={previewMove.capturedTokens.length > 0 ? '#F43F5E' : '#FBBF24'}
              stroke="#FFFFFF"
              strokeWidth={1.5}
            />
            {(previewMove.capturedTokens.length > 0 || previewMove.willFinish) && (
              <g transform={`translate(${previewDest.x}, ${Math.max(18, previewDest.y - 24)})`}>
                <rect
                  x={-22}
                  y={-9}
                  width={44}
                  height={16}
                  rx={8}
                  fill={previewMove.capturedTokens.length > 0 ? '#BE123C' : '#B45309'}
                  stroke="#FEF08A"
                  strokeWidth={1}
                />
                <text
                  x={0}
                  y={2.5}
                  textAnchor="middle"
                  fill="#FFFFFF"
                  fontSize="8.5"
                  fontWeight="900"
                  fontFamily="Plus Jakarta Sans, sans-serif"
                >
                  {previewMove.capturedTokens.length > 0 ? 'KO!' : 'CROWN'}
                </text>
              </g>
            )}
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

              {/* Grounded tabletop shadow */}
              <ellipse
                cx={1.2 * scale}
                cy={5.4 * scale}
                rx={radius * 1.02}
                ry={radius * 0.72}
                fill="#070116"
                fillOpacity={0.45}
              />

              {/* Sculpted 3D lower pedestal base collar */}
              <circle
                cx={0}
                cy={1.6 * scale}
                r={radius + 0.6}
                fill={palette.dark}
                stroke="rgba(10, 2, 27, 0.55)"
                strokeWidth={0.9}
              />

              {/* Main 3D glassy jewel dome */}
              <circle
                cx={0}
                cy={-1.4 * scale}
                r={radius}
                fill={`url(#${boardId}-pawnGrad-${token.color})`}
                stroke="#FFFFFF"
                strokeWidth={isInteractive ? 2.8 : 2.1}
                strokeOpacity={0.96}
              />

              {/* Brushed champagne gold collar bevel */}
              <circle
                cx={0}
                cy={-1.4 * scale}
                r={radius * 0.68}
                fill="none"
                stroke={`url(#${boardId}-goldBevel)`}
                strokeWidth={1.6}
              />

              {/* Deep inner faceted jewel socket */}
              <circle
                cx={0}
                cy={-1.4 * scale}
                r={radius * 0.58}
                fill={palette.dark}
                fillOpacity={0.9}
              />

              {/* 3D Royal Gold Crown Crest inside pawn */}
              <path
                d={`M${-5.4 * scale} ${2.5 * scale} L${-4.1 * scale} ${-3.6 * scale} L0 ${-0.2 * scale} L${4.1 * scale} ${-3.6 * scale} L${5.4 * scale} ${2.5 * scale} Z`}
                fill={`url(#${boardId}-goldBevel)`}
                stroke="#FEF9C3"
                strokeWidth={0.7}
                strokeLinejoin="round"
              />
              <circle cx={0} cy={-3.9 * scale} r={1.3 * scale} fill="#FEF9C3" />

              {/* Curved top wet-glass catchlight highlight */}
              <path
                d={`M${-radius * 0.52} ${-radius * 0.35} A ${radius * 0.75} ${radius * 0.75} 0 0 1 ${radius * 0.52} ${-radius * 0.35}`}
                fill="none"
                stroke="rgba(255,255,255,0.78)"
                strokeWidth={1.6}
                strokeLinecap="round"
              />

              {/* Interactive Pawn # Number Callout Badge for instant dock correlation */}
              {isInteractive && (
                <g transform={`translate(${radius * 0.82}, ${-radius * 0.92})`} pointerEvents="none">
                  <circle r={6.8} fill="#14042E" stroke="#FDE047" strokeWidth={1.2} />
                  <text
                    x={0}
                    y={2.8}
                    textAnchor="middle"
                    fill="#FEF08A"
                    fontSize="8.5"
                    fontWeight="900"
                    fontFamily="Plus Jakarta Sans, sans-serif"
                  >
                    {token.index + 1}
                  </text>
                </g>
              )}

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
