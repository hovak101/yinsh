export interface GameMode {
  id: string;
  name: string;
  description: string | null;
  is_active: boolean;
  created_at: string;
}

export interface PlayerRating {
  player_id: string;
  game_mode: string;
  rating: number;
  games_played: number;
  wins: number;
  losses: number;
  peak_rating: number;
  updated_at: string;
}

export interface RatingHistoryEntry {
  id: number;
  player_id: string;
  game_mode: string;
  game_id: number;
  rating_before: number;
  rating_after: number;
  rating_delta: number;
  opponent_id: string;
  result: 'win' | 'loss';
  created_at: string;
}

export interface RatingChange {
  player_id: string;
  old_rating: number;
  new_rating: number;
  delta: number;
}

export interface RatingUpdateResult {
  winner: RatingChange;
  loser: RatingChange;
  already_processed?: boolean;
}
