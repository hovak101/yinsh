import { Suspense } from 'react';
import { createClient } from '@/lib/supabase/server';
import GameBoard from '@/components/yinsh/game-board';
import { getPlayerRating } from '@/lib/elo';

export const dynamic = 'force-dynamic';

export default async function GamePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <Suspense fallback={
      <div className="fixed inset-0 z-50 wood-texture flex items-center justify-center h-screen">
        <div className="text-muted-foreground animate-pulse">Loading game...</div>
      </div>
    }>
      <GameLoader id={id} />
    </Suspense>
  );
}

async function GameLoader({ id }: { id: string }) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const { data: game } = await supabase.from('games').select('*').eq('id', Number(id)).single();

  if (!game || !user) {
    return <div className="text-center text-muted-foreground p-8">Game not found.</div>;
  }

  const userColor = game.white_player_id === user.id ? 'WHITE' : 'BLACK';

  const gameMode = game.game_mode ?? 'standard';

  // Fetch associated invite for expiration info
  const { data: invite } = await supabase
    .from('game_invites')
    .select('created_at, sender_id')
    .eq('game_id', Number(id))
    .maybeSingle();

  const [whitePlayer, blackPlayer, whiteRating, blackRating] = await Promise.all([
    supabase.from('user_info').select('username, avatar_url').eq('id', game.white_player_id).single(),
    supabase.from('user_info').select('username, avatar_url').eq('id', game.black_player_id).single(),
    getPlayerRating(supabase, game.white_player_id, gameMode),
    getPlayerRating(supabase, game.black_player_id, gameMode),
  ]);

  const players = {
    white: {
      id: game.white_player_id,
      username: whitePlayer.data?.username ?? 'White',
      avatar_url: whitePlayer.data?.avatar_url ?? null,
      rating: whiteRating.rating,
      gamesPlayed: whiteRating.games_played,
    },
    black: {
      id: game.black_player_id,
      username: blackPlayer.data?.username ?? 'Black',
      avatar_url: blackPlayer.data?.avatar_url ?? null,
      rating: blackRating.rating,
      gamesPlayed: blackRating.games_played,
    },
  };

  return (
    <GameBoard
      gameId={Number(id)}
      userColor={userColor as 'WHITE' | 'BLACK'}
      players={players}
      initialGameStatus={game.status ?? 'in_progress'}
      gameCreatedAt={invite?.created_at ?? new Date().toISOString()}
      creatorId={invite?.sender_id ?? game.white_player_id}
      timeControlMs={game.time_control_ms ?? null}
      initialWhiteTimeMs={game.white_time_remaining_ms ?? null}
      initialBlackTimeMs={game.black_time_remaining_ms ?? null}
      lastMoveAt={game.last_move_at ?? null}
    />
  );
}
