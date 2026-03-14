import { createClient } from '@/lib/supabase/server';

export async function POST(request: Request) {
  const supabase = await createClient();

  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) {
    return Response.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { receiver_id } = await request.json();
  if (!receiver_id || typeof receiver_id !== 'string') {
    return Response.json({ error: 'receiver_id is required' }, { status: 400 });
  }

  if (receiver_id === user.id) {
    return Response.json({ error: 'Cannot send a friend request to yourself' }, { status: 400 });
  }

  // Check if already friends
  const [a, b] = [user.id, receiver_id].sort();
  const { data: existing } = await supabase
    .from('friends')
    .select('id')
    .eq('friend_a', a)
    .eq('friend_b', b)
    .maybeSingle();

  if (existing) {
    return Response.json({ error: 'Already friends' }, { status: 409 });
  }

  // Check for existing pending request in either direction
  const { data: pendingRequest } = await supabase
    .from('friend_requests')
    .select('id')
    .eq('status', 'pending')
    .or(`and(sender_id.eq.${user.id},receiver_id.eq.${receiver_id}),and(sender_id.eq.${receiver_id},receiver_id.eq.${user.id})`)
    .maybeSingle();

  if (pendingRequest) {
    return Response.json({ error: 'A pending request already exists' }, { status: 409 });
  }

  const { error: insertError } = await supabase
    .from('friend_requests')
    .insert({ sender_id: user.id, receiver_id, status: 'pending' });

  if (insertError) {
    return Response.json({ error: insertError.message }, { status: 500 });
  }

  return Response.json({ success: true }, { status: 201 });
}

export async function PATCH(request: Request) {
  const supabase = await createClient();

  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) {
    return Response.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { request_id, action } = await request.json();
  if (!request_id || !['accept', 'reject'].includes(action)) {
    return Response.json({ error: 'request_id and action (accept|reject) required' }, { status: 400 });
  }

  // Fetch the request
  const { data: req, error: fetchError } = await supabase
    .from('friend_requests')
    .select('*')
    .eq('id', request_id)
    .eq('receiver_id', user.id)
    .eq('status', 'pending')
    .maybeSingle();

  if (fetchError || !req) {
    return Response.json({ error: 'Request not found or not authorized' }, { status: 404 });
  }

  if (action === 'reject') {
    await supabase.from('friend_requests').delete().eq('id', request_id);
    return Response.json({ success: true });
  }

  // Accept: insert friendship, then delete request
  const [friend_a, friend_b] = [req.sender_id, req.receiver_id].sort();
  const { error: friendError } = await supabase
    .from('friends')
    .insert({ friend_a, friend_b });

  if (friendError) {
    return Response.json({ error: friendError.message }, { status: 500 });
  }

  await supabase.from('friend_requests').delete().eq('id', request_id);

  return Response.json({ success: true });
}

export async function DELETE(request: Request) {
  const supabase = await createClient();

  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) {
    return Response.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { request_id } = await request.json();
  if (!request_id) {
    return Response.json({ error: 'request_id is required' }, { status: 400 });
  }

  const { error: deleteError } = await supabase
    .from('friend_requests')
    .delete()
    .eq('id', request_id)
    .eq('sender_id', user.id)
    .eq('status', 'pending');

  if (deleteError) {
    return Response.json({ error: deleteError.message }, { status: 500 });
  }

  return Response.json({ success: true });
}
