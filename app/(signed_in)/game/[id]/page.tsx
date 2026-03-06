import { Suspense } from 'react';
import { createClient } from '@/lib/supabase/server';
import GameBoard from '@/components/yinsh/game-board';

export const dynamic = 'force-dynamic';

export default async function GamePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <div className="flex items-center justify-center min-h-screen">
      <Suspense fallback={<div>Loading game...</div>}>
        <GameLoader id={id} />
      </Suspense>
    </div>
  );
}

async function GameLoader({ id }: { id: string }) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const { data: game } = await supabase.from('games').select('*').eq('id', Number(id)).single();
  const userColor = game?.white_player_id === user?.id ? 'WHITE' : 'BLACK';
  return <GameBoard gameId={Number(id)} userColor={userColor} />;
}
