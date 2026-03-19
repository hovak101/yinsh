// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnySupabaseClient = import('@supabase/supabase-js').SupabaseClient<any>;
import type { GameMode, PlayerRating, RatingHistoryEntry, RatingUpdateResult } from './types';
import { DEFAULT_RATING } from './calculator';

export async function getActiveGameModes(
  supabase: AnySupabaseClient,
): Promise<GameMode[]> {
  const { data } = await supabase
    .from('game_modes')
    .select('id, name, description, is_active, created_at')
    .eq('is_active', true);
  return (data ?? []) as GameMode[];
}

export async function getPlayerRating(
  supabase: AnySupabaseClient,
  playerId: string,
  gameMode: string = 'standard',
): Promise<PlayerRating> {
  const { data } = await supabase
    .from('player_ratings')
    .select('*')
    .eq('player_id', playerId)
    .eq('game_mode', gameMode)
    .maybeSingle();

  if (data) return data as PlayerRating;

  return {
    player_id: playerId,
    game_mode: gameMode,
    rating: DEFAULT_RATING,
    games_played: 0,
    wins: 0,
    losses: 0,
    peak_rating: DEFAULT_RATING,
    updated_at: new Date().toISOString(),
  };
}

export async function getPlayerRatings(
  supabase: AnySupabaseClient,
  playerId: string,
): Promise<PlayerRating[]> {
  const { data } = await supabase
    .from('player_ratings')
    .select('*')
    .eq('player_id', playerId);
  return (data ?? []) as PlayerRating[];
}

export async function getRatingHistory(
  supabase: AnySupabaseClient,
  playerId: string,
  gameMode?: string,
  limit: number = 500,
): Promise<RatingHistoryEntry[]> {
  let query = supabase
    .from('rating_history')
    .select('*')
    .eq('player_id', playerId);
  if (gameMode) query = query.eq('game_mode', gameMode);
  query = query.order('created_at', { ascending: true }).limit(limit);
  const { data } = await query;
  return (data ?? []) as RatingHistoryEntry[];
}

export async function getGameRatingChanges(
  supabase: AnySupabaseClient,
  gameId: number,
): Promise<RatingHistoryEntry[]> {
  const { data } = await supabase
    .from('rating_history')
    .select('*')
    .eq('game_id', gameId);
  return (data ?? []) as RatingHistoryEntry[];
}

export async function updateRatings(
  supabase: AnySupabaseClient,
  gameId: number,
  winnerId: string,
): Promise<RatingUpdateResult> {
  const { data, error } = await supabase.rpc('update_ratings_on_game_end', {
    p_game_id: gameId,
    p_winner_id: winnerId,
  });
  if (error) throw new Error(`ELO update failed: ${error.message}`);
  return data as RatingUpdateResult;
}
