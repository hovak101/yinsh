'use client';
import React, { useEffect, useRef, useState, useCallback, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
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
  cubeToNotation,
  axialToNotation,
} from '@/lib/yinsh/board-geometry';
import { soundManager } from '@/lib/sounds';
import YinshBoardSVG, { UIMode, LastMove } from './yinsh-board-svg';
import GameSidePanel, { PlayerInfo, HistoryEntry } from './game-side-panel';

export default function GameBoard({
  gameId,
  userColor,
  players,
  initialGameStatus = 'in_progress',
  gameCreatedAt,
  creatorId,
}: {
  gameId: number;
  userColor: PlayerColor;
  players: { white: PlayerInfo; black: PlayerInfo };
  initialGameStatus?: string;
  gameCreatedAt?: string;
  creatorId?: string;
}) {
  const [snapshot, setSnapshot] = useState<BoardSnapshot | null>(null);
  const [uiMode, setUiMode] = useState<UIMode>({ type: 'idle' });
  const [hoveredCell, setHoveredCell] = useState<CubeCoord | null>(null);
  const [lastMove, setLastMove] = useState<LastMove>(null);
  const [resignError, setResignError] = useState<string | null>(null);
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [dbGameOver, setDbGameOver] = useState<{ winnerId: string } | null>(null);
  const [overlayDismissed, setOverlayDismissed] = useState(false);
  const [snapshots, setSnapshots] = useState<BoardSnapshot[]>([]);
  const [snapshotLastMoves, setSnapshotLastMoves] = useState<LastMove[]>([]);
  const [viewingIndex, setViewingIndex] = useState<number | null>(null);
  const [gameStatus, setGameStatus] = useState(initialGameStatus);
  const [timeRemaining, setTimeRemaining] = useState<number | null>(null);
  const boardRef = useRef<YinshBoard | null>(null);
  const submittingRef = useRef(false);
  const startingRef = useRef(false);
  const gameStatusRef = useRef(initialGameStatus);
  const emptySnapshot = useMemo(() => new YinshBoard().getState(), []);
  const router = useRouter();
  const myId = userColor === 'WHITE' ? players.white.id : players.black.id;

  const loadBoard = useCallback(async () => {
    const supabase = createClient();
    const [{ data }, { data: gameRecord }] = await Promise.all([
      supabase.from('game_actions').select('*').eq('game_id', gameId).order('sequence_number'),
      supabase.from('games').select('status, winner_id').eq('id', gameId).single(),
    ]);

    const board = new YinshBoard();
    let lastAction: LastMove = null;
    const builtHistory: HistoryEntry[] = [];
    const builtSnapshots: BoardSnapshot[] = [];
    const builtLastMoves: LastMove[] = [];

    for (const row of data ?? []) {
      if (!row.coord_1) continue;
      const [q1, r1] = row.coord_1.split(',').map(Number);
      const c1 = axialToCube({ q: q1, r: r1 });
      const c2 = row.coord_2
        ? (() => { const [q2, r2] = row.coord_2!.split(',').map(Number); return axialToCube({ q: q2, r: r2 }); })()
        : null;
      const player = board.getState().currentPlayer;
      const n1 = axialToNotation(row.coord_1);
      const n2 = row.coord_2 ? axialToNotation(row.coord_2) : undefined;
      switch (row.action_type) {
        case 'place_ring':
          board.placeRing(c1, player);
          lastAction = { type: 'place_ring', to: c1, player };
          builtHistory.push({ player, actionType: 'place_ring', coord1: n1 });
          break;
        case 'move_ring':
          if (c2) {
            board.attemptMove(c1, c2, player);
            lastAction = { type: 'move_ring', from: c1, to: c2, player };
            builtHistory.push({ player, actionType: 'move_ring', coord1: n1, coord2: n2 });
          }
          break;
        case 'remove_row':
          if (c2) {
            board.deleteRow(c1, c2, player);
            lastAction = { type: 'remove_row', from: c1, to: c2, player };
            builtHistory.push({ player, actionType: 'remove_row', coord1: n1, coord2: n2 });
          }
          break;
        case 'remove_ring':
          board.removeRing(c1, player);
          lastAction = { type: 'remove_ring', from: c1, player };
          builtHistory.push({ player, actionType: 'remove_ring', coord1: n1 });
          break;
      }
      builtSnapshots.push(board.getState());
      builtLastMoves.push(lastAction);
    }
    boardRef.current = board;
    setSnapshot(board.getState());
    setLastMove(lastAction);
    setHistory(builtHistory);
    setSnapshots(builtSnapshots);
    setSnapshotLastMoves(builtLastMoves);

    // Track game status
    if (gameRecord?.status) {
      setGameStatus(gameRecord.status);
    }

    if (gameRecord?.status === 'finished') {
      // Preserve review position if user is already browsing; start at beginning on initial load
      setViewingIndex(prev => prev !== null ? prev : 0);
    } else {
      // Live games: always jump to latest state
      setViewingIndex(null);
    }

    // Track DB-level game completion (handles resign + server-confirmed wins)
    if (gameRecord?.status === 'finished' && gameRecord.winner_id) {
      setDbGameOver({ winnerId: gameRecord.winner_id });
      setOverlayDismissed(true);
    }
  }, [gameId]);

  useEffect(() => { loadBoard(); }, [loadBoard]);

  // Keep ref in sync for cleanup closures
  useEffect(() => { gameStatusRef.current = gameStatus; }, [gameStatus]);

  // 5-minute countdown timer for waiting games
  useEffect(() => {
    if (gameStatus !== 'waiting_for_opponent' || !gameCreatedAt) return;

    const createdTime = new Date(gameCreatedAt).getTime();
    const expiresAt = createdTime + 5 * 60 * 1000;

    const updateRemaining = () => {
      const left = expiresAt - Date.now();
      setTimeRemaining(Math.max(0, left));
      return left;
    };

    const left = updateRemaining();
    if (left <= 0) {
      fetch('/api/game/cancel', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ game_id: gameId }),
      }).then(() => router.push('/home'));
      return;
    }

    const intervalId = setInterval(() => {
      if (updateRemaining() <= 0) clearInterval(intervalId);
    }, 1000);

    const timeoutId = setTimeout(() => {
      fetch('/api/game/cancel', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ game_id: gameId }),
      }).then(() => router.push('/home'));
    }, left);

    return () => {
      clearInterval(intervalId);
      clearTimeout(timeoutId);
    };
  }, [gameStatus, gameCreatedAt, gameId, router]);

  // Cancel waiting game on component unmount (SPA navigation away)
  useEffect(() => {
    if (!creatorId || myId !== creatorId) return;

    return () => {
      if (gameStatusRef.current !== 'waiting_for_opponent') return;
      const data = new URLSearchParams({ game_id: String(gameId) });
      navigator.sendBeacon('/api/game/cancel', data);
    };
  }, [gameId, myId, creatorId]);

  // Cancel waiting game on tab close
  useEffect(() => {
    if (gameStatus !== 'waiting_for_opponent') return;
    if (!creatorId || myId !== creatorId) return;

    const handleBeforeUnload = () => {
      const data = new URLSearchParams({ game_id: String(gameId) });
      navigator.sendBeacon('/api/game/cancel', data);
    };

    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [gameStatus, gameId, myId, creatorId]);

  async function submitMove(action_type: string, coord_1: string, coord_2?: string) {
    if (!boardRef.current || !snapshot) return;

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

    // Apply optimistically
    switch (action_type) {
      case 'place_ring':  boardRef.current.placeRing(c1, player); break;
      case 'move_ring':   if (c2) boardRef.current.attemptMove(c1, c2, player); break;
      case 'remove_row':  if (c2) boardRef.current.deleteRow(c1, c2, player); break;
      case 'remove_ring': boardRef.current.removeRing(c1, player); break;
    }
    setSnapshot(boardRef.current.getState());
    setUiMode({ type: 'idle' });

    // Track last move
    if (action_type === 'move_ring' && c2) {
      setLastMove({ type: 'move_ring', from: c1, to: c2, player });
    } else if (action_type === 'place_ring') {
      setLastMove({ type: 'place_ring', to: c1, player });
    } else {
      setLastMove(null);
    }

    // Append to history and snapshots
    const n1 = axialToNotation(coord_1);
    const n2 = coord_2 ? axialToNotation(coord_2) : undefined;
    setHistory(prev => [...prev, { player, actionType: action_type, coord1: n1, coord2: n2 }]);
    const newSnapshot = boardRef.current.getState();
    const newLastMove: LastMove = action_type === 'move_ring' && c2
      ? { type: 'move_ring', from: c1, to: c2, player }
      : action_type === 'place_ring'
        ? { type: 'place_ring', to: c1, player }
        : null;
    setSnapshots(prev => [...prev, newSnapshot]);
    setSnapshotLastMoves(prev => [...prev, newLastMove]);
    setViewingIndex(null);

    // Check game over
    const state = boardRef.current.getState();
    if (state.phase === 'FINISHED') {
      soundManager.play('game-over');
    }

    // Send to server
    submittingRef.current = true;
    const res = await fetch('/api/game/move', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ game_id: gameId, action_type, coord_1, coord_2 }),
    });
    // Delay clearing the guard so realtime events for this action are filtered out
    setTimeout(() => { submittingRef.current = false; }, 500);

    if (!res.ok) {
      submittingRef.current = false;
      await loadBoard();
    }
  }

  async function cancelGame() {
    await fetch('/api/game/cancel', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ game_id: gameId }),
    });
    router.push('/home');
  }

  async function resign() {
    setResignError(null);
    const res = await fetch('/api/game/resign', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ game_id: gameId }),
    });
    if (res.ok) {
      const opponentId = userColor === 'WHITE' ? players.black.id : players.white.id;
      setDbGameOver({ winnerId: opponentId });
      soundManager.play('game-over');
    } else {
      const body = await res.json().catch(() => ({}));
      setResignError(body.error ?? 'Resign failed — please try again.');
    }
  }

  // Realtime subscription (game_actions inserts + games table updates)
  useEffect(() => {
    const supabase = createClient();
    const channel = supabase
      .channel(`game:${gameId}`)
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
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'games',
          filter: `id=eq.${gameId}`,
        },
        () => {
          loadBoard();
        },
      )
      .subscribe();

    return () => { supabase.removeChannel(channel); };
  }, [gameId, loadBoard]);

  // Presence tracking: detect when both players are on the game page
  useEffect(() => {
    // Only track presence when game hasn't started yet
    if (gameStatus !== 'waiting_for_opponent') return;

    const supabase = createClient();
    const myId = userColor === 'WHITE' ? players.white.id : players.black.id;
    const opponentId = userColor === 'WHITE' ? players.black.id : players.white.id;

    const channel = supabase.channel(`game-presence:${gameId}`, {
      config: { presence: { key: myId } },
    });

    channel.on('presence', { event: 'sync' }, () => {
      const state = channel.presenceState();
      const presentIds = Object.keys(state);
      const bothPresent = presentIds.includes(myId) && presentIds.includes(opponentId);

      if (bothPresent && !startingRef.current) {
        startingRef.current = true;
        fetch('/api/game/start', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ game_id: gameId }),
        }).then(res => {
          if (res.ok) {
            setGameStatus('in_progress');
          }
          startingRef.current = false;
        }).catch(() => {
          startingRef.current = false;
        });
      }
    });

    channel.subscribe(async (status) => {
      if (status === 'SUBSCRIBED') {
        await channel.track({ user_id: myId, online_at: new Date().toISOString() });
      }
    });

    return () => { supabase.removeChannel(channel); };
  }, [gameId, gameStatus, userColor, players.white.id, players.black.id]);

  const currentPlayer = snapshot?.currentPlayer ?? null;
  const phase = snapshot?.phase ?? null;

  // Polling fallback
  useEffect(() => {
    if (!currentPlayer || phase === 'FINISHED') return;
    if (currentPlayer === userColor) return;
    const id = setInterval(() => {
      if (!submittingRef.current) loadBoard();
    }, 3000);
    return () => clearInterval(id);
  }, [currentPlayer, phase, userColor, loadBoard]);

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

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') stepBack();
      if (e.key === 'ArrowRight') stepForward();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [stepBack, stepForward]);

  // Loading state
  if (!snapshot) {
    return (
      <div className="fixed inset-0 z-50 wood-texture flex items-center justify-center h-screen">
        {/* Procedural wood grain — scoped via isolate */}
        <svg className="absolute inset-0 w-full h-full pointer-events-none" preserveAspectRatio="none"
          style={{ mixBlendMode: 'soft-light', opacity: 0.5 }}>
          <filter id="woodGrainLoading">
            <feTurbulence type="fractalNoise" baseFrequency="0.02 0.5" numOctaves={5} seed={2}
              stitchTiles="stitch" result="fine" />
            <feTurbulence type="fractalNoise" baseFrequency="0.005 0.04" numOctaves={3} seed={7}
              stitchTiles="stitch" result="broad" />
            <feBlend in="fine" in2="broad" mode="multiply" result="combined" />
            <feColorMatrix type="saturate" values="0" in="combined" />
          </filter>
          <rect width="100%" height="100%" filter="url(#woodGrainLoading)" />
        </svg>
        <div className="text-muted-foreground animate-pulse">Loading board...</div>
      </div>
    );
  }

  // Cancelled state
  if (gameStatus === 'cancelled') {
    return (
      <div className="fixed inset-0 z-50 wood-texture flex items-center justify-center h-screen">
        <svg className="absolute inset-0 w-full h-full pointer-events-none" preserveAspectRatio="none"
          style={{ mixBlendMode: 'soft-light', opacity: 0.5 }}>
          <filter id="woodGrainCancelled">
            <feTurbulence type="fractalNoise" baseFrequency="0.02 0.5" numOctaves={5} seed={2}
              stitchTiles="stitch" result="fine" />
            <feTurbulence type="fractalNoise" baseFrequency="0.005 0.04" numOctaves={3} seed={7}
              stitchTiles="stitch" result="broad" />
            <feBlend in="fine" in2="broad" mode="multiply" result="combined" />
            <feColorMatrix type="saturate" values="0" in="combined" />
          </filter>
          <rect width="100%" height="100%" filter="url(#woodGrainCancelled)" />
        </svg>
        <div className="bg-card rounded-2xl p-8 text-center shadow-lg z-10">
          <p className="text-muted-foreground mb-4">This game has been cancelled.</p>
          <a href="/home" className="inline-flex items-center justify-center rounded-full bg-primary text-primary-foreground px-6 py-2 text-sm font-medium hover:bg-primary/90 transition-colors">
            Back to Home
          </a>
        </div>
      </div>
    );
  }

  // History time-travel: derive displayed state
  const isViewingHistory = viewingIndex !== null;
  const displayedSnapshot = viewingIndex === -1
    ? emptySnapshot
    : isViewingHistory ? snapshots[viewingIndex] : snapshot;
  const displayedLastMove = viewingIndex === -1
    ? null
    : isViewingHistory ? snapshotLastMoves[viewingIndex] : lastMove;
  const gameStarted = gameStatus === 'in_progress' || gameStatus === 'finished';
  const effectiveIsMyTurn = isViewingHistory ? false : (gameStarted && snapshot.currentPlayer === userColor);

  // Computed values (use displayedSnapshot for rendering)
  const validDests =
    uiMode.type === 'ring_selected' && !isViewingHistory
      ? computeValidDestinations(displayedSnapshot.cells, uiMode.from, userColor)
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

  const isMyTurn = effectiveIsMyTurn;
  const myRing = userColor === 'WHITE' ? 'WHITE_RING' : 'BLACK_RING';
  const winner =
    snapshot.phase === 'FINISHED'
      ? snapshot.score.white >= 3 ? 'White' : 'Black'
      : dbGameOver
        ? (dbGameOver.winnerId === players.white.id ? 'White' : 'Black')
        : null;

  const handleCellClick = (cell: CubeCoord) => {
    if (isViewingHistory) return;
    if (!gameStarted) return;
    if (snapshot.currentPlayer !== userColor) return;

    const key = cubeKey(cell);
    const content = snapshot.cells[key];

    if (snapshot.phase === 'SETUP') {
      if (!content) submitMove('place_ring', coordToAxial(cell));
      return;
    }

    if (snapshot.phase === 'MAIN') {
      if (uiMode.type === 'idle') {
        if (content === myRing) {
          soundManager.play('select-ring');
          setUiMode({ type: 'ring_selected', from: cell });
        }
      } else {
        const fromKey = cubeKey(uiMode.from);
        if (fromKey === key) { setUiMode({ type: 'idle' }); return; }
        const dests = computeValidDestinations(snapshot.cells, uiMode.from, userColor);
        if (dests.some(d => cubeKey(d) === key)) {
          submitMove('move_ring', coordToAxial(uiMode.from), coordToAxial(cell));
        } else if (content === myRing) {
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
    <div className="fixed inset-0 z-50 wood-texture flex flex-col md:flex-row items-center md:items-center md:justify-start h-screen py-2 md:py-4">
      {/* Procedural wood grain — full viewport */}
      <svg className="absolute inset-0 w-full h-full pointer-events-none" preserveAspectRatio="none"
        style={{ mixBlendMode: 'soft-light', opacity: 0.5 }}>
        <filter id="woodGrain">
          <feTurbulence type="fractalNoise" baseFrequency="0.02 0.5" numOctaves={5} seed={2}
            stitchTiles="stitch" result="fine" />
          <feTurbulence type="fractalNoise" baseFrequency="0.005 0.04" numOctaves={3} seed={7}
            stitchTiles="stitch" result="broad" />
          <feBlend in="fine" in2="broad" mode="multiply" result="combined" />
          <feColorMatrix type="saturate" values="0" in="combined" />
        </filter>
        <rect width="100%" height="100%" filter="url(#woodGrain)" />
      </svg>
      <div className="order-2 md:order-first px-2 md:ml-4 w-full md:w-auto md:shrink-0 max-h-[40vh] md:max-h-none md:h-full self-stretch isolate">
      <GameSidePanel
        players={players}
        snapshot={snapshot}
        userColor={userColor}
        isMyTurn={isMyTurn}
        winner={winner}
        onResign={resign}
        resignError={resignError}
        history={history}
        gameId={gameId}
        viewingIndex={viewingIndex}
        onHistoryClick={(index: number) => setViewingIndex(index)}
        onReturnToLive={() => setViewingIndex(null)}
        onStepBack={stepBack}
        onStepForward={stepForward}
        totalMoves={snapshots.length}
        isGameFinished={!!dbGameOver || snapshot.phase === 'FINISHED'}
        gameStatus={gameStatus}
        timeRemaining={timeRemaining}
        onCancel={cancelGame}
      />
      </div>
      <div className="order-1 md:order-last flex-1 min-h-0">
      <YinshBoardSVG
        snapshot={displayedSnapshot}
        validDestSet={validDestSet}
        uiMode={uiMode}
        lastMove={displayedLastMove}
        hoveredCell={hoveredCell}
        userColor={userColor}
        rowRepresentatives={rowRepresentatives}
        hoveredRowCellSet={hoveredRowCellSet}
        isMyTurn={isMyTurn}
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
