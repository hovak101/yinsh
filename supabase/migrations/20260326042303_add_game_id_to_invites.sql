-- Add game_id to game_invites so games are created when the invite is sent
ALTER TABLE "public"."game_invites"
  ADD COLUMN "game_id" integer REFERENCES "public"."games"("id") ON DELETE CASCADE;
