-- Partial indexes for fast active-game lookups (one-game-at-a-time + home page)
CREATE INDEX games_active_player_white_idx
  ON public.games (white_player_id)
  WHERE status IN ('waiting_for_opponent', 'in_progress');

CREATE INDEX games_active_player_black_idx
  ON public.games (black_player_id)
  WHERE status IN ('waiting_for_opponent', 'in_progress');
