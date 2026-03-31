import { NextRequest } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { YinshBoard, axialToCube, ACTION, CubeCoord, PlayerColor } from '@/lib/yinsh/YinshBoard';
import { updateRatings } from '@/lib/elo';

function parseCoord(s: string): CubeCoord | null {
  const [q, r] = s.split(',').map(Number);
  if (isNaN(q) || isNaN(r)) return null;
  return axialToCube({ q, r });
}

export async function POST(request: NextRequest) {
  const supabase = await createClient();

  // 1. Parse body (sync, no await needed beyond json)
  const body = await request.json() as {
    game_id?: number;
    action_type?: string;
    coord_1?: string;
    coord_2?: string | null;
  };
  const { game_id, action_type, coord_1, coord_2 } = body;

  const validActions = Object.values(ACTION) as string[];
  if (!game_id || !coord_1 || !action_type || !validActions.includes(action_type)) {
    return Response.json({ error: 'Missing or invalid body fields' }, { status: 400 });
  }

  // 2. Parallel reads: auth + game record + action history
  const [authResult, gameResult, actionsResult] = await Promise.all([
    supabase.auth.getUser(),
    supabase.from('games').select('*').eq('id', game_id).single(),
    supabase.from('game_actions').select('*').eq('game_id', game_id).order('sequence_number'),
  ]);

  const { data: { user }, error: authError } = authResult;
  if (authError || !user) {
    return Response.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { data: game } = gameResult;
  if (!game) {
    return Response.json({ error: 'Game not found' }, { status: 404 });
  }
  if (game.status === 'finished') {
    return Response.json({ error: 'Game is already finished' }, { status: 409 });
  }
  if (game.status === 'waiting_for_opponent') {
    return Response.json({ error: 'Game has not started yet' }, { status: 409 });
  }

  // 3. Authorisation
  const isWhite = game.white_player_id === user.id;
  const isBlack = game.black_player_id === user.id;
  if (!isWhite && !isBlack) {
    return Response.json({ error: 'Forbidden' }, { status: 403 });
  }
  const userColor: PlayerColor = isWhite ? 'WHITE' : 'BLACK';

  // 4. Time control check — deduct elapsed time for the moving player
  const isTimed = game.time_control_ms != null;
  let whiteTimeRemaining = game.white_time_remaining_ms as number | null;
  let blackTimeRemaining = game.black_time_remaining_ms as number | null;

  if (isTimed && game.last_move_at) {
    const now = Date.now();
    const elapsed = now - new Date(game.last_move_at).getTime();

    if (isWhite) {
      whiteTimeRemaining = (whiteTimeRemaining ?? 0) - elapsed;
      if (whiteTimeRemaining <= 0) {
        await supabase.from('games').update({
          status: 'finished',
          winner_id: game.black_player_id,
          ended_at: new Date().toISOString(),
          white_time_remaining_ms: 0,
        }).eq('id', game_id);
        try { await updateRatings(supabase, game_id, game.black_player_id); } catch {}
        return Response.json({ error: 'Time expired', game_status: 'BLACK_WINS' }, { status: 400 });
      }
    } else {
      blackTimeRemaining = (blackTimeRemaining ?? 0) - elapsed;
      if (blackTimeRemaining <= 0) {
        await supabase.from('games').update({
          status: 'finished',
          winner_id: game.white_player_id,
          ended_at: new Date().toISOString(),
          black_time_remaining_ms: 0,
        }).eq('id', game_id);
        try { await updateRatings(supabase, game_id, game.white_player_id); } catch {}
        return Response.json({ error: 'Time expired', game_status: 'WHITE_WINS' }, { status: 400 });
      }
    }
  }

  // 5. Replay board state from already-fetched actions (no extra DB call)
  const actionsData = actionsResult.data ?? [];
  const board = new YinshBoard();
  for (const row of actionsData) {
    if (!row.coord_1) continue;
    const ac1 = parseCoord(row.coord_1);
    const ac2 = row.coord_2 ? parseCoord(row.coord_2) : null;
    if (!ac1) return Response.json({ error: 'Corrupt action log' }, { status: 500 });
    const player = board.getState().currentPlayer;

    let replayResult;
    switch (row.action_type) {
      case ACTION.PLACE_RING:
        replayResult = board.placeRing(ac1, player);
        break;
      case ACTION.MOVE_RING:
        if (!ac2) return Response.json({ error: 'Corrupt action log' }, { status: 500 });
        replayResult = board.attemptMove(ac1, ac2, player);
        break;
      case ACTION.REMOVE_ROW:
        if (!ac2) return Response.json({ error: 'Corrupt action log' }, { status: 500 });
        replayResult = board.deleteRow(ac1, ac2, player);
        break;
      case ACTION.REMOVE_RING:
        replayResult = board.removeRing(ac1, player);
        break;
      default:
        return Response.json({ error: 'Corrupt action log' }, { status: 500 });
    }
    if (!replayResult.success) {
      return Response.json({ error: 'Failed to replay board state' }, { status: 500 });
    }
  }

  // 6. Parse coordinates
  const c1 = parseCoord(coord_1);
  if (!c1) {
    return Response.json({ error: 'Invalid coord_1' }, { status: 400 });
  }
  const c2 = coord_2 ? parseCoord(coord_2) : null;
  if (coord_2 && !c2) {
    return Response.json({ error: 'Invalid coord_2' }, { status: 400 });
  }

  // 7. Dispatch to YinshBoard
  let result;
  switch (action_type) {
    case ACTION.PLACE_RING:
      result = board.placeRing(c1, userColor);
      break;
    case ACTION.MOVE_RING:
      if (!c2) return Response.json({ error: 'coord_2 required for move_ring' }, { status: 400 });
      result = board.attemptMove(c1, c2, userColor);
      break;
    case ACTION.REMOVE_ROW:
      if (!c2) return Response.json({ error: 'coord_2 required for remove_row' }, { status: 400 });
      result = board.deleteRow(c1, c2, userColor);
      break;
    case ACTION.REMOVE_RING:
      result = board.removeRing(c1, userColor);
      break;
    default:
      return Response.json({ error: 'Invalid action_type' }, { status: 400 });
  }

  if (!result.success) {
    return Response.json({ error: result.message }, { status: 400 });
  }

  // 8. Sequence number from already-fetched actions count
  const sequence_number = actionsData.length + 1;

  // 9. Persist action + update game in parallel
  const winStatus = board.checkWinCondition();
  const now = new Date().toISOString();

  if (winStatus !== 'IN_PROGRESS') {
    const winner_id = winStatus === 'WHITE_WINS' ? game.white_player_id : game.black_player_id;
    const [{ error: insertError }, { error: gameUpdateError }] = await Promise.all([
      supabase.from('game_actions').insert({
        game_id, action_type, coord_1, coord_2: coord_2 ?? null, sequence_number,
      }),
      supabase.from('games').update({
        status: 'finished',
        winner_id,
        ended_at: now,
        last_move_at: now,
        ...(isTimed ? {
          white_time_remaining_ms: whiteTimeRemaining,
          black_time_remaining_ms: blackTimeRemaining,
        } : {}),
      }).eq('id', game_id),
    ]);
    if (insertError) {
      return Response.json({ error: 'DB write failed' }, { status: 500 });
    }
    if (!gameUpdateError) {
      try { await updateRatings(supabase, game_id, winner_id); } catch (eloError) {
        console.error('[move] ELO update failed:', eloError);
      }
    } else {
      console.error('[move] Failed to update game status:', gameUpdateError.message);
    }
  } else {
    const gameUpdate = isTimed
      ? supabase.from('games').update({
          last_move_at: now,
          white_time_remaining_ms: whiteTimeRemaining,
          black_time_remaining_ms: blackTimeRemaining,
        }).eq('id', game_id)
      : Promise.resolve({ error: null });

    const [{ error: insertError }] = await Promise.all([
      supabase.from('game_actions').insert({
        game_id, action_type, coord_1, coord_2: coord_2 ?? null, sequence_number,
      }),
      gameUpdate,
    ]);
    if (insertError) {
      return Response.json({ error: 'DB write failed' }, { status: 500 });
    }
  }

  // 10. Return success response
  return Response.json({
    success: true,
    sequence_number,
    game_status: winStatus,
    ...(isTimed ? {
      white_time_remaining_ms: whiteTimeRemaining,
      black_time_remaining_ms: blackTimeRemaining,
    } : {}),
  });
}
