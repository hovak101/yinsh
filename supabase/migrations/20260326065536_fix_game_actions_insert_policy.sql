-- Fix: old policy required games.status = 'pending', but games now use 'in_progress'
-- Use IF EXISTS since the policy name contains a newline and may not match exactly
DROP POLICY IF EXISTS "Players can only insert moves into their own
   games" ON "public"."game_actions";
DROP POLICY IF EXISTS "Players can only insert moves into their own games" ON "public"."game_actions";

CREATE POLICY "Players can insert moves into active games"
  ON "public"."game_actions" FOR INSERT
  WITH CHECK ((EXISTS (
    SELECT 1 FROM "public"."games"
    WHERE games.id = game_actions.game_id
      AND (games.white_player_id = auth.uid() OR games.black_player_id = auth.uid())
      AND games.status = 'in_progress'
  )));
