'use client';
import React, { useState, useRef, useEffect } from 'react';
import { BoardSnapshot, PlayerColor } from '@/lib/yinsh/YinshBoard';
import { soundManager } from '@/lib/sounds';
import { Volume2, VolumeX, Flag, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';

export interface PlayerInfo {
  id: string;
  username: string;
}

export interface HistoryEntry {
  player: PlayerColor;
  actionType: string;
  coord1: string;
  coord2?: string;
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

function PhaseLabel({ snapshot, isMyTurn, userColor }: {
  snapshot: BoardSnapshot;
  isMyTurn: boolean;
  userColor: PlayerColor;
}) {
  if (snapshot.phase === 'FINISHED') {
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
}: GameSidePanelProps) {
  const [confirmResign, setConfirmResign] = useState(false);
  const [muted, setMuted] = useState(false);
  const historyEndRef = useRef<HTMLDivElement>(null);

  const opponentColor = userColor === 'WHITE' ? 'BLACK' : 'WHITE';
  const opponent = userColor === 'WHITE' ? players.black : players.white;
  const me = userColor === 'WHITE' ? players.white : players.black;
  const opponentScore = opponentColor === 'WHITE' ? snapshot.score.white : snapshot.score.black;
  const myScore = userColor === 'WHITE' ? snapshot.score.white : snapshot.score.black;

  const handleToggleMute = () => {
    soundManager.toggleMute();
    setMuted(soundManager.muted);
  };

  // Auto-scroll history to bottom
  useEffect(() => {
    historyEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [history.length]);

  // Compute move numbers: increment only on place_ring and move_ring
  let moveNum = 0;

  return (
    <Card className="w-72 shrink-0 rounded-xl border bg-card shadow-lg flex flex-col h-full">
      <CardContent className="p-4 flex flex-col gap-3 flex-1 min-h-0">
        {/* Opponent card */}
        <div className="flex items-center gap-3 p-3 rounded-lg shrink-0">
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
          <div className="flex-1 min-w-0">
            <div className="text-sm font-medium truncate">{opponent.username}</div>
            <div className="text-xs text-muted-foreground capitalize">{opponentColor.toLowerCase()}</div>
          </div>
          <ScoreRings score={opponentScore} color={opponentColor} />
        </div>

        {/* Game history */}
        <div className="flex-1 overflow-y-auto min-h-0 rounded-lg bg-muted/30 p-2">
          {history.length === 0 ? (
            <div className="text-xs text-muted-foreground text-center py-4">No moves yet</div>
          ) : (
            <div className="flex flex-col gap-0.5">
              {history.map((entry, i) => {
                const isSub = isSubAction(entry.actionType);
                if (!isSub) moveNum++;
                const dotColor = entry.player === 'WHITE'
                  ? 'hsl(var(--white-player))'
                  : 'hsl(var(--black-player))';

                return (
                  <div
                    key={i}
                    className={`flex items-center gap-1.5 text-xs font-mono ${isSub ? 'pl-4 opacity-70' : ''}`}
                  >
                    {!isSub && (
                      <span className="text-muted-foreground w-5 text-right shrink-0">{moveNum}.</span>
                    )}
                    {isSub && <span className="w-5 shrink-0" />}
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: dotColor }}
                    />
                    <span className="text-foreground">{formatHistoryEntry(entry)}</span>
                  </div>
                );
              })}
              <div ref={historyEndRef} />
            </div>
          )}
        </div>

        {/* Your card */}
        <div className="flex items-center gap-3 p-3 rounded-lg shrink-0">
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
          <div className="flex-1 min-w-0">
            <div className="text-sm font-medium truncate">{me.username}</div>
            <div className="text-xs text-muted-foreground capitalize">{userColor.toLowerCase()}</div>
          </div>
          <ScoreRings score={myScore} color={userColor} />
        </div>

        {/* Bottom bar: phase + actions */}
        <div className="flex items-center justify-between shrink-0">
          <PhaseLabel snapshot={snapshot} isMyTurn={isMyTurn} userColor={userColor} />

          <div className="flex items-center gap-1">
            {!winner && (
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
