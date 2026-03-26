import { NextRequest } from 'next/server';
import { createClient } from '@/lib/supabase/server';

export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) {
    return Response.json({ error: 'Unauthorized' }, { status: 401 });
  }

  // Support both JSON and form-urlencoded (for sendBeacon)
  let gameId: number | undefined;
  const contentType = request.headers.get('content-type') ?? '';

  if (contentType.includes('application/x-www-form-urlencoded')) {
    const text = await request.text();
    const params = new URLSearchParams(text);
    gameId = Number(params.get('game_id'));
  } else {
    const body = await request.json();
    gameId = body.game_id;
  }

  if (!gameId) {
    return Response.json({ error: 'Missing game_id' }, { status: 400 });
  }

  // Only cancel waiting games — atomic check via WHERE clause
  const { data: updated, error: updateError } = await supabase
    .from('games')
    .update({
      status: 'cancelled',
      ended_at: new Date().toISOString(),
    })
    .eq('id', gameId)
    .eq('status', 'waiting_for_opponent')
    .or(`white_player_id.eq.${user.id},black_player_id.eq.${user.id}`)
    .select('id')
    .maybeSingle();

  if (updateError) {
    return Response.json({ error: 'Failed to cancel game' }, { status: 500 });
  }

  if (!updated) {
    // Game already transitioned or user is not a participant
    return Response.json({ error: 'Game cannot be cancelled' }, { status: 409 });
  }

  // Delete associated invite so it disappears from opponent's notifications
  await supabase.from('game_invites').delete().eq('game_id', gameId);

  return Response.json({ success: true });
}
