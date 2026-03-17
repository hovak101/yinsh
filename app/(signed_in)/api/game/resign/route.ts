import { NextRequest } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { updateRatings } from '@/lib/elo';

export async function POST(request: NextRequest) {
  // 1. Auth
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) {
    return Response.json({ error: 'Unauthorized' }, { status: 401 });
  }

  // 2. Parse body
  const { game_id } = await request.json() as { game_id?: number };
  if (!game_id) {
    return Response.json({ error: 'Missing game_id' }, { status: 400 });
  }

  // 3. Load game record
  const { data: game } = await supabase
    .from('games')
    .select('*')
    .eq('id', game_id)
    .single();

  if (!game) return Response.json({ error: 'Game not found' }, { status: 404 });
  if (game.status === 'finished') {
    return Response.json({ error: 'Game is already finished' }, { status: 409 });
  }

  // 4. Authorisation
  const isWhite = game.white_player_id === user.id;
  const isBlack = game.black_player_id === user.id;
  if (!isWhite && !isBlack) {
    return Response.json({ error: 'Forbidden' }, { status: 403 });
  }

  // 5. Winner is the other player
  const winner_id = isWhite ? game.black_player_id : game.white_player_id;

  // 6. Mark game finished
  const { error: updateError } = await supabase
    .from('games')
    .update({ status: 'finished', winner_id, ended_at: new Date().toISOString() })
    .eq('id', game_id);

  if (updateError) {
    return Response.json({ error: 'DB write failed' }, { status: 500 });
  }

  try {
    await updateRatings(supabase, game_id, winner_id);
  } catch (eloError) {
    console.error('[resign] ELO update failed:', eloError);
  }

  return Response.json({ success: true });
}
