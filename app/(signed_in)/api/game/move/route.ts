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
  // 1. Auth
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) {
    return Response.json({ error: 'Unauthorized' }, { status: 401 });
  }

  // 2. Parse & basic validate body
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

  // 3. Load game record
  const { data: game } = await supabase
    .from('games')
    .select('*')
    .eq('id', game_id)
    .single();

  if (!game) {
    return Response.json({ error: 'Game not found' }, { status: 404 });
  }
  if (game.status === 'finished') {
    return Response.json({ error: 'Game is already finished' }, { status: 409 });
  }
  if (game.status === 'waiting_for_opponent') {
    return Response.json({ error: 'Game has not started yet' }, { status: 409 });
  }

  // 4. Authorisation
  const isWhite = game.white_player_id === user.id;
  const isBlack = game.black_player_id === user.id;
  if (!isWhite && !isBlack) {
    return Response.json({ error: 'Forbidden' }, { status: 403 });
  }
  const userColor: PlayerColor = isWhite ? 'WHITE' : 'BLACK';

  // 5. Replay board state
  const board = new YinshBoard(supabase as any);
  const loaded = await board.loadBoardFromDb(String(game_id));
  if (!loaded) {
    return Response.json({ error: 'Failed to load board state' }, { status: 500 });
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

  // 8. Determine next sequence_number
  const { count } = await supabase
    .from('game_actions')
    .select('*', { count: 'exact', head: true })
    .eq('game_id', game_id);
  const sequence_number = (count ?? 0) + 1;

  // 9. Persist the action
  const { error: insertError } = await supabase.from('game_actions').insert({
    game_id,
    action_type,
    coord_1,
    coord_2: coord_2 ?? null,
    sequence_number,
  });
  if (insertError) {
    return Response.json({ error: 'DB write failed' }, { status: 500 });
  }

  // 10. Update game status
  const winStatus = board.checkWinCondition();

  if (winStatus !== 'IN_PROGRESS') {
    const winner_id = winStatus === 'WHITE_WINS' ? game.white_player_id : game.black_player_id;
    const { error: gameUpdateError } = await supabase.from('games').update({
      status: 'finished',
      winner_id,
      ended_at: new Date().toISOString(),
    }).eq('id', game_id);
    if (gameUpdateError) {
      console.error('[move] Failed to update game status:', gameUpdateError.message);
    } else {
      try {
        await updateRatings(supabase, game_id, winner_id);
      } catch (eloError) {
        console.error('[move] ELO update failed:', eloError);
      }
    }
  }

  // 11. Return success response
  return Response.json({
    success: true,
    sequence_number,
    game_status: winStatus,
  });
}
