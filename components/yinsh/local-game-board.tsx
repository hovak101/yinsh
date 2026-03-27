'use client';

import React, { useRef, useState, useCallback, useMemo } from 'react';
import {
  YinshBoard,
  axialToCube,
  BoardSnapshot,
  CubeCoord,
  PlayerColor,
} from '@/lib/yinsh/YinshBoard';
import {
  cubeKey,
  coordToAxial,
  computeValidDestinations,
  rowCells,
  axialToNotation,
} from '@/lib/yinsh/board-geometry';
import { soundManager } from '@/lib/sounds';
import YinshBoardSVG, { UIMode, LastMove } from './yinsh-board-svg';
import GameSidePanel, { PlayerInfo, HistoryEntry } from './game-side-panel';

/**
 * A fully local (offline) game board that reuses the same rendering
 * as the multiplayer GameBoard but applies moves to a local YinshBoard
 * instance. Used for tutorials and demos.
 */
export default function LocalGameBoard({
  userColor = 'WHITE',
  players,
  initialBoard,
  sideContent,
}: {
  userColor?: PlayerColor;
  players?: { white: PlayerInfo; black: PlayerInfo };
  initialBoard?: YinshBoard;
  sideContent?: React.ReactNode;
}) {
  const boardRef = useRef<YinshBoard>(initialBoard ?? new YinshBoard());
  const [snapshot, setSnapshot] = useState<BoardSnapshot>(boardRef.current.getState());
  const [uiMode, setUiMode] = useState<UIMode>({ type: 'idle' });
  const [hoveredCell, setHoveredCell] = useState<CubeCoord | null>(null);
  const [lastMove, setLastMove] = useState<LastMove>(null);
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [snapshots, setSnapshots] = useState<BoardSnapshot[]>([]);
  const [snapshotLastMoves, setSnapshotLastMoves] = useState<LastMove[]>([]);
  const [viewingIndex, setViewingIndex] = useState<number | null>(null);
  const [overlayDismissed, setOverlayDismissed] = useState(false);
  const emptySnapshot = useMemo(() => new YinshBoard().getState(), []);

  const currentPlayer = snapshot.currentPlayer;

  function applyMove(action_type: string, coord_1: string, coord_2?: string) {
    const board = boardRef.current;
    const player = snapshot.currentPlayer;
    const [q1, r1] = coord_1.split(',').map(Number);
    const c1 = axialToCube({ q: q1, r: r1 });
    const c2 = coord_2
      ? (() => { const [q2, r2] = coord_2.split(',').map(Number); return axialToCube({ q: q2, r: r2 }); })()
      : null;

    // Play sound
    const soundMap: Record<string, 'place-ring' | 'move-ring' | 'remove-row' | 'remove-ring'> = {
      place_ring: 'place-ring',
      move_ring: 'move-ring',
      remove_row: 'remove-row',
      remove_ring: 'remove-ring',
    };
    soundManager.play(soundMap[action_type]);

    // Apply to local board
    switch (action_type) {
      case 'place_ring':  board.placeRing(c1, player); break;
      case 'move_ring':   if (c2) board.attemptMove(c1, c2, player); break;
      case 'remove_row':  if (c2) board.deleteRow(c1, c2, player); break;
      case 'remove_ring': board.removeRing(c1, player); break;
    }

    const newState = board.getState();
    setSnapshot(newState);
    setUiMode({ type: 'idle' });

    // Track last move
    if (action_type === 'move_ring' && c2) {
      setLastMove({ type: 'move_ring', from: c1, to: c2, player });
    } else if (action_type === 'place_ring') {
      setLastMove({ type: 'place_ring', to: c1, player });
    } else {
      setLastMove(null);
    }

    // History
    const n1 = axialToNotation(coord_1);
    const n2 = coord_2 ? axialToNotation(coord_2) : undefined;
    setHistory(prev => [...prev, { player, actionType: action_type, coord1: n1, coord2: n2 }]);

    const newLastMove: LastMove = action_type === 'move_ring' && c2
      ? { type: 'move_ring', from: c1, to: c2, player }
      : action_type === 'place_ring'
        ? { type: 'place_ring', to: c1, player }
        : null;
    setSnapshots(prev => [...prev, newState]);
    setSnapshotLastMoves(prev => [...prev, newLastMove]);
    setViewingIndex(null);

    if (newState.phase === 'FINISHED') {
      soundManager.play('game-over');
    }
  }

  const myRing = currentPlayer === 'WHITE' ? 'WHITE_RING' : 'BLACK_RING';

  // Always let the current player move (both sides playable)
  const isMyTurn = snapshot.phase !== 'FINISHED';

  const isViewingHistory = viewingIndex !== null;
  const displayedSnapshot = viewingIndex === -1
    ? emptySnapshot
    : isViewingHistory ? snapshots[viewingIndex] : snapshot;
  const displayedLastMove = viewingIndex === -1
    ? null
    : isViewingHistory ? snapshotLastMoves[viewingIndex] : lastMove;

  const validDests =
    uiMode.type === 'ring_selected' && !isViewingHistory
      ? computeValidDestinations(displayedSnapshot.cells, uiMode.from, currentPlayer)
      : [];
  const validDestSet = new Set(validDests.map(cubeKey));

  const rowRepresentatives = new Map<string, number>();
  if (displayedSnapshot.phase === 'REMOVE_ROW') {
    for (let i = 0; i < displayedSnapshot.rows.length; i++) {
      const cells = rowCells(displayedSnapshot.rows[i][0], displayedSnapshot.rows[i][1]);
      for (const idx of [2, 1, 3, 0, 4]) {
        const k = cubeKey(cells[idx]);
        if (!rowRepresentatives.has(k)) { rowRepresentatives.set(k, i); break; }
      }
    }
  }

  const hoveredRowCellSet = new Set<string>();
  if (hoveredCell) {
    const hovIdx = rowRepresentatives.get(cubeKey(hoveredCell));
    if (hovIdx !== undefined) {
      for (const c of rowCells(displayedSnapshot.rows[hovIdx][0], displayedSnapshot.rows[hovIdx][1])) {
        hoveredRowCellSet.add(cubeKey(c));
      }
    }
  }

  const winner =
    snapshot.phase === 'FINISHED'
      ? snapshot.score.white >= 3 ? 'White' : 'Black'
      : null;

  const handleCellClick = (cell: CubeCoord) => {
    if (isViewingHistory) return;
    if (snapshot.phase === 'FINISHED') return;

    const key = cubeKey(cell);
    const content = snapshot.cells[key];
    const myRingType = currentPlayer === 'WHITE' ? 'WHITE_RING' : 'BLACK_RING';

    if (snapshot.phase === 'SETUP') {
      if (!content) applyMove('place_ring', coordToAxial(cell));
      return;
    }

    if (snapshot.phase === 'MAIN') {
      if (uiMode.type === 'idle') {
        if (content === myRingType) {
          soundManager.play('select-ring');
          setUiMode({ type: 'ring_selected', from: cell });
        }
      } else {
        const fromKey = cubeKey(uiMode.from);
        if (fromKey === key) { setUiMode({ type: 'idle' }); return; }
        const dests = computeValidDestinations(snapshot.cells, uiMode.from, currentPlayer);
        if (dests.some(d => cubeKey(d) === key)) {
          applyMove('move_ring', coordToAxial(uiMode.from), coordToAxial(cell));
        } else if (content === myRingType) {
          soundManager.play('select-ring');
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
        applyMove('remove_row', coordToAxial(from), coordToAxial(to));
      }
      return;
    }

    if (snapshot.phase === 'REMOVE_RING') {
      if (content === myRingType) applyMove('remove_ring', coordToAxial(cell));
      return;
    }
  };

  const stepBack = useCallback(() => {
    if (viewingIndex === null) {
      setViewingIndex(snapshots.length - 1);
    } else if (viewingIndex > -1) {
      setViewingIndex(viewingIndex - 1);
    }
  }, [viewingIndex, snapshots.length]);

  const stepForward = useCallback(() => {
    if (viewingIndex === null) return;
    if (viewingIndex >= snapshots.length - 1) {
      setViewingIndex(null);
    } else {
      setViewingIndex(viewingIndex + 1);
    }
  }, [viewingIndex, snapshots.length]);

  const defaultPlayers: { white: PlayerInfo; black: PlayerInfo } = players ?? {
    white: { id: 'white', username: 'White' },
    black: { id: 'black', username: 'Black' },
  };

  return (
    <div className="fixed inset-0 z-50 wood-texture flex flex-col md:flex-row items-center md:items-center md:justify-start h-screen py-2 md:py-4">
      <svg className="absolute inset-0 w-full h-full pointer-events-none" preserveAspectRatio="none"
        style={{ mixBlendMode: 'soft-light', opacity: 0.5 }}>
        <filter id="localWoodGrain">
          <feTurbulence type="fractalNoise" baseFrequency="0.02 0.5" numOctaves={5} seed={2}
            stitchTiles="stitch" result="fine" />
          <feTurbulence type="fractalNoise" baseFrequency="0.005 0.04" numOctaves={3} seed={7}
            stitchTiles="stitch" result="broad" />
          <feBlend in="fine" in2="broad" mode="multiply" result="combined" />
          <feColorMatrix type="saturate" values="0" in="combined" />
        </filter>
        <rect width="100%" height="100%" filter="url(#localWoodGrain)" />
      </svg>
      <div className="order-2 md:order-first px-2 md:ml-4 w-full md:w-auto md:shrink-0 max-h-[40vh] md:max-h-none md:h-full self-stretch isolate">
        {sideContent ? (
          <div className="w-full md:w-72 shrink-0 rounded-xl border bg-card shadow-lg flex flex-col h-full">
            <div className="p-4 flex flex-col flex-1 min-h-0">
              {sideContent}
            </div>
          </div>
        ) : (
          <GameSidePanel
            players={defaultPlayers}
            snapshot={snapshot}
            userColor={currentPlayer}
            isMyTurn={isMyTurn && !isViewingHistory}
            winner={winner}
            onResign={() => {}}
            resignError={null}
            history={history}
            viewingIndex={viewingIndex}
            onHistoryClick={(index: number) => setViewingIndex(index)}
            onReturnToLive={() => setViewingIndex(null)}
            onStepBack={stepBack}
            onStepForward={stepForward}
            totalMoves={snapshots.length}
            isGameFinished={snapshot.phase === 'FINISHED'}
            gameStatus="in_progress"
          />
        )}
      </div>
      <div className="order-1 md:order-last flex-1 min-h-0 relative">
        {snapshot.phase !== 'SETUP' && snapshot.phase !== 'FINISHED' && (
          <div className="absolute top-2 left-1/2 -translate-x-1/2 z-10 px-3 py-1 rounded-full bg-black/50 backdrop-blur-sm text-xs font-medium"
            style={{ color: currentPlayer === 'WHITE' ? 'hsl(var(--white-player))' : 'hsl(var(--black-player))' }}>
            {currentPlayer === 'WHITE' ? 'White' : 'Black'}&apos;s turn
          </div>
        )}
        <YinshBoardSVG
          snapshot={displayedSnapshot}
          validDestSet={validDestSet}
          uiMode={uiMode}
          lastMove={displayedLastMove}
          hoveredCell={hoveredCell}
          userColor={currentPlayer}
          rowRepresentatives={rowRepresentatives}
          hoveredRowCellSet={hoveredRowCellSet}
          isMyTurn={isMyTurn && !isViewingHistory}
          winner={winner}
          overlayDismissed={overlayDismissed}
          onDismissOverlay={() => setOverlayDismissed(true)}
          onCellClick={handleCellClick}
          onCellHover={setHoveredCell}
        />
      </div>
    </div>
  );
}
