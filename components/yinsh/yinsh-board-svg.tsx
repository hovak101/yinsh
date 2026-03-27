import React from 'react';
import {
  BoardSnapshot,
  CubeCoord,
  PlayerColor,
} from '@/lib/yinsh/YinshBoard';
import {
  hexToPixel,
  cubeKey,
  VALID_CELLS,
  GRID_LINES,
  rowCells,
  BOARD_VIEWBOX,
  PIECE_SCALE,
  BOARD_LINE_WIDTH,
  INTERSECTION_DOT_SIZE,
  SHOW_INTERSECTION_DOTS,
} from '@/lib/yinsh/board-geometry';
import { X } from 'lucide-react';
import { BoardDefs, Ring, Marker } from './pieces';

export type UIMode = { type: 'idle' } | { type: 'ring_selected'; from: CubeCoord };

export type LastMove = {
  type: string;
  from?: CubeCoord;
  to?: CubeCoord;
  player?: PlayerColor;
} | null;

interface YinshBoardSVGProps {
  snapshot: BoardSnapshot;
  validDestSet: Set<string>;
  uiMode: UIMode;
  lastMove: LastMove;
  hoveredCell: CubeCoord | null;
  userColor: PlayerColor;
  rowRepresentatives: Map<string, number>;
  hoveredRowCellSet: Set<string>;
  isMyTurn: boolean;
  winner: string | null;
  overlayDismissed: boolean;
  onDismissOverlay: () => void;
  onCellClick: (cell: CubeCoord) => void;
  onCellHover: (cell: CubeCoord | null) => void;
}

export default function YinshBoardSVG({
  snapshot,
  validDestSet,
  uiMode,
  lastMove,
  hoveredCell,
  userColor,
  rowRepresentatives,
  hoveredRowCellSet,
  isMyTurn,
  winner,
  overlayDismissed,
  onDismissOverlay,
  onCellClick,
  onCellHover,
}: YinshBoardSVGProps) {
  const myRing = userColor === 'WHITE' ? 'WHITE_RING' : 'BLACK_RING';

  return (
    <div className="relative flex items-center justify-center flex-1 min-w-0">
      <svg
        viewBox={BOARD_VIEWBOX}
        className="w-full h-full"
        style={{ maxHeight: 'calc(100vh - 2rem)' }}
        preserveAspectRatio="xMidYMid meet"
      >
        <BoardDefs />

        {/* Grid lines */}
        {GRID_LINES.map(([a, b], i) => {
          const pa = hexToPixel(a.q, a.r);
          const pb = hexToPixel(b.q, b.r);
          return (
            <line
              key={i}
              x1={pa.x} y1={pa.y}
              x2={pb.x} y2={pb.y}
              stroke="hsl(var(--wood-recess-edge))"
              strokeWidth={BOARD_LINE_WIDTH}
              opacity={0.5}
              vectorEffect="non-scaling-stroke"
            />
          );
        })}

        {/* Last move indicator - connection line */}
        {lastMove?.type === 'move_ring' && lastMove.from && lastMove.to && (() => {
          const fromPx = hexToPixel(lastMove.from.q, lastMove.from.r);
          const toPx = hexToPixel(lastMove.to.q, lastMove.to.r);
          return (
            <line
              x1={fromPx.x} y1={fromPx.y}
              x2={toPx.x} y2={toPx.y}
              stroke="hsl(var(--move-highlight))"
              strokeWidth={1.5}
              opacity={0.55}
              strokeDasharray="5 4"
              vectorEffect="non-scaling-stroke"
              markerEnd="url(#lastMoveArrow)"
            />
          );
        })()}

        {/* Last move indicator - previous position ghost */}
        {lastMove?.type === 'move_ring' && lastMove.from && (() => {
          const { x, y } = hexToPixel(lastMove.from.q, lastMove.from.r);
          return (
            <circle
              cx={x} cy={y} r={11 * PIECE_SCALE}
              fill="none"
              stroke="hsl(var(--move-highlight))"
              strokeWidth={2}
              strokeDasharray="4 3"
              opacity={0.7}
              vectorEffect="non-scaling-stroke"
            />
          );
        })()}

        {/* Last move indicator - new position glow */}
        {lastMove?.type === 'move_ring' && lastMove.to && (() => {
          const { x, y } = hexToPixel(lastMove.to.q, lastMove.to.r);
          return (
            <circle
              cx={x} cy={y} r={16 * PIECE_SCALE}
              fill="hsl(var(--move-highlight))"
              opacity={0.3}
            />
          );
        })()}

        {/* Last move indicator - place_ring glow */}
        {lastMove?.type === 'place_ring' && lastMove.to && (() => {
          const { x, y } = hexToPixel(lastMove.to.q, lastMove.to.r);
          return (
            <circle
              cx={x} cy={y} r={16 * PIECE_SCALE}
              fill="hsl(var(--move-highlight))"
              opacity={0.3}
            />
          );
        })()}

        {/* Cells */}
        {VALID_CELLS.map((cell) => {
          const key = cubeKey(cell);
          const { x, y } = hexToPixel(cell.q, cell.r);
          const content = snapshot.cells[key];
          const isRowRep = rowRepresentatives.has(key);
          const isHovRowCell = hoveredRowCellSet.has(key);
          const isValidDest = validDestSet.has(key);
          const isSelected =
            uiMode.type === 'ring_selected' && cubeKey(uiMode.from) === key;
          const isHovered = hoveredCell !== null && cubeKey(hoveredCell) === key;

          const isMyRingHoverable = isMyTurn && snapshot.phase === 'MAIN'
            && uiMode.type === 'idle' && content === myRing;
          const isRemovableRing = isMyTurn && snapshot.phase === 'REMOVE_RING' && content === myRing;
          const isSetupPlaceable = isMyTurn && snapshot.phase === 'SETUP' && !content;

          return (
            <g
              key={key}
              onClick={() => onCellClick(cell)}
              onMouseEnter={() => onCellHover(cell)}
              onMouseLeave={() => onCellHover(null)}
              style={{
                cursor: 'pointer',
                ...((isMyRingHoverable || isRemovableRing || isSetupPlaceable) && isHovered ? {
                  transform: `scale(1.08)`,
                  transformOrigin: `${x}px ${y}px`,
                  transition: 'transform 0.15s ease',
                } : {}),
              }}
            >
              {/* Transparent hit area */}
              <circle cx={x} cy={y} r={24} fill="transparent" />

              {/* Row hover highlight */}
              {isHovRowCell && (
                <circle cx={x} cy={y} r={15 * PIECE_SCALE} fill="hsl(var(--move-highlight))" opacity={0.3} />
              )}

              {/* Row representative marker */}
              {isRowRep && !isHovRowCell && (
                <circle cx={x} cy={y} r={15 * PIECE_SCALE} fill="none" stroke="hsl(var(--move-highlight))" strokeWidth={2} opacity={0.7} />
              )}

              {/* REMOVE_RING: highlight own rings that can be removed */}
              {isRemovableRing && (
                <circle
                  cx={x} cy={y} r={16 * PIECE_SCALE}
                  fill="none"
                  stroke="hsl(var(--move-highlight))"
                  strokeWidth={2}
                  opacity={0.7}
                  className="animate-[pulse_1.5s_ease-in-out_infinite]"
                />
              )}

              {/* REMOVE_RING: hover glow on removable ring */}
              {isHovered && isRemovableRing && (
                <circle cx={x} cy={y} r={16 * PIECE_SCALE} fill="hsl(var(--move-highlight))" opacity={0.15} />
              )}

              {/* Selection ring with pulse */}
              {isSelected && (
                <circle
                  cx={x} cy={y} r={16 * PIECE_SCALE}
                  fill="none"
                  stroke="hsl(var(--move-highlight))"
                  strokeWidth={2.5}
                  opacity={0.85}
                  className="animate-[pulse_1.5s_ease-in-out_infinite]"
                />
              )}

              {/* SETUP ghost ring preview */}
              {isHovered && isSetupPlaceable && (
                <>
                  <circle cx={x} cy={y} r={10 * PIECE_SCALE}
                    fill={userColor === 'WHITE' ? 'hsl(var(--white-player))' : 'hsl(var(--black-player))'}
                    opacity={0.12}
                  />
                  <circle cx={x} cy={y} r={11 * PIECE_SCALE}
                    fill="none"
                    stroke={userColor === 'WHITE' ? 'hsl(var(--white-player))' : 'hsl(var(--black-player))'}
                    strokeWidth={4 * PIECE_SCALE} opacity={0.5}
                  />
                </>
              )}

              {/* MAIN idle: highlight own ring on hover */}
              {isHovered && isMyRingHoverable && (
                <circle cx={x} cy={y} r={16 * PIECE_SCALE} fill="hsl(var(--move-highlight))" opacity={0.15} />
              )}

              {/* Valid destination dot */}
              {isValidDest && !content && (
                <circle cx={x} cy={y} r={6 * PIECE_SCALE} fill="hsl(var(--valid-move))" opacity={0.6} />
              )}

              {/* Ghost ring at hovered valid destination */}
              {isHovered && isValidDest && !content && (
                <circle cx={x} cy={y} r={11 * PIECE_SCALE}
                  fill="none"
                  stroke={userColor === 'WHITE' ? 'hsl(var(--white-player))' : 'hsl(var(--black-player))'}
                  strokeWidth={4 * PIECE_SCALE} opacity={0.4}
                />
              )}

              {/* Intersection dot */}
              {SHOW_INTERSECTION_DOTS && !content && (
                <circle cx={x} cy={y} r={INTERSECTION_DOT_SIZE} fill="hsl(var(--board-line))" opacity={0.5} />
              )}

              {/* Pieces */}
              {content === 'WHITE_RING'   && <Ring   x={x} y={y} color="WHITE" />}
              {content === 'BLACK_RING'   && <Ring   x={x} y={y} color="BLACK" />}
              {content === 'WHITE_MARKER' && <Marker x={x} y={y} color="WHITE" />}
              {content === 'BLACK_MARKER' && <Marker x={x} y={y} color="BLACK" />}
            </g>
          );
        })}
      </svg>

      {/* Game-over overlay */}
      {winner && !overlayDismissed && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 rounded-xl backdrop-blur-sm bg-black/50">
          <button
            onClick={onDismissOverlay}
            className="absolute top-3 right-3 p-1.5 rounded-lg text-white/70 hover:text-white hover:bg-white/10 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
          <a
            href="/home"
            className="px-4 py-2 rounded-lg text-sm font-medium bg-primary text-primary-foreground hover:opacity-90 transition-opacity"
          >
            Back to Home
          </a>
        </div>
      )}
    </div>
  );
}
