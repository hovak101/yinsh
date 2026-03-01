'use client';
import React, { useEffect, useRef, useState, useCallback } from 'react';
import { createClient } from '@/lib/supabase/client';
import {
  YinshBoard,
  axialToCube,
  cubeToAxial,
  BoardSnapshot,
  CubeCoord,
  PlayerColor,
} from '@/lib/yinsh/YinshBoard';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

type UIMode = { type: 'idle' } | { type: 'ring_selected'; from: CubeCoord };

const btnStyle = (bg: string): React.CSSProperties => ({
  background: bg,
  color: '#fff',
  border: 'none',
  borderRadius: 4,
  padding: '3px 10px',
  cursor: 'pointer',
  fontSize: 13,
});

// ---------------------------------------------------------------------------
// Coordinate math (pointy-top hex grid)
// ---------------------------------------------------------------------------

const HEX_SIZE = 44;
const SQRT3 = Math.sqrt(3);

function hexToPixel(q: number, r: number): { x: number; y: number } {
  return {
    x: HEX_SIZE * (SQRT3 * q + (SQRT3 / 2) * r),
    y: HEX_SIZE * 1.5 * r,
  };
}

function cubeKey(c: CubeCoord): string {
  return `${c.q},${c.r},${c.s}`;
}

function coordToAxial(c: CubeCoord): string {
  return `${cubeToAxial(c).q},${cubeToAxial(c).r}`;
}

// ---------------------------------------------------------------------------
// Board geometry (computed once at module level)
// ---------------------------------------------------------------------------

const VALID_CELLS = ((): CubeCoord[] => {
  const cells: CubeCoord[] = [];
  for (let q = -5; q <= 5; q++) {
    for (let r = -5; r <= 5; r++) {
      const s = -q - r;
      if (Math.abs(s) > 5) continue;
      const count5 =
        (Math.abs(q) === 5 ? 1 : 0) +
        (Math.abs(r) === 5 ? 1 : 0) +
        (Math.abs(s) === 5 ? 1 : 0);
      if (count5 < 2) cells.push({ q, r, s });
    }
  }
  return cells;
})();

const VALID_SET = new Set(VALID_CELLS.map(cubeKey));

const POS_DIRS: CubeCoord[] = [
  { q: 1, r: -1, s: 0 },
  { q: 1, r: 0, s: -1 },
  { q: 0, r: 1, s: -1 },
];

const GRID_LINES = ((): [CubeCoord, CubeCoord][] => {
  const lines: [CubeCoord, CubeCoord][] = [];
  for (const c of VALID_CELLS) {
    for (const d of POS_DIRS) {
      const n = { q: c.q + d.q, r: c.r + d.r, s: c.s + d.s };
      if (VALID_SET.has(cubeKey(n))) lines.push([c, n]);
    }
  }
  return lines;
})();

// ---------------------------------------------------------------------------
// Pure helpers
// ---------------------------------------------------------------------------

/** All 5 cells of a row from `from` to `to`. */
function rowCells(from: CubeCoord, to: CubeCoord): CubeCoord[] {
  const dq = to.q - from.q, dr = to.r - from.r, ds = to.s - from.s;
  const steps = Math.max(Math.abs(dq), Math.abs(dr), Math.abs(ds));
  const dirQ = dq / steps, dirR = dr / steps, dirS = ds / steps;
  const cells: CubeCoord[] = [];
  for (let i = 0; i <= steps; i++) {
    cells.push({ q: from.q + i * dirQ, r: from.r + i * dirR, s: from.s + i * dirS });
  }
  return cells;
}

/**
 * Compute legal ring-move destinations from `from` without mutating board state.
 * Replicates the path-walking logic of YinshBoard.attemptMove.
 */
function computeValidDestinations(
  cells: Record<string, string>,
  from: CubeCoord,
  player: PlayerColor,
): CubeCoord[] {
  const ringContent = player === 'WHITE' ? 'WHITE_RING' : 'BLACK_RING';
  const fromKey = cubeKey(from);
  if (cells[fromKey] !== ringContent) return [];

  const results: CubeCoord[] = [];

  for (const to of VALID_CELLS) {
    const toKey = cubeKey(to);
    if (fromKey === toKey) continue;
    if (cells[toKey]) continue; // destination occupied

    // Must be straight line (one of dq, dr, ds is zero)
    const dq = to.q - from.q, dr = to.r - from.r, ds = to.s - from.s;
    if (dq !== 0 && dr !== 0 && ds !== 0) continue;

    const steps = Math.max(Math.abs(dq), Math.abs(dr), Math.abs(ds));
    const dirQ = dq / steps, dirR = dr / steps, dirS = ds / steps;

    let blocked = false;
    let state: 'empty_before' | 'markers' = 'empty_before';
    let curQ = from.q + dirQ, curR = from.r + dirR, curS = from.s + dirS;

    while (curQ !== to.q || curR !== to.r || curS !== to.s) {
      const content = cells[`${curQ},${curR},${curS}`];
      if (content === 'WHITE_RING' || content === 'BLACK_RING') {
        blocked = true;
        break;
      }
      if (content === 'WHITE_MARKER' || content === 'BLACK_MARKER') {
        state = 'markers';
      } else {
        if (state === 'markers') {
          // First empty cell after marker run — ring must stop here, so `to` is invalid
          blocked = true;
          break;
        }
      }
      curQ += dirQ; curR += dirR; curS += dirS;
    }

    if (!blocked) results.push(to);
  }

  return results;
}

// ---------------------------------------------------------------------------
// SVG piece components
// ---------------------------------------------------------------------------

function Ring({ x, y, color }: { x: number; y: number; color: 'WHITE' | 'BLACK' }) {
  return (
    <circle
      cx={x} cy={y} r={15}
      fill="none"
      stroke={color === 'WHITE' ? '#f0ede8' : '#1a1a1a'}
      strokeWidth={5}
    />
  );
}

function Marker({ x, y, color }: { x: number; y: number; color: 'WHITE' | 'BLACK' }) {
  return (
    <circle
      cx={x} cy={y} r={13}
      fill={color === 'WHITE' ? '#f0ede8' : '#1a1a1a'}
      stroke={color === 'WHITE' ? '#ccc' : '#444'}
      strokeWidth={1}
      style={{ transition: 'fill 0.25s ease-in-out' }}
    />
  );
}

// ---------------------------------------------------------------------------
// Main component
// ---------------------------------------------------------------------------

export default function GameBoard({
  gameId,
  userColor,
}: {
  gameId: number;
  userColor: PlayerColor;
}) {
  const [snapshot, setSnapshot] = useState<BoardSnapshot | null>(null);
  const [uiMode, setUiMode] = useState<UIMode>({ type: 'idle' });
  const [hoveredCell, setHoveredCell] = useState<CubeCoord | null>(null);
  const [confirmResign, setConfirmResign] = useState(false);
  const [resignError, setResignError] = useState<string | null>(null);
  const boardRef = useRef<YinshBoard | null>(null);
  const submittingRef = useRef(false);

  const loadBoard = useCallback(async () => {
    const supabase = createClient();
    const { data } = await supabase
      .from('game_actions')
      .select('*')
      .eq('game_id', gameId)
      .order('sequence_number');

    const board = new YinshBoard();
    for (const row of data ?? []) {
      if (!row.coord_1) continue;
      const [q1, r1] = row.coord_1.split(',').map(Number);
      const c1 = axialToCube({ q: q1, r: r1 });
      const c2 = row.coord_2
        ? (() => { const [q2, r2] = row.coord_2!.split(',').map(Number); return axialToCube({ q: q2, r: r2 }); })()
        : null;
      const player = board.getState().currentPlayer;
      switch (row.action_type) {
        case 'place_ring':  board.placeRing(c1, player); break;
        case 'move_ring':   if (c2) board.attemptMove(c1, c2, player); break;
        case 'remove_row':  if (c2) board.deleteRow(c1, c2, player); break;
        case 'remove_ring': board.removeRing(c1, player); break;
      }
    }
    boardRef.current = board;
    setSnapshot(board.getState());
  }, [gameId]);

  useEffect(() => { loadBoard(); }, [loadBoard]);

  async function submitMove(action_type: string, coord_1: string, coord_2?: string) {
    if (!boardRef.current || !snapshot) return;

    const player = snapshot.currentPlayer;
    const [q1, r1] = coord_1.split(',').map(Number);
    const c1 = axialToCube({ q: q1, r: r1 });
    const c2 = coord_2
      ? (() => { const [q2, r2] = coord_2.split(',').map(Number); return axialToCube({ q: q2, r: r2 }); })()
      : null;

    // 1. Apply optimistically — instant UI update
    switch (action_type) {
      case 'place_ring':  boardRef.current.placeRing(c1, player); break;
      case 'move_ring':   if (c2) boardRef.current.attemptMove(c1, c2, player); break;
      case 'remove_row':  if (c2) boardRef.current.deleteRow(c1, c2, player); break;
      case 'remove_ring': boardRef.current.removeRing(c1, player); break;
    }
    setSnapshot(boardRef.current.getState());
    setUiMode({ type: 'idle' });

    // 2. Send to server
    submittingRef.current = true;
    const res = await fetch('/api/game/move', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ game_id: gameId, action_type, coord_1, coord_2 }),
    });
    submittingRef.current = false;

    // 3. On server rejection, reload authoritative state (rollback)
    if (!res.ok) await loadBoard();
  }

  async function resign() {
    setResignError(null);
    const res = await fetch('/api/game/resign', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ game_id: gameId }),
    });
    setConfirmResign(false);
    if (res.ok) {
      await loadBoard();
    } else {
      const body = await res.json().catch(() => ({}));
      setResignError(body.error ?? 'Resign failed — please try again.');
    }
  }

  useEffect(() => {
    const supabase = createClient();
    const channel = supabase
      .channel(`game-actions:${gameId}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'game_actions',
          filter: `game_id=eq.${gameId}`,
        },
        () => {
          if (!submittingRef.current) loadBoard();
        },
      )
      .subscribe();

    return () => { supabase.removeChannel(channel); };
  }, [gameId, loadBoard]);

  const currentPlayer = snapshot?.currentPlayer ?? null;
  const phase = snapshot?.phase ?? null;

  // Polling fallback — keeps opponent's view fresh every 3s
  useEffect(() => {
    if (!currentPlayer || phase === 'FINISHED') return;
    if (currentPlayer === userColor) return; // it's my turn, no need to poll
    const id = setInterval(() => {
      if (!submittingRef.current) loadBoard();
    }, 3000);
    return () => clearInterval(id);
  }, [currentPlayer, phase, userColor, loadBoard]);

  // ---------------------------------------------------------------------------
  // Render
  // ---------------------------------------------------------------------------

  if (!snapshot) {
    return (
      <div style={{ color: '#a08060', fontFamily: 'sans-serif', padding: 40 }}>
        Loading board…
      </div>
    );
  }

  const validDests =
    uiMode.type === 'ring_selected'
      ? computeValidDestinations(snapshot.cells, uiMode.from, userColor)
      : [];
  const validDestSet = new Set(validDests.map(cubeKey));

  // One representative cell per row (middle preferred; fall back outward to avoid collisions)
  const rowRepresentatives = new Map<string, number>(); // cubeKey → rowIndex
  if (snapshot.phase === 'REMOVE_ROW') {
    for (let i = 0; i < snapshot.rows.length; i++) {
      const cells = rowCells(snapshot.rows[i][0], snapshot.rows[i][1]);
      for (const idx of [2, 1, 3, 0, 4]) {
        const k = cubeKey(cells[idx]);
        if (!rowRepresentatives.has(k)) { rowRepresentatives.set(k, i); break; }
      }
    }
  }

  // Full cell set for the row whose representative is currently hovered
  const hoveredRowCellSet = new Set<string>();
  if (hoveredCell) {
    const hovIdx = rowRepresentatives.get(cubeKey(hoveredCell));
    if (hovIdx !== undefined) {
      for (const c of rowCells(snapshot.rows[hovIdx][0], snapshot.rows[hovIdx][1])) {
        hoveredRowCellSet.add(cubeKey(c));
      }
    }
  }

  const isMyTurn = snapshot.currentPlayer === userColor;
  const myRing = userColor === 'WHITE' ? 'WHITE_RING' : 'BLACK_RING';
  const winner =
    snapshot.phase === 'FINISHED'
      ? snapshot.score.white >= 3 ? 'White' : 'Black'
      : null;

  const handleCellClick = (cell: CubeCoord) => {
    if (snapshot.currentPlayer !== userColor) return;

    const key = cubeKey(cell);
    const content = snapshot.cells[key];

    if (snapshot.phase === 'SETUP') {
      if (!content) submitMove('place_ring', coordToAxial(cell));
      return;
    }

    if (snapshot.phase === 'MAIN') {
      if (uiMode.type === 'idle') {
        if (content === myRing) setUiMode({ type: 'ring_selected', from: cell });
      } else {
        const fromKey = cubeKey(uiMode.from);
        if (fromKey === key) { setUiMode({ type: 'idle' }); return; }
        const validDests = computeValidDestinations(snapshot.cells, uiMode.from, userColor);
        if (validDests.some(d => cubeKey(d) === key)) {
          submitMove('move_ring', coordToAxial(uiMode.from), coordToAxial(cell));
        } else if (content === myRing) {
          setUiMode({ type: 'ring_selected', from: cell });
        } else {
          setUiMode({ type: 'idle' });
        }
      }
      return;
    }

    if (snapshot.phase === 'REMOVE_ROW') {
      const rowIdx = rowRepresentatives.get(key);
      if (rowIdx !== undefined) {
        const [from, to] = snapshot.rows[rowIdx];
        submitMove('remove_row', coordToAxial(from), coordToAxial(to));
      }
      return;
    }

    if (snapshot.phase === 'REMOVE_RING') {
      if (content === myRing) submitMove('remove_ring', coordToAxial(cell));
      return;
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16 }}>
      {/* Score HUD */}
      <div
        style={{
          display: 'flex',
          gap: 32,
          color: '#a08060',
          fontFamily: 'sans-serif',
          fontSize: 16,
          background: '#1a1510',
          padding: '8px 24px',
          borderRadius: 8,
        }}
      >
        <span>White: {snapshot.score.white}/3</span>
        <span>{snapshot.phase}</span>
        <span>Black: {snapshot.score.black}/3</span>
      </div>

      {/* Turn indicator */}
      <div
        style={{
          color: isMyTurn ? '#f59e0b' : '#666',
          fontFamily: 'sans-serif',
          fontSize: 14,
        }}
      >
        {winner
          ? `Game Over — ${winner} wins!`
          : isMyTurn
            ? `Your turn (${userColor})`
            : `Opponent's turn (${snapshot.currentPlayer})`}
      </div>

      {/* Resign */}
      {!winner && (
        <div style={{ fontFamily: 'sans-serif', fontSize: 13, textAlign: 'center' }}>
          {confirmResign ? (
            <span>
              Resign?{' '}
              <button onClick={resign} style={btnStyle('#c0392b')}>Yes, resign</button>{' '}
              <button onClick={() => { setConfirmResign(false); setResignError(null); }} style={btnStyle('#555')}>Cancel</button>
            </span>
          ) : (
            <button onClick={() => setConfirmResign(true)} style={btnStyle('#555')}>Resign</button>
          )}
          {resignError && (
            <div style={{ color: '#e74c3c', marginTop: 4 }}>{resignError}</div>
          )}
        </div>
      )}

      {/* SVG board */}
      <div style={{ position: 'relative' }}>
        <svg
          viewBox="-420 -360 840 720"
          width={1050}
          height={900}
          style={{ borderRadius: 12 }}
        >
          {/* Grid lines */}
          {GRID_LINES.map(([a, b], i) => {
            const pa = hexToPixel(a.q, a.r);
            const pb = hexToPixel(b.q, b.r);
            return (
              <line
                key={i}
                x1={pa.x} y1={pa.y}
                x2={pb.x} y2={pb.y}
                stroke="#8b7355"
                strokeWidth={1}
              />
            );
          })}

          {/* Cells */}
          {VALID_CELLS.map((cell) => {
            const key = cubeKey(cell);
            const { x, y } = hexToPixel(cell.q, cell.r);
            const content = snapshot.cells[key];
            const isRowRep     = rowRepresentatives.has(key);
            const isHovRowCell = hoveredRowCellSet.has(key);
            const isValidDest  = validDestSet.has(key);
            const isSelected =
              uiMode.type === 'ring_selected' && cubeKey(uiMode.from) === key;
            const isHovered = hoveredCell !== null && cubeKey(hoveredCell) === key;

            return (
              <g
                key={key}
                onClick={() => handleCellClick(cell)}
                onMouseEnter={() => setHoveredCell(cell)}
                onMouseLeave={() => setHoveredCell(null)}
                style={{ cursor: 'pointer' }}
              >
                {/* 0. Transparent hit area */}
                <circle cx={x} cy={y} r={33} fill="transparent" />
                {/* 1a. Hovered-row preview — full row lights up when hovering its representative */}
                {isHovRowCell && (
                  <circle cx={x} cy={y} r={20} fill="rgba(251,191,36,0.35)" />
                )}
                {/* 1b. Representative marker — amber ring to show "click me to remove this row" */}
                {isRowRep && !isHovRowCell && (
                  <circle cx={x} cy={y} r={20} fill="none" stroke="#f59e0b" strokeWidth={2.5} opacity={0.8} />
                )}
                {/* 2. Selection ring */}
                {isSelected && (
                  <circle cx={x} cy={y} r={22} fill="none" stroke="#f59e0b" strokeWidth={3} />
                )}
                {/* 3. SETUP: ghost ring preview on empty hovered cell (my turn) */}
                {isHovered && isMyTurn && snapshot.phase === 'SETUP' && !content && (
                  <circle cx={x} cy={y} r={15}
                    fill="none"
                    stroke={userColor === 'WHITE' ? '#f0ede8' : '#1a1a1a'}
                    strokeWidth={5} opacity={0.45}
                  />
                )}
                {/* 4. MAIN idle: highlight my ring on hover */}
                {isHovered && isMyTurn && snapshot.phase === 'MAIN'
                  && uiMode.type === 'idle' && content === myRing && (
                  <circle cx={x} cy={y} r={22} fill="rgba(245,158,11,0.2)" />
                )}
                {/* 5. Valid-destination dot */}
                {isValidDest && !content && (
                  <circle cx={x} cy={y} r={8} fill="#f59e0b" opacity={0.7} />
                )}
                {/* 6. MAIN ring_selected: ghost ring at hovered valid destination */}
                {isHovered && isValidDest && !content && (
                  <circle cx={x} cy={y} r={15}
                    fill="none"
                    stroke={userColor === 'WHITE' ? '#f0ede8' : '#1a1a1a'}
                    strokeWidth={5} opacity={0.45}
                  />
                )}
                {/* 7. Intersection dot — only when empty */}
                {!content && (
                  <circle cx={x} cy={y} r={3} fill="#a08060" />
                )}
                {/* 8. Pieces */}
                {content === 'WHITE_RING'   && <Ring   x={x} y={y} color="WHITE" />}
                {content === 'BLACK_RING'   && <Ring   x={x} y={y} color="BLACK" />}
                {content === 'WHITE_MARKER' && <Marker x={x} y={y} color="WHITE" />}
                {content === 'BLACK_MARKER' && <Marker x={x} y={y} color="BLACK" />}
              </g>
            );
          })}
        </svg>

        {/* Game-over overlay */}
        {winner && (
          <div
            style={{
              position: 'absolute',
              inset: 0,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              background: 'rgba(0,0,0,0.7)',
              borderRadius: 12,
              color: '#f59e0b',
              fontSize: 36,
              fontWeight: 'bold',
              fontFamily: 'sans-serif',
            }}
          >
            {winner} Wins!
          </div>
        )}
      </div>
    </div>
  );
}
