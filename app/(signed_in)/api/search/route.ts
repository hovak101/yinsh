import { createClient } from '@/lib/supabase/server';

export async function GET(request: Request) {
  const supabase = await createClient();

  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) {
    return Response.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const q = searchParams.get('q')?.trim();
  if (!q || q.length === 0) {
    return Response.json({ results: [] });
  }

  // Search users by username
  const { data: users, error: searchError } = await supabase
    .from('user_info')
    .select('id, username, avatar_url')
    .ilike('username', `%${q}%`)
    .limit(10);

  if (searchError) {
    return Response.json({ error: searchError.message }, { status: 500 });
  }

  if (!users || users.length === 0) {
    return Response.json({ results: [] });
  }

  const userIds = users.map(u => u.id);

  // Fetch ELO ratings (standard mode)
  const { data: ratings } = await supabase
    .from('player_ratings')
    .select('user_id, rating')
    .in('user_id', userIds)
    .eq('game_mode', 'standard');

  const eloMap = new Map<string, number>();
  for (const r of ratings ?? []) eloMap.set(r.user_id, r.rating);

  // Fetch friendships for current user with these users
  const { data: friendships } = await supabase
    .from('friends')
    .select('friend_a, friend_b')
    .or(`friend_a.eq.${user.id},friend_b.eq.${user.id}`);

  const friendSet = new Set(
    (friendships ?? []).map(f => f.friend_a === user.id ? f.friend_b : f.friend_a)
  );

  // Fetch pending friend requests involving current user
  const { data: requests } = await supabase
    .from('friend_requests')
    .select('id, sender_id, receiver_id')
    .eq('status', 'pending')
    .or(`sender_id.eq.${user.id},receiver_id.eq.${user.id}`);

  const sentTo = new Map<string, number>();
  const receivedFrom = new Map<string, number>();
  for (const r of requests ?? []) {
    if (r.sender_id === user.id) sentTo.set(r.receiver_id, r.id);
    if (r.receiver_id === user.id) receivedFrom.set(r.sender_id, r.id);
  }

  const results = users.map(u => {
    let relationship: 'self' | 'friend' | 'request_sent' | 'request_received' | 'none';
    let request_id: number | null = null;
    if (u.id === user.id) relationship = 'self';
    else if (friendSet.has(u.id)) relationship = 'friend';
    else if (sentTo.has(u.id)) { relationship = 'request_sent'; request_id = sentTo.get(u.id)!; }
    else if (receivedFrom.has(u.id)) { relationship = 'request_received'; request_id = receivedFrom.get(u.id)!; }
    else relationship = 'none';

    return { ...u, relationship, request_id, elo: eloMap.get(u.id) ?? null };
  });

  return Response.json({ results });
}
