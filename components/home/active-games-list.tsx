'use client';

import { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/client';
import { Swords } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';

export interface ActiveGame {
  id: number;
  status: string;
  opponent_id: string;
  opponent_username: string;
  opponent_avatar_url: string | null;
}

interface ActiveGamesListProps {
  userId: string;
  initialGames: ActiveGame[];
}

export default function ActiveGamesList({ userId, initialGames }: ActiveGamesListProps) {
  const [games, setGames] = useState(initialGames);

  const refetch = useCallback(async () => {
    const supabase = createClient();
    const { data: activeGames } = await supabase
      .from('games')
      .select('id, status, white_player_id, black_player_id')
      .or(`white_player_id.eq.${userId},black_player_id.eq.${userId}`)
      .in('status', ['in_progress', 'waiting_for_opponent']);

    if (!activeGames || activeGames.length === 0) {
      setGames([]);
      return;
    }

    const opponentIds = activeGames.map(g =>
      g.white_player_id === userId ? g.black_player_id : g.white_player_id
    );
    const uniqueIds = [...new Set(opponentIds)];
    const { data: users } = await supabase
      .from('user_info')
      .select('id, username, avatar_url')
      .in('id', uniqueIds);

    const userMap = new Map((users ?? []).map(u => [u.id, u]));

    setGames(activeGames.map(g => {
      const oppId = g.white_player_id === userId ? g.black_player_id : g.white_player_id;
      const opp = userMap.get(oppId);
      return {
        id: g.id,
        status: g.status ?? 'in_progress',
        opponent_id: oppId,
        opponent_username: opp?.username ?? 'Unknown',
        opponent_avatar_url: opp?.avatar_url ?? null,
      };
    }));
  }, [userId]);

  useEffect(() => {
    const supabase = createClient();
    const channel = supabase
      .channel(`active-games:${userId}`)
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'games' },
        (payload) => {
          const row = payload.new as { id: number; status: string };
          if (row.status === 'finished' || row.status === 'cancelled') {
            setGames(prev => prev.filter(g => g.id !== row.id));
          } else if (row.status === 'in_progress') {
            setGames(prev => prev.map(g => g.id === row.id ? { ...g, status: 'in_progress' } : g));
          }
        }
      )
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'games' },
        () => { refetch(); }
      )
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') refetch();
      });

    return () => { supabase.removeChannel(channel); };
  }, [userId, refetch]);

  if (games.length === 0) return null;

  return (
    <div className="bg-card rounded-2xl shadow-lg overflow-hidden">
      <div className="px-4 pt-3 pb-2">
        <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wide flex items-center gap-1.5">
          <Swords className="h-3.5 w-3.5" /> Active Games
        </h3>
      </div>
      <div className="flex flex-col">
        {games.map(game => (
          <Link
            key={game.id}
            href={`/game/${game.id}`}
            className="flex items-center gap-3 px-4 py-3 hover:bg-secondary/60 transition-colors"
          >
            {game.opponent_avatar_url ? (
              <img
                src={game.opponent_avatar_url}
                alt={game.opponent_username}
                className="h-9 w-9 rounded-full object-cover flex-shrink-0"
              />
            ) : (
              <span className="h-9 w-9 rounded-full bg-primary/20 text-primary flex items-center justify-center text-sm font-bold flex-shrink-0">
                {game.opponent_username.charAt(0).toUpperCase()}
              </span>
            )}
            <div className="flex-1 min-w-0">
              <span className="text-sm font-semibold tracking-tight truncate block">
                vs {game.opponent_username}
              </span>
              <Badge variant="secondary" className="text-[10px] px-1.5 py-0">
                {game.status === 'in_progress' ? 'In Progress' : 'Waiting'}
              </Badge>
            </div>
            <Button size="sm" variant="outline" className="rounded-full text-xs flex-shrink-0">
              {game.status === 'in_progress' ? 'Resume' : 'View'}
            </Button>
          </Link>
        ))}
      </div>
    </div>
  );
}
