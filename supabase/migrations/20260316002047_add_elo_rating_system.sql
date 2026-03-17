-- ============================================================
-- ELO Rating System
-- ============================================================

-- 1. game_modes: registry of available game types
CREATE TABLE public.game_modes (
  id          text PRIMARY KEY,
  name        text NOT NULL,
  description text,
  is_active   boolean NOT NULL DEFAULT true,
  created_at  timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.game_modes OWNER TO "postgres";
ALTER TABLE public.game_modes ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can read game modes"
  ON public.game_modes FOR SELECT USING (true);

INSERT INTO public.game_modes (id, name, description)
VALUES ('standard', 'Standard', 'Untimed standard game');

-- 2. Add game_mode column to existing games table
ALTER TABLE public.games
  ADD COLUMN game_mode text NOT NULL DEFAULT 'standard'
    REFERENCES public.game_modes(id);

-- 3. player_ratings: one row per player per mode
CREATE TABLE public.player_ratings (
  player_id    uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  game_mode    text NOT NULL REFERENCES public.game_modes(id),
  rating       integer NOT NULL DEFAULT 1200,
  games_played integer NOT NULL DEFAULT 0,
  wins         integer NOT NULL DEFAULT 0,
  losses       integer NOT NULL DEFAULT 0,
  peak_rating  integer NOT NULL DEFAULT 1200,
  updated_at   timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (player_id, game_mode)
);

ALTER TABLE public.player_ratings OWNER TO "postgres";
ALTER TABLE public.player_ratings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can read player ratings"
  ON public.player_ratings FOR SELECT USING (true);

CREATE INDEX player_ratings_mode_rating_idx
  ON public.player_ratings (game_mode, rating DESC);

-- 4. rating_history: audit trail of every rating change
CREATE TABLE public.rating_history (
  id            bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  player_id     uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  game_mode     text NOT NULL REFERENCES public.game_modes(id),
  game_id       integer NOT NULL REFERENCES public.games(id) ON DELETE CASCADE,
  rating_before integer NOT NULL,
  rating_after  integer NOT NULL,
  rating_delta  integer NOT NULL,
  opponent_id   uuid NOT NULL REFERENCES auth.users(id),
  result        text NOT NULL CHECK (result IN ('win', 'loss')),
  created_at    timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.rating_history OWNER TO "postgres";
ALTER TABLE public.rating_history ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can read rating history"
  ON public.rating_history FOR SELECT USING (true);

CREATE INDEX rating_history_player_mode_idx
  ON public.rating_history (player_id, game_mode, created_at DESC);

CREATE INDEX rating_history_game_idx
  ON public.rating_history (game_id);

-- 5. Realtime: add player_ratings for live profile updates
ALTER PUBLICATION "supabase_realtime" ADD TABLE ONLY public.player_ratings;

-- 6. Grants (matching existing pattern)
GRANT ALL ON TABLE public.game_modes TO anon, authenticated, service_role;
GRANT ALL ON TABLE public.player_ratings TO anon, authenticated, service_role;
GRANT ALL ON TABLE public.rating_history TO anon, authenticated, service_role;
GRANT ALL ON SEQUENCE public.rating_history_id_seq TO anon, authenticated, service_role;

-- 7. Atomic ELO update function
CREATE OR REPLACE FUNCTION public.update_ratings_on_game_end(
  p_game_id integer,
  p_winner_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_game        record;
  v_loser_id    uuid;
  v_winner_r    integer;
  v_loser_r     integer;
  v_winner_gp   integer;
  v_loser_gp    integer;
  v_k_winner    integer;
  v_k_loser     integer;
  v_exp_winner  numeric;
  v_exp_loser   numeric;
  v_new_winner  integer;
  v_new_loser   integer;
  v_delta_w     integer;
  v_delta_l     integer;
BEGIN
  -- 1. Load game, verify it is finished
  SELECT * INTO v_game FROM public.games WHERE id = p_game_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Game % not found', p_game_id;
  END IF;
  IF v_game.status <> 'finished' THEN
    RAISE EXCEPTION 'Game % is not finished', p_game_id;
  END IF;

  -- 2. Determine loser
  IF p_winner_id = v_game.white_player_id THEN
    v_loser_id := v_game.black_player_id;
  ELSIF p_winner_id = v_game.black_player_id THEN
    v_loser_id := v_game.white_player_id;
  ELSE
    RAISE EXCEPTION 'winner_id % is not a player in game %', p_winner_id, p_game_id;
  END IF;

  -- 3. Idempotency: skip if already processed
  IF EXISTS (SELECT 1 FROM public.rating_history WHERE game_id = p_game_id) THEN
    RETURN jsonb_build_object('already_processed', true);
  END IF;

  -- 4. Upsert default ratings for both players (handles first game in a mode)
  INSERT INTO public.player_ratings (player_id, game_mode)
  VALUES (p_winner_id, v_game.game_mode)
  ON CONFLICT (player_id, game_mode) DO NOTHING;

  INSERT INTO public.player_ratings (player_id, game_mode)
  VALUES (v_loser_id, v_game.game_mode)
  ON CONFLICT (player_id, game_mode) DO NOTHING;

  -- 5. Lock and read current ratings
  SELECT rating, games_played INTO v_winner_r, v_winner_gp
  FROM public.player_ratings
  WHERE player_id = p_winner_id AND game_mode = v_game.game_mode
  FOR UPDATE;

  SELECT rating, games_played INTO v_loser_r, v_loser_gp
  FROM public.player_ratings
  WHERE player_id = v_loser_id AND game_mode = v_game.game_mode
  FOR UPDATE;

  -- 6. K-factors: 40 for new players (<30 games), 20 for established
  v_k_winner := CASE WHEN v_winner_gp < 30 THEN 40 ELSE 20 END;
  v_k_loser  := CASE WHEN v_loser_gp < 30 THEN 40 ELSE 20 END;

  -- 7. Expected scores
  v_exp_winner := 1.0 / (1.0 + power(10.0, (v_loser_r - v_winner_r)::numeric / 400.0));
  v_exp_loser  := 1.0 / (1.0 + power(10.0, (v_winner_r - v_loser_r)::numeric / 400.0));

  -- 8. New ratings
  v_new_winner := v_winner_r + round(v_k_winner * (1.0 - v_exp_winner))::integer;
  v_new_loser  := v_loser_r  + round(v_k_loser  * (0.0 - v_exp_loser))::integer;
  v_delta_w    := v_new_winner - v_winner_r;
  v_delta_l    := v_new_loser  - v_loser_r;

  -- 9. Update player_ratings
  UPDATE public.player_ratings SET
    rating       = v_new_winner,
    games_played = games_played + 1,
    wins         = wins + 1,
    peak_rating  = GREATEST(peak_rating, v_new_winner),
    updated_at   = now()
  WHERE player_id = p_winner_id AND game_mode = v_game.game_mode;

  UPDATE public.player_ratings SET
    rating       = v_new_loser,
    games_played = games_played + 1,
    losses       = losses + 1,
    updated_at   = now()
  WHERE player_id = v_loser_id AND game_mode = v_game.game_mode;

  -- 10. Insert rating_history for both players
  INSERT INTO public.rating_history
    (player_id, game_mode, game_id, rating_before, rating_after, rating_delta, opponent_id, result)
  VALUES
    (p_winner_id, v_game.game_mode, p_game_id, v_winner_r, v_new_winner, v_delta_w, v_loser_id, 'win'),
    (v_loser_id,  v_game.game_mode, p_game_id, v_loser_r,  v_new_loser,  v_delta_l, p_winner_id, 'loss');

  -- 11. Return the changes
  RETURN jsonb_build_object(
    'winner', jsonb_build_object(
      'player_id', p_winner_id,
      'old_rating', v_winner_r,
      'new_rating', v_new_winner,
      'delta', v_delta_w
    ),
    'loser', jsonb_build_object(
      'player_id', v_loser_id,
      'old_rating', v_loser_r,
      'new_rating', v_new_loser,
      'delta', v_delta_l
    )
  );
END;
$$;

ALTER FUNCTION public.update_ratings_on_game_end(integer, uuid) OWNER TO "postgres";

GRANT EXECUTE ON FUNCTION public.update_ratings_on_game_end(integer, uuid)
  TO authenticated;
