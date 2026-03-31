-- Add time control columns to games table
ALTER TABLE "public"."games"
  ADD COLUMN "time_control_ms" integer,  -- total time per player in milliseconds (NULL = untimed)
  ADD COLUMN "white_time_remaining_ms" integer,  -- white's remaining time
  ADD COLUMN "black_time_remaining_ms" integer,  -- black's remaining time
  ADD COLUMN "last_move_at" timestamp with time zone;  -- when the last move was made (for calculating elapsed time)

-- Add time_control to game_invites so the invitee can see the time setting
ALTER TABLE "public"."game_invites"
  ADD COLUMN "time_control_ms" integer;  -- NULL = untimed
