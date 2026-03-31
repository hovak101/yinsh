import { NextRequest } from 'next/server';
import { createClient } from '@/lib/supabase/server';

export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) {
    return Response.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { game_id } = await request.json() as { game_id?: number };
  if (!game_id) {
    return Response.json({ error: 'Missing game_id' }, { status: 400 });
  }

  const { data: game } = await supabase
    .from('games')
    .select('*')
    .eq('id', game_id)
    .single();

  if (!game) {
    return Response.json({ error: 'Game not found' }, { status: 404 });
  }

  // Only players in this game can start it
  if (game.white_player_id !== user.id && game.black_player_id !== user.id) {
    return Response.json({ error: 'Forbidden' }, { status: 403 });
  }

  // Idempotent: if already in_progress or finished, no-op
  if (game.status === 'in_progress' || game.status === 'finished') {
    return Response.json({ success: true, status: game.status });
  }

  const now = new Date().toISOString();
  const { error: updateError } = await supabase
    .from('games')
    .update({
      status: 'in_progress',
      started_at: now,
      last_move_at: now,
    })
    .eq('id', game_id);

  if (updateError) {
    return Response.json({ error: 'Failed to start game' }, { status: 500 });
  }

  return Response.json({ success: true, status: 'in_progress' });
}
