'use client';
import React, { useState, useRef, useEffect, useMemo } from 'react';
import { BoardSnapshot, PlayerColor } from '@/lib/yinsh/YinshBoard';
import { soundManager } from '@/lib/sounds';
import { Volume2, VolumeX, Flag, X, ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { createClient } from '@/lib/supabase/client';
import type { RatingHistoryEntry } from '@/lib/elo/types';

export interface PlayerInfo {
  id: string;
  username: string;
  avatar_url?: string | null;
  rating?: number;
  gamesPlayed?: number;
}

export interface HistoryEntry {
  player: PlayerColor;
  actionType: string;
  coord1: string;
  coord2?: string;
}

interface TurnGroup {
  moveNum: number;
  white: { main: HistoryEntry; mainIndex: number; subs: { entry: HistoryEntry; index: number }[] } | null;
  black: { main: HistoryEntry; mainIndex: number; subs: { entry: HistoryEntry; index: number }[] } | null;
}

interface GameSidePanelProps {
  players: { white: PlayerInfo; black: PlayerInfo };
  snapshot: BoardSnapshot;
  userColor: PlayerColor;
  isMyTurn: boolean;
  winner: string | null;
  onResign: () => void;
  resignError: string | null;
  history: HistoryEntry[];
  gameId?: number;
  viewingIndex?: number | null;
  onHistoryClick?: (index: number) => void;
  onReturnToLive?: () => void;
  onStepBack?: () => void;
  onStepForward?: () => void;
  totalMoves?: number;
  isGameFinished?: boolean;
  gameStatus?: string;
  timeRemaining?: number | null;
  onCancel?: () => void;
  isTimed?: boolean;
  whiteTimeMs?: number | null;
  blackTimeMs?: number | null;
  clockLastMoveAt?: string | null;
}

function ScoreRings({ score, color }: { score: number; color: PlayerColor }) {
  const fillColor = color === 'WHITE'
    ? 'hsl(var(--white-player))'
    : 'hsl(var(--black-player))';
  const emptyColor = color === 'WHITE'
    ? 'hsl(40 30% 92% / 0.3)'
    : 'hsl(0 0% 15% / 0.3)';
  return (
    <div className="flex gap-1.5">
      {[0, 1, 2].map(i => (
        <div
          key={i}
          className="w-4 h-4 rounded-full border-2 transition-colors"
          style={{
            borderColor: fillColor,
            backgroundColor: i < score ? fillColor : emptyColor,
          }}
        />
      ))}
    </div>
  );
}

function ChessClock({ timeMs, isActive, clockLastMoveAt }: {
  timeMs: number | null;
  isActive: boolean;
  clockLastMoveAt?: string | null;
}) {
  const [display, setDisplay] = useState(timeMs ?? 0);

  useEffect(() => {
    if (!isActive || timeMs == null) {
      setDisplay(timeMs ?? 0);
      return;
    }

    const update = () => {
      const elapsed = clockLastMoveAt ? Date.now() - new Date(clockLastMoveAt).getTime() : 0;
      setDisplay(Math.max(0, timeMs - elapsed));
    };
    update();
    const id = setInterval(update, 100);
    return () => clearInterval(id);
  }, [timeMs, isActive, clockLastMoveAt]);

  const totalSecs = Math.ceil(display / 1000);
  const mins = Math.floor(totalSecs / 60);
  const secs = totalSecs % 60;
  const isLow = display < 30000 && display > 0;
  const isExpired = display <= 0 && isActive;

  return (
    <span className={`font-mono text-sm font-bold tabular-nums ${
      isExpired ? 'text-destructive' :
      isLow && isActive ? 'text-destructive animate-pulse' :
      isActive ? 'text-foreground' : 'text-muted-foreground'
    }`}>
      {mins}:{secs.toString().padStart(2, '0')}
    </span>
  );
}

function PhaseLabel({ snapshot, isMyTurn, userColor, gameStatus, timeRemaining }: {
  snapshot: BoardSnapshot;
  isMyTurn: boolean;
  userColor: PlayerColor;
  gameStatus?: string;
  timeRemaining?: number | null;
}) {
  if (gameStatus === 'waiting_for_opponent') {
    const mins = Math.floor((timeRemaining ?? 0) / 60000);
    const secs = Math.floor(((timeRemaining ?? 0) % 60000) / 1000);
    const timeStr = `${mins}:${secs.toString().padStart(2, '0')}`;
    const isLow = (timeRemaining ?? 0) < 60000;
    return (
      <Badge variant="secondary" className={`animate-pulse ${isLow ? 'text-destructive' : ''}`}>
        Waiting... {timeRemaining != null ? timeStr : ''}
      </Badge>
    );
  }
  if (snapshot.phase === 'FINISHED' || gameStatus === 'finished') {
    return <Badge variant="secondary">Game Over</Badge>;
  }
  if (snapshot.phase === 'SETUP') {
    const ringCount = Object.values(snapshot.cells).filter(c =>
      c === 'WHITE_RING' || c === 'BLACK_RING'
    ).length;
    return <Badge variant="secondary">Placing Rings ({ringCount}/10)</Badge>;
  }
  if (snapshot.phase === 'REMOVE_ROW') {
    return <Badge variant="secondary">Remove a Row</Badge>;
  }
  if (snapshot.phase === 'REMOVE_RING') {
    return <Badge variant="secondary">Remove a Ring</Badge>;
  }
  return isMyTurn
    ? <Badge className="bg-[hsl(var(--move-highlight))] text-black">Your Turn</Badge>
    : <Badge variant="secondary">Waiting...</Badge>;
}

function formatHistoryEntry(entry: HistoryEntry): string {
  switch (entry.actionType) {
    case 'place_ring':
      return entry.coord1;
    case 'move_ring':
      return `${entry.coord1} → ${entry.coord2}`;
    case 'remove_row':
      return `× ${entry.coord1}-${entry.coord2}`;
    case 'remove_ring':
      return `– ${entry.coord1}`;
    default:
      return entry.coord1;
  }
}

function isSubAction(actionType: string): boolean {
  return actionType === 'remove_row' || actionType === 'remove_ring';
}

export default function GameSidePanel({
  players,
  snapshot,
  userColor,
  isMyTurn,
  winner,
  onResign,
  resignError,
  history,
  gameId,
  viewingIndex,
  onHistoryClick,
  onReturnToLive,
  onStepBack,
  onStepForward,
  totalMoves,
  isGameFinished,
  gameStatus,
  timeRemaining,
  onCancel,
  isTimed,
  whiteTimeMs,
  blackTimeMs,
  clockLastMoveAt,
}: GameSidePanelProps) {
  const [confirmResign, setConfirmResign] = useState(false);
  const [muted, setMuted] = useState(false);
  const historyEndRef = useRef<HTMLDivElement>(null);
  const [ratingDeltas, setRatingDeltas] = useState<Record<string, number>>({});

  const opponentColor = userColor === 'WHITE' ? 'BLACK' : 'WHITE';
  const opponent = userColor === 'WHITE' ? players.black : players.white;
  const me = userColor === 'WHITE' ? players.white : players.black;
  const opponentScore = opponentColor === 'WHITE' ? snapshot.score.white : snapshot.score.black;
  const myScore = userColor === 'WHITE' ? snapshot.score.white : snapshot.score.black;

  // Fetch rating deltas when game ends
  useEffect(() => {
    if (!winner || !gameId) return;
    const supabase = createClient();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (supabase as any)
      .from('rating_history')
      .select('player_id, rating_delta')
      .eq('game_id', gameId)
      .then(({ data }: { data: RatingHistoryEntry[] | null }) => {
        if (data) {
          const deltas: Record<string, number> = {};
          data.forEach(r => {
            deltas[r.player_id] = r.rating_delta;
          });
          setRatingDeltas(deltas);
        }
      });
  }, [winner, gameId]);

  const handleToggleMute = () => {
    soundManager.toggleMute();
    setMuted(soundManager.muted);
  };

  // Auto-scroll history to bottom (only when viewing live)
  useEffect(() => {
    if (viewingIndex == null) {
      historyEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [history.length, viewingIndex]);

  // Group flat history into paired turn groups
  const turnGroups = useMemo(() => {
    const groups: TurnGroup[] = [];
    let moveNum = 0;

    for (let i = 0; i < history.length; i++) {
      const entry = history[i];
      const isSub = isSubAction(entry.actionType);

      if (!isSub) {
        if (entry.player === 'WHITE') {
          moveNum++;
          groups.push({
            moveNum,
            white: { main: entry, mainIndex: i, subs: [] },
            black: null,
          });
        } else {
          // BLACK main action
          if (groups.length === 0 || groups[groups.length - 1].black !== null) {
            moveNum++;
            groups.push({ moveNum, white: null, black: { main: entry, mainIndex: i, subs: [] } });
          } else {
            groups[groups.length - 1].black = { main: entry, mainIndex: i, subs: [] };
          }
        }
      } else {
        // Sub-action: attach to current turn's appropriate side
        if (groups.length > 0) {
          const current = groups[groups.length - 1];
          if (entry.player === 'WHITE' && current.white) {
            current.white.subs.push({ entry, index: i });
          } else if (entry.player === 'BLACK' && current.black) {
            current.black.subs.push({ entry, index: i });
          } else if (entry.player === 'WHITE') {
            // White sub without a white main (shouldn't happen normally, but handle)
            current.white = { main: entry, mainIndex: i, subs: [] };
          } else {
            current.black = { main: entry, mainIndex: i, subs: [] };
          }
        }
      }
    }
    return groups;
  }, [history]);

  return (
    <Card className="w-full md:w-56 lg:w-72 shrink-0 rounded-xl border bg-card shadow-lg flex flex-col h-full">
      <CardContent className="p-4 flex flex-col gap-3 flex-1 min-h-0">
        {/* Opponent card */}
        <div className="flex items-center gap-3 p-3 rounded-lg shrink-0">
          {opponent.avatar_url ? (
            <img
              src={opponent.avatar_url}
              alt={opponent.username}
              className="w-9 h-9 rounded-full object-cover shrink-0"
            />
          ) : (
            <div
              className="w-9 h-9 rounded-full flex items-center justify-center text-sm font-bold shrink-0"
              style={{
                backgroundColor: opponentColor === 'WHITE'
                  ? 'hsl(var(--white-player))'
                  : 'hsl(var(--black-player))',
                color: opponentColor === 'WHITE' ? '#333' : '#ddd',
              }}
            >
              {opponent.username.charAt(0).toUpperCase()}
            </div>
          )}
          <div className="flex-1 min-w-0">
            <div className="text-sm font-medium truncate">
              {opponent.username}
              {opponent.rating != null && (
                <span className="text-xs text-muted-foreground ml-1">({opponent.rating})</span>
              )}
            </div>
            <div className="text-xs text-muted-foreground capitalize">
              {opponentColor.toLowerCase()}
              {winner && ratingDeltas[opponent.id] != null && (
                <span className={`ml-1 font-semibold ${ratingDeltas[opponent.id] >= 0 ? 'text-green-500' : 'text-red-500'}`}>
                  {ratingDeltas[opponent.id] >= 0 ? '+' : ''}{ratingDeltas[opponent.id]}
                </span>
              )}
            </div>
          </div>
          <div className="flex flex-col items-end gap-1">
            <ScoreRings score={opponentScore} color={opponentColor} />
            {isTimed && gameStatus !== 'waiting_for_opponent' && (
              <ChessClock
                timeMs={opponentColor === 'WHITE' ? whiteTimeMs ?? null : blackTimeMs ?? null}
                isActive={!winner && snapshot.currentPlayer === opponentColor && gameStatus === 'in_progress'}
                clockLastMoveAt={clockLastMoveAt}
              />
            )}
          </div>
        </div>

        {/* Game history — hidden on mobile to maximize board space */}
        <div className="hidden md:block flex-1 overflow-y-auto min-h-0 rounded-lg bg-muted/30 p-2">
          {history.length === 0 ? (
            <div className="text-xs text-muted-foreground text-center py-4">No moves yet</div>
          ) : (
            <div className="flex flex-col gap-0.5">
              {/* Header */}
              <div className="flex items-center text-[10px] text-muted-foreground font-medium mb-1 border-b border-muted/50 pb-1">
                <span className="w-5 text-right shrink-0">#</span>
                <span className="flex-1 text-center">White</span>
                <span className="flex-1 text-center">Black</span>
              </div>
              {turnGroups.map((turn) => (
                <React.Fragment key={turn.moveNum}>
                  {/* Main move row */}
                  <div className="flex items-center">
                    <span className="text-muted-foreground w-5 text-right shrink-0 text-xs font-mono">{turn.moveNum}.</span>
                    {/* White side */}
                    <div
                      className={`flex-1 text-xs font-mono px-1 py-0.5 rounded cursor-pointer text-center transition-colors ${
                        turn.white && viewingIndex === turn.white.mainIndex
                          ? 'bg-[hsl(var(--move-highlight)/0.25)]'
                          : 'hover:bg-muted/50'
                      }`}
                      onClick={() => turn.white && onHistoryClick?.(turn.white.mainIndex)}
                    >
                      {turn.white ? formatHistoryEntry(turn.white.main) : ''}
                    </div>
                    {/* Black side */}
                    <div
                      className={`flex-1 text-xs font-mono px-1 py-0.5 rounded cursor-pointer text-center transition-colors ${
                        turn.black && viewingIndex === turn.black.mainIndex
                          ? 'bg-[hsl(var(--move-highlight)/0.25)]'
                          : 'hover:bg-muted/50'
                      }`}
                      onClick={() => turn.black && onHistoryClick?.(turn.black.mainIndex)}
                    >
                      {turn.black ? formatHistoryEntry(turn.black.main) : ''}
                    </div>
                  </div>
                  {/* Sub-actions (indented below) */}
                  {(turn.white?.subs.length || turn.black?.subs.length) ? (
                    <div className="flex items-start opacity-70">
                      <span className="w-5 shrink-0" />
                      {/* White subs */}
                      <div className="flex-1 text-[10px] font-mono px-1">
                        {turn.white?.subs.map(({ entry, index }) => (
                          <div
                            key={index}
                            className={`py-0.5 rounded cursor-pointer text-center transition-colors ${
                              viewingIndex === index
                                ? 'bg-[hsl(var(--move-highlight)/0.25)]'
                                : 'hover:bg-muted/50'
                            }`}
                            onClick={() => onHistoryClick?.(index)}
                          >
                            {formatHistoryEntry(entry)}
                          </div>
                        ))}
                      </div>
                      {/* Black subs */}
                      <div className="flex-1 text-[10px] font-mono px-1">
                        {turn.black?.subs.map(({ entry, index }) => (
                          <div
                            key={index}
                            className={`py-0.5 rounded cursor-pointer text-center transition-colors ${
                              viewingIndex === index
                                ? 'bg-[hsl(var(--move-highlight)/0.25)]'
                                : 'hover:bg-muted/50'
                            }`}
                            onClick={() => onHistoryClick?.(index)}
                          >
                            {formatHistoryEntry(entry)}
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : null}
                </React.Fragment>
              ))}
              <div ref={historyEndRef} />
            </div>
          )}
          {viewingIndex != null && (
            <button
              onClick={onReturnToLive}
              className="w-full mt-2 py-1.5 text-xs font-medium rounded-lg bg-[hsl(var(--move-highlight))] text-black hover:opacity-90 transition-opacity"
            >
              {isGameFinished ? 'Jump to End' : 'Return to Live'}
            </button>
          )}
        </div>

        {/* Mobile-only "Return to Live" / "Jump to End" (history is hidden on mobile) */}
        {viewingIndex != null && (
          <button
            onClick={onReturnToLive}
            className="md:hidden w-full py-1.5 text-xs font-medium rounded-lg bg-[hsl(var(--move-highlight))] text-black hover:opacity-90 transition-opacity shrink-0"
          >
            {isGameFinished ? 'Jump to End' : 'Return to Live'}
          </button>
        )}

        {/* Step navigation bar */}
        <div className="flex items-center justify-between gap-2 shrink-0 px-1">
          <Button
            variant="ghost"
            size="icon"
            className="h-7 w-7 text-muted-foreground"
            onClick={onStepBack}
            disabled={viewingIndex === -1 || (viewingIndex === null && !isGameFinished)}
          >
            <ChevronLeft className="w-4 h-4" />
          </Button>
          <span className="text-xs font-mono text-muted-foreground">
            {viewingIndex == null
              ? `${totalMoves ?? 0} / ${totalMoves ?? 0}`
              : viewingIndex === -1
                ? `0 / ${totalMoves ?? 0}`
                : `${viewingIndex + 1} / ${totalMoves ?? 0}`}
          </span>
          <Button
            variant="ghost"
            size="icon"
            className="h-7 w-7 text-muted-foreground"
            onClick={onStepForward}
            disabled={viewingIndex === null}
          >
            <ChevronRight className="w-4 h-4" />
          </Button>
        </div>

        {/* Your card */}
        <div className="flex items-center gap-3 p-3 rounded-lg shrink-0">
          {me.avatar_url ? (
            <img
              src={me.avatar_url}
              alt={me.username}
              className="w-9 h-9 rounded-full object-cover shrink-0"
            />
          ) : (
            <div
              className="w-9 h-9 rounded-full flex items-center justify-center text-sm font-bold shrink-0"
              style={{
                backgroundColor: userColor === 'WHITE'
                  ? 'hsl(var(--white-player))'
                  : 'hsl(var(--black-player))',
                color: userColor === 'WHITE' ? '#333' : '#ddd',
              }}
            >
              {me.username.charAt(0).toUpperCase()}
            </div>
          )}
          <div className="flex-1 min-w-0">
            <div className="text-sm font-medium truncate">
              {me.username}
              {me.rating != null && (
                <span className="text-xs text-muted-foreground ml-1">({me.rating})</span>
              )}
            </div>
            <div className="text-xs text-muted-foreground capitalize">
              {userColor.toLowerCase()}
              {winner && ratingDeltas[me.id] != null && (
                <span className={`ml-1 font-semibold ${ratingDeltas[me.id] >= 0 ? 'text-green-500' : 'text-red-500'}`}>
                  {ratingDeltas[me.id] >= 0 ? '+' : ''}{ratingDeltas[me.id]}
                </span>
              )}
            </div>
          </div>
          <div className="flex flex-col items-end gap-1">
            <ScoreRings score={myScore} color={userColor} />
            {isTimed && gameStatus !== 'waiting_for_opponent' && (
              <ChessClock
                timeMs={userColor === 'WHITE' ? whiteTimeMs ?? null : blackTimeMs ?? null}
                isActive={!winner && snapshot.currentPlayer === userColor && gameStatus === 'in_progress'}
                clockLastMoveAt={clockLastMoveAt}
              />
            )}
          </div>
        </div>

        {/* Bottom bar: phase + actions */}
        <div className="flex items-center justify-between shrink-0">
          <PhaseLabel snapshot={snapshot} isMyTurn={isMyTurn} userColor={userColor} gameStatus={gameStatus} timeRemaining={timeRemaining} />

          <div className="flex items-center gap-1">
            {!winner && gameStatus === 'waiting_for_opponent' && onCancel && (
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8 text-muted-foreground hover:text-destructive"
                onClick={onCancel}
              >
                <X className="w-4 h-4" />
              </Button>
            )}
            {!winner && gameStatus !== 'waiting_for_opponent' && (
              <>
                {confirmResign ? (
                  <>
                    <Button
                      variant="destructive"
                      size="icon"
                      className="h-8 w-8"
                      onClick={() => { onResign(); setConfirmResign(false); }}
                    >
                      <Flag className="w-4 h-4" />
                    </Button>
                    <Button
                      variant="secondary"
                      size="icon"
                      className="h-8 w-8"
                      onClick={() => setConfirmResign(false)}
                    >
                      <X className="w-4 h-4" />
                    </Button>
                  </>
                ) : (
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8 text-muted-foreground hover:text-destructive"
                    onClick={() => setConfirmResign(true)}
                  >
                    <Flag className="w-4 h-4" />
                  </Button>
                )}
              </>
            )}

            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8 text-muted-foreground"
              onClick={handleToggleMute}
            >
              {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </Button>
          </div>
        </div>

        {resignError && (
          <p className="text-xs text-destructive text-center shrink-0">{resignError}</p>
        )}

        {winner && (
          <Button variant="secondary" size="sm" className="w-full shrink-0" asChild>
            <a href="/home">Back to Home</a>
          </Button>
        )}
      </CardContent>
    </Card>
  );
}
