import { createClient } from '@/lib/supabase/server';

export async function GET() {
  const supabase = await createClient();

  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) {
    return Response.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { data: friendships, error: friendsError } = await supabase
    .from('friends')
    .select('friend_a, friend_b')
    .or(`friend_a.eq.${user.id},friend_b.eq.${user.id}`);

  if (friendsError) {
    return Response.json({ error: friendsError.message }, { status: 500 });
  }

  if (!friendships || friendships.length === 0) {
    return Response.json({ friends: [] });
  }

  const friendIds = friendships.map(f =>
    f.friend_a === user.id ? f.friend_b : f.friend_a
  );

  const { data: userInfos, error: userError } = await supabase
    .from('user_info')
    .select('id, username')
    .in('id', friendIds);

  if (userError) {
    return Response.json({ error: userError.message }, { status: 500 });
  }

  return Response.json({ friends: userInfos ?? [] });
}

export async function DELETE(request: Request) {
  const supabase = await createClient();

  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) {
    return Response.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { friend_id } = await request.json();
  if (!friend_id || typeof friend_id !== 'string') {
    return Response.json({ error: 'friend_id is required' }, { status: 400 });
  }

  const [friend_a, friend_b] = [user.id, friend_id].sort();

  const { error } = await supabase
    .from('friends')
    .delete()
    .eq('friend_a', friend_a)
    .eq('friend_b', friend_b);

  if (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }

  return Response.json({ success: true });
}
