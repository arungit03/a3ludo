import { useState } from 'react';
import { motion } from 'framer-motion';
import {
  HOME_COLUMN_COORDS,
  OUTER_TRACK_COORDS,
  STAR_TRACK_INDICES,
  START_TRACK_INDICES,
  getTokenGridCoord,
  type EngineMatchState,
  type LegalMove,
  type PlayerColor,
  type TokenState,
} from '@/game-engine';

const CELL = 40; // 15 * 40 = 600px viewBox

const COLOR_HEX: Record<
  PlayerColor,
  { fill: string; bright: string; dark: string; light: string }
> = {
  red: { fill: '#EF4444', bright: '#F87171', dark: '#991B1B', light: '#FEE2E2' },
  green: { fill: '#22C55E', bright: '#4ADE80', dark: '#15803D', light: '#DCFCE7' },
  yellow: { fill: '#F59E0B', bright: '#FCD34D', dark: '#B45309', light: '#FEF3C7' },
  blue: { fill: '#3B82F6', bright: '#60A5FA', dark: '#1D4ED8', light: '#DBEAFE' },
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
  onSelectToken,
}: LudoBoardSVGProps) {
  const [hoveredTokenIdx, setHoveredTokenIdx] = useState<number | null>(null);
  const activePlayer = matchState.players[matchState.currentTurnSeat];
  const legalTokenMap = new Map<number, LegalMove>();
  for (const move of legalMoves) {
    legalTokenMap.set(move.tokenIndex, move);
  }

  const previewMove = hoveredTokenIdx !== null ? legalTokenMap.get(hoveredTokenIdx) : undefined;
  const previewDest =
    previewMove && activePlayer
      ? cellCenter(
          getTokenGridCoord(activePlayer.color, previewMove.tokenIndex, previewMove.toProgress).row,
          getTokenGridCoord(activePlayer.color, previewMove.tokenIndex, previewMove.toProgress).col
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
      const coord = getTokenGridCoord(player.color, token.index, token.progress);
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
        <rect
          x={x + 1.5}
          y={y + 1.5}
          width={size - 3}
          height={size - 3}
          rx={18}
          fill={`url(#yardGrad-${color})`}
          stroke={isActiveTurn ? '#FDE047' : 'rgba(255,255,255,0.75)'}
          strokeWidth={isActiveTurn ? 3.5 : 1.5}
        />
        <rect
          x={x + 28}
          y={y + 24}
          width={size - 56}
          height={size - 56}
          rx={20}
          fill="#FFFFFF"
          stroke={palette.fill}
          strokeOpacity={0.35}
          strokeWidth={2}
        />
        {padSlots.map((slot, idx) => (
          <g key={`${color}-slot-${idx}`}>
            <circle
              cx={slot.cx}
              cy={slot.cy}
              r={21}
              fill={palette.light}
              stroke={palette.fill}
              strokeWidth={1.8}
              strokeOpacity={0.45}
            />
            <circle cx={slot.cx} cy={slot.cy} r={14} fill="#FFFFFF" fillOpacity={0.85} />
          </g>
        ))}
        <text
          x={x + size / 2}
          y={y + size - 10}
          textAnchor="middle"
          fill="#FFFFFF"
          fontSize="11.5"
          fontWeight="900"
          letterSpacing="2.4"
          fontFamily="Orbitron, sans-serif"
        >
          {color.toUpperCase()}
        </text>
      </g>
    );
  };

  return (
    <div className="relative w-full max-w-[min(92vw,344px)] sm:max-w-[480px] lg:max-w-[590px] mx-auto aspect-square select-none p-1.5 sm:p-3 rounded-[22px] sm:rounded-[28px] arena-bezel">
      <svg
        viewBox="0 0 600 600"
        className="w-full h-full rounded-[16px] sm:rounded-[20px] bg-white shadow-[0_0_32px_rgba(167,139,250,0.38)]"
        role="img"
        aria-label="LUDO ARENA Interactive 15 by 15 Game Board"
      >
        <defs>
          <radialGradient id="boardSurface" cx="50%" cy="50%" r="72%">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="100%" stopColor="#F1F5F9" />
          </radialGradient>

          {(Object.keys(COLOR_HEX) as PlayerColor[]).map((c) => (
            <linearGradient key={`yg-${c}`} id={`yardGrad-${c}`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor={COLOR_HEX[c].bright} />
              <stop offset="100%" stopColor={COLOR_HEX[c].fill} />
            </linearGradient>
          ))}

          {(Object.keys(COLOR_HEX) as PlayerColor[]).map((c) => (
            <radialGradient key={`pg-${c}`} id={`pawnGrad-${c}`} cx="34%" cy="28%" r="72%">
              <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.95" />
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

          let fill = '#FFFFFF';
          if (startColor) fill = COLOR_HEX[startColor].fill;
          else if (isStar) fill = '#FEF3C7';

          return (
            <g key={`track-${trackIdx}`}>
              <rect
                x={x + 1}
                y={y + 1}
                width={CELL - 2}
                height={CELL - 2}
                rx={5}
                fill={fill}
                stroke={isStar ? '#F59E0B' : startColor ? '#FFFFFF' : '#CBD5E1'}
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
                  fill="#F59E0B"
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
          <rect x={240} y={240} width={120} height={120} fill="#FFFFFF" stroke="#CBD5E1" strokeWidth={1.5} />
          <polygon points="240,240 300,300 240,360" fill={COLOR_HEX.red.fill} stroke="#FFFFFF" strokeWidth={1.5} />
          <polygon points="240,240 360,240 300,300" fill={COLOR_HEX.green.fill} stroke="#FFFFFF" strokeWidth={1.5} />
          <polygon points="360,240 360,360 300,300" fill={COLOR_HEX.yellow.fill} stroke="#FFFFFF" strokeWidth={1.5} />
          <polygon points="240,360 360,360 300,300" fill={COLOR_HEX.blue.fill} stroke="#FFFFFF" strokeWidth={1.5} />
          <circle cx={300} cy={300} r={24} fill="#160738" stroke="#FBBF24" strokeWidth={3} />
          <path d="M289 307 L292.5 293 L300 299 L307.5 293 L311 307 Z" fill="#FBBF24" />
        </g>

        {/* Destination Target Reticle on Token Hover/Focus */}
        {previewDest && previewMove && (
          <g pointerEvents="none">
            <circle
              cx={previewDest.x}
              cy={previewDest.y}
              r={18}
              fill={previewMove.capturedTokens.length > 0 ? 'rgba(239,68,68,0.22)' : 'rgba(139,92,246,0.25)'}
              stroke={previewMove.capturedTokens.length > 0 ? '#DC2626' : '#7C3AED'}
              strokeWidth={2.6}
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
          const radius = 14.8 * scale;

          return (
            <motion.g
              key={token.id}
              initial={false}
              animate={{ x, y, scale: isInteractive ? 1.08 : 1 }}
              transition={
                animationsEnabled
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
              )}

              <ellipse
                cx={0}
                cy={4 * scale}
                rx={radius * 0.96}
                ry={radius * 0.72}
                fill="#12052C"
                fillOpacity={0.34}
              />

              <circle
                cx={0}
                cy={0}
                r={radius}
                fill={`url(#pawnGrad-${token.color})`}
                stroke="#FFFFFF"
                strokeWidth={isInteractive ? 2.6 : 1.8}
              />

              <circle cx={0} cy={0} r={radius * 0.6} fill={palette.dark} fillOpacity={0.85} />
              <path
                d={`M${-5.4 * scale} ${3.4 * scale} L${-3.8 * scale} ${-3.2 * scale} L0 ${0.4 * scale} L${3.8 * scale} ${-3.2 * scale} L${5.4 * scale} ${3.4 * scale} Z`}
                fill="#FFFFFF"
                fillOpacity={0.95}
              />
            </motion.g>
          );
        })}
      </svg>
    </div>
  );
}
