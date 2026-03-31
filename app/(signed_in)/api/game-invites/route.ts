import { NextRequest } from 'next/server';
import { createClient } from '@/lib/supabase/server';

export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) {
    return Response.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { opponent_id, current_user_color, game_mode, time_control_ms } = await request.json() as {
    opponent_id: string;
    current_user_color: 'white' | 'black';
    game_mode?: string;
    time_control_ms?: number | null;
  };

  const VALID_TIME_CONTROLS = [300000, 600000, 900000, 1800000]; // 5, 10, 15, 30 minutes
  const timeControl = time_control_ms && VALID_TIME_CONTROLS.includes(time_control_ms) ? time_control_ms : null;

  if (!opponent_id || !current_user_color) {
    return Response.json({ error: 'Missing required fields' }, { status: 400 });
  }

  if (opponent_id === user.id) {
    return Response.json({ error: 'Cannot invite yourself' }, { status: 400 });
  }

  // One-game-at-a-time: check if current user already has an active game
  const { data: userActiveGame } = await supabase
    .from('games')
    .select('id, status')
    .or(`white_player_id.eq.${user.id},black_player_id.eq.${user.id}`)
    .in('status', ['waiting_for_opponent', 'in_progress'])
    .limit(1)
    .maybeSingle();

  if (userActiveGame) {
    return Response.json({
      error: 'You already have an active game',
      existing_game_id: userActiveGame.id,
    }, { status: 409 });
  }

  // Check if opponent already has an active game
  const { data: opponentActiveGame } = await supabase
    .from('games')
    .select('id')
    .or(`white_player_id.eq.${opponent_id},black_player_id.eq.${opponent_id}`)
    .in('status', ['waiting_for_opponent', 'in_progress'])
    .limit(1)
    .maybeSingle();

  if (opponentActiveGame) {
    return Response.json({ error: 'This player is already in a game' }, { status: 409 });
  }

  // Check for existing pending invite between these players
  const { data: existing } = await supabase
    .from('game_invites')
    .select('id')
    .eq('status', 'pending')
    .or(`and(sender_id.eq.${user.id},receiver_id.eq.${opponent_id}),and(sender_id.eq.${opponent_id},receiver_id.eq.${user.id})`)
    .maybeSingle();

  if (existing) {
    return Response.json({ error: 'A pending invite already exists between you and this player' }, { status: 409 });
  }

  // Create the game immediately with status 'waiting_for_opponent'
  const white_player_id = current_user_color === 'white' ? user.id : opponent_id;
  const black_player_id = current_user_color === 'black' ? user.id : opponent_id;

  const { data: game, error: gameError } = await supabase
    .from('games')
    .insert({
      white_player_id,
      black_player_id,
      status: 'waiting_for_opponent',
      game_mode: game_mode ?? 'standard',
      started_at: null,
      time_control_ms: timeControl,
      white_time_remaining_ms: timeControl,
      black_time_remaining_ms: timeControl,
    })
    .select('id')
    .single();

  if (gameError || !game) {
    return Response.json({ error: gameError?.message ?? 'Failed to create game' }, { status: 500 });
  }

  const { data, error } = await supabase
    .from('game_invites')
    .insert({
      sender_id: user.id,
      receiver_id: opponent_id,
      sender_color: current_user_color,
      game_mode: game_mode ?? 'standard',
      status: 'pending',
      game_id: game.id,
      time_control_ms: timeControl,
    })
    .select('id')
    .single();

  if (error || !data) {
    // Clean up the game if invite creation fails
    await supabase.from('games').delete().eq('id', game.id);
    return Response.json({ error: error?.message ?? 'Failed to create invite' }, { status: 500 });
  }

  return Response.json({ invite_id: data.id, game_id: game.id });
}

// Accept or decline an invite
export async function PATCH(request: NextRequest) {
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) {
    return Response.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { invite_id, action } = await request.json() as {
    invite_id: number;
    action: 'accept' | 'decline';
  };

  // Fetch the invite
  const { data: invite, error: fetchError } = await supabase
    .from('game_invites')
    .select('*')
    .eq('id', invite_id)
    .eq('status', 'pending')
    .single();

  if (fetchError || !invite) {
    return Response.json({ error: 'Invite not found or already resolved' }, { status: 404 });
  }

  if (invite.receiver_id !== user.id) {
    return Response.json({ error: 'Only the receiver can respond to an invite' }, { status: 403 });
  }

  // Check if invite has expired (5 minutes)
  const INVITE_TTL_MS = 5 * 60 * 1000;
  const createdAt = new Date(invite.created_at).getTime();
  if (Date.now() - createdAt > INVITE_TTL_MS) {
    if (invite.game_id) {
      await supabase.from('games').update({
        status: 'cancelled',
        ended_at: new Date().toISOString(),
      }).eq('id', invite.game_id).eq('status', 'waiting_for_opponent');
    }
    await supabase.from('game_invites').delete().eq('id', invite_id);
    return Response.json({ error: 'This invite has expired' }, { status: 410 });
  }

  if (action === 'decline') {
    // Clean up the linked game
    if (invite.game_id) {
      await supabase.from('games').delete().eq('id', invite.game_id);
    }
    await supabase.from('game_invites').delete().eq('id', invite_id);
    return Response.json({ success: true });
  }

  // Accept: game already exists, just update invite status
  if (!invite.game_id) {
    return Response.json({ error: 'Invite has no linked game' }, { status: 500 });
  }

  // Update invite status so the sender gets notified via realtime
  await supabase
    .from('game_invites')
    .update({ status: 'accepted' })
    .eq('id', invite_id);

  return Response.json({ game_id: invite.game_id });
}

// Cancel a sent invite
export async function DELETE(request: NextRequest) {
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) {
    return Response.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { invite_id } = await request.json() as { invite_id: number };

  const { data: invite } = await supabase
    .from('game_invites')
    .select('sender_id, game_id')
    .eq('id', invite_id)
    .single();

  if (!invite || invite.sender_id !== user.id) {
    return Response.json({ error: 'Invite not found or not yours to cancel' }, { status: 404 });
  }

  // Clean up the linked game
  if (invite.game_id) {
    await supabase.from('games').delete().eq('id', invite.game_id);
  }
  await supabase.from('game_invites').delete().eq('id', invite_id);
  return Response.json({ success: true });
}
