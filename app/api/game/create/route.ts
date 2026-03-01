import { NextRequest } from 'next/server';
import { createClient } from '@/lib/supabase/server';

export async function POST(request: NextRequest) {
  const supabase = await createClient();

  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) {
    return Response.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { opponent_id, current_user_color } = await request.json() as {
    opponent_id: string;
    current_user_color: 'white' | 'black';
  };

  const white_player_id = current_user_color === 'white' ? user.id : opponent_id;
  const black_player_id = current_user_color === 'black' ? user.id : opponent_id;

  const { data, error } = await supabase
    .from('games')
    .insert({ white_player_id, black_player_id, status: 'pending' })
    .select('id')
    .single();

  if (error || !data) {
    return Response.json({ error: error?.message ?? 'Insert failed' }, { status: 500 });
  }

  return Response.json({ game_id: data.id });
}
