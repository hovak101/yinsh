import { Suspense } from 'react';
import { createClient } from '@/lib/supabase/server';
import GameBoard from '@/components/yinsh/game-board';

export const dynamic = 'force-dynamic';

export default async function GamePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <Suspense fallback={
      <div className="fixed inset-0 z-50 bg-background flex items-center justify-center h-screen">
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

  const [whitePlayer, blackPlayer] = await Promise.all([
    supabase.from('user_info').select('username').eq('id', game.white_player_id).single(),
    supabase.from('user_info').select('username').eq('id', game.black_player_id).single(),
  ]);

  const players = {
    white: {
      id: game.white_player_id,
      username: whitePlayer.data?.username ?? 'White',
    },
    black: {
      id: game.black_player_id,
      username: blackPlayer.data?.username ?? 'Black',
    },
  };

  return (
    <GameBoard
      gameId={Number(id)}
      userColor={userColor as 'WHITE' | 'BLACK'}
      players={players}
    />
  );
}
