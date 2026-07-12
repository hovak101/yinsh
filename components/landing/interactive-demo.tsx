'use client';

import React, { useState, useMemo, useCallback } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import YinshBoardSVG from '@/components/yinsh/yinsh-board-svg';
import { YinshBoard, axialToCube } from '@/lib/yinsh/YinshBoard';
import { computeValidDestinations, cubeKey, coordToAxial } from '@/lib/yinsh/board-geometry';
import type { BoardSnapshot, CubeCoord, CellContent } from '@/lib/yinsh/YinshBoard';
import type { UIMode, LastMove } from '@/components/yinsh/yinsh-board-svg';

function c(q: number, r: number): CubeCoord {
  return { q, r, s: -q - r };
}

// --- Step 1: Place a ring ---
function useStep1() {
  const [placed, setPlaced] = useState(false);
  const board = useMemo(() => new YinshBoard(), []);
  const [snapshot, setSnapshot] = useState<BoardSnapshot>(board.getState());
  const [lastMove, setLastMove] = useState<LastMove>(null);

  const handleClick = useCallback((cell: CubeCoord) => {
    if (placed) return;
    const key = cubeKey(cell);
    if (snapshot.cells[key]) return;
    board.placeRing(cell, 'WHITE');
    setSnapshot(board.getState());
    setLastMove({ type: 'place_ring', to: cell, player: 'WHITE' });
    setPlaced(true);
  }, [placed, snapshot, board]);

  return { snapshot, lastMove, handleClick, placed };
}

// --- Step 2: Move a ring (pre-placed rings, move one) ---
function useStep2() {
  const [board] = useState(() => {
    const b = new YinshBoard();
    const positions: [number, number][] = [
      [0, -2], [1, -3],
      [-2, 0], [3, -1],
      [2, -1], [-1, 3],
      [-3, 1], [0, 3],
      [3, -3], [-3, 3],
    ];
    for (const [q, r] of positions) {
      b.placeRing(c(q, r), b.getState().currentPlayer);
    }
    return b;
  });

  const [snapshot, setSnapshot] = useState<BoardSnapshot>(board.getState());
  const [uiMode, setUiMode] = useState<UIMode>({ type: 'idle' });
  const [lastMove, setLastMove] = useState<LastMove>(null);
  const [moved, setMoved] = useState(false);

  const validDests = useMemo(() => {
    if (uiMode.type !== 'ring_selected') return [];
    return computeValidDestinations(snapshot.cells, uiMode.from, 'WHITE');
  }, [uiMode, snapshot]);

  const validDestSet = useMemo(() => new Set(validDests.map(cubeKey)), [validDests]);

  const handleClick = useCallback((cell: CubeCoord) => {
    if (moved) return;
    const key = cubeKey(cell);
    const content = snapshot.cells[key];

    if (uiMode.type === 'idle') {
      if (content === 'WHITE_RING') {
        setUiMode({ type: 'ring_selected', from: cell });
      }
    } else {
      if (cubeKey(uiMode.from) === key) {
        setUiMode({ type: 'idle' });
        return;
      }
      const dests = computeValidDestinations(snapshot.cells, uiMode.from, 'WHITE');
      if (dests.some(d => cubeKey(d) === key)) {
        board.attemptMove(uiMode.from, cell, 'WHITE');
        setSnapshot(board.getState());
        setLastMove({ type: 'move_ring', from: uiMode.from, to: cell, player: 'WHITE' });
        setUiMode({ type: 'idle' });
        setMoved(true);
      } else if (content === 'WHITE_RING') {
        setUiMode({ type: 'ring_selected', from: cell });
      } else {
        setUiMode({ type: 'idle' });
      }
    }
  }, [moved, snapshot, uiMode, board]);

  return { snapshot, uiMode, lastMove, validDestSet, handleClick, moved };
}

// --- Step 3: Score (pre-set board with 4 in a row, move ring to complete 5th) ---
function useStep3() {
  const [board] = useState(() => {
    const b = new YinshBoard();
    // Place rings: White along q=0, Black on edges
    const ringPos: [number, number][] = [
      [0, -4], [4, -4],
      [0, 4],  [4, 0],
      [-4, 0], [-4, 4],
      [-4, 2], [4, -2],
      [2, -4], [-2, 4],
    ];
    for (const [q, r] of ringPos) {
      b.placeRing(c(q, r), b.getState().currentPlayer);
    }
    // Build 4 White markers in a column along q=0: at r=-4, -3, -2, -1
    // Each White move advances the ring one step, leaving a marker behind
    b.attemptMove(c(0, -4), c(0, -3), 'WHITE');   // marker at (0,-4)
    b.attemptMove(c(4, -4), c(3, -4), 'BLACK');
    b.attemptMove(c(0, -3), c(0, -2), 'WHITE');   // marker at (0,-3)
    b.attemptMove(c(4, 0), c(3, 0), 'BLACK');
    b.attemptMove(c(0, -2), c(0, -1), 'WHITE');   // marker at (0,-2)
    b.attemptMove(c(4, -2), c(3, -2), 'BLACK');
    b.attemptMove(c(0, -1), c(0, 0), 'WHITE');    // marker at (0,-1), ring at (0,0)
    b.attemptMove(c(-4, 4), c(-3, 4), 'BLACK');
    // State: 4 White markers at (0,-4), (0,-3), (0,-2), (0,-1)
    // White ring at (0,0). It's White's turn.
    // User moves ring from (0,0) to (0,1+) -> marker at (0,0) completes 5-in-a-row!
    return b;
  });

  const [snapshot, setSnapshot] = useState<BoardSnapshot>(board.getState());
  const [uiMode, setUiMode] = useState<UIMode>({ type: 'idle' });
  const [lastMove, setLastMove] = useState<LastMove>(null);
  const [scored, setScored] = useState(false);

  const validDests = useMemo(() => {
    if (uiMode.type !== 'ring_selected') return [];
    return computeValidDestinations(snapshot.cells, uiMode.from, 'WHITE');
  }, [uiMode, snapshot]);

  const validDestSet = useMemo(() => new Set(validDests.map(cubeKey)), [validDests]);

  const handleClick = useCallback((cell: CubeCoord) => {
    if (scored) return;
    const key = cubeKey(cell);
    const content = snapshot.cells[key];
    const phase = snapshot.phase;

    if (phase === 'MAIN') {
      if (uiMode.type === 'idle') {
        if (content === 'WHITE_RING') {
          setUiMode({ type: 'ring_selected', from: cell });
        }
      } else {
        if (cubeKey(uiMode.from) === key) {
          setUiMode({ type: 'idle' });
          return;
        }
        const dests = computeValidDestinations(snapshot.cells, uiMode.from, 'WHITE');
        if (dests.some(d => cubeKey(d) === key)) {
          board.attemptMove(uiMode.from, cell, 'WHITE');
          setSnapshot(board.getState());
          setLastMove({ type: 'move_ring', from: uiMode.from, to: cell, player: 'WHITE' });
          setUiMode({ type: 'idle' });
        } else if (content === 'WHITE_RING') {
          setUiMode({ type: 'ring_selected', from: cell });
        } else {
          setUiMode({ type: 'idle' });
        }
      }
    } else if (phase === 'REMOVE_ROW') {
      const rows = snapshot.rows;
      if (rows.length > 0) {
        board.deleteRow(rows[0][0], rows[0][1], 'WHITE');
        setSnapshot(board.getState());
      }
    } else if (phase === 'REMOVE_RING') {
      if (content === 'WHITE_RING') {
        board.removeRing(cell, 'WHITE');
        setSnapshot(board.getState());
        setScored(true);
      }
    }
  }, [scored, snapshot, uiMode, board]);

  return { snapshot, uiMode, lastMove, validDestSet, handleClick, scored };
}

const STEP_INFO = [
  {
    title: '1. Place',
    instruction: 'Tap any intersection to place a ring.',
    done: 'Ring placed! Rings are your main pieces.',
  },
  {
    title: '2. Move',
    instruction: 'Tap a white ring, then tap where to move it. It leaves a marker behind.',
    done: 'Moved! The marker left behind is key to scoring.',
  },
  {
    title: '3. Score',
    instruction: 'Tap the ring in the center, then move it down to complete 5 in a row.',
    done: 'You scored! Get 3 points to win the game.',
  },
];

export default function InteractiveDemo() {
  const [stepIndex, setStepIndex] = useState(0);
  const [hoveredCell, setHoveredCell] = useState<CubeCoord | null>(null);

  const step1 = useStep1();
  const step2 = useStep2();
  const step3 = useStep3();

  const steps = [step1, step2, step3];
  const current = steps[stepIndex];
  const info = STEP_INFO[stepIndex];

  const isDone = stepIndex === 0 ? step1.placed
    : stepIndex === 1 ? step2.moved
    : step3.scored;

  // Common board props
  const boardProps = {
    hoveredCell,
    userColor: 'WHITE' as const,
    rowRepresentatives: new Map<string, number>(),
    hoveredRowCellSet: new Set<string>(),
    isMyTurn: !isDone,
    winner: null,
    overlayDismissed: true,
    onDismissOverlay: () => {},
    onCellHover: setHoveredCell,
  };

  return (
    <div className="flex flex-col items-center gap-6">
      {/* Step tabs */}
      <div className="flex gap-2">
        {STEP_INFO.map((s, i) => (
          <button
            key={i}
            onClick={() => setStepIndex(i)}
            className={`px-4 py-1.5 rounded-full text-sm font-medium transition-colors ${
              i === stepIndex
                ? 'bg-white/15 text-white'
                : 'text-white/50 hover:text-white/70'
            }`}
          >
            {s.title}
          </button>
        ))}
      </div>

      {/* Instruction */}
      <div className="h-12 flex items-center justify-center max-w-sm w-full">
        <p className="text-sm text-white/70 text-center">
          {isDone ? info.done : info.instruction}
        </p>
      </div>

      {/* Board */}
      <div className="w-full max-w-sm aspect-square">
        {stepIndex === 0 && (
          <YinshBoardSVG
            snapshot={step1.snapshot}
            validDestSet={new Set()}
            uiMode={{ type: 'idle' }}
            lastMove={step1.lastMove}
            onCellClick={step1.handleClick}
            {...boardProps}
          />
        )}
        {stepIndex === 1 && (
          <YinshBoardSVG
            snapshot={step2.snapshot}
            validDestSet={step2.validDestSet}
            uiMode={step2.uiMode}
            lastMove={step2.lastMove}
            onCellClick={step2.handleClick}
            {...boardProps}
          />
        )}
        {stepIndex === 2 && (
          <YinshBoardSVG
            snapshot={step3.snapshot}
            validDestSet={step3.validDestSet}
            uiMode={step3.uiMode}
            lastMove={step3.lastMove}
            onCellClick={step3.handleClick}
            {...boardProps}
          />
        )}
      </div>

      {/* Next step button when done */}
      {isDone && stepIndex < 2 && (
        <Button
          variant="outline"
          size="sm"
          className="rounded-full border-white/20 text-white/80 hover:bg-white/10"
          onClick={() => setStepIndex(stepIndex + 1)}
        >
          Next Step <ChevronRight className="h-3.5 w-3.5 ml-1" />
        </Button>
      )}
    </div>
  );
}
