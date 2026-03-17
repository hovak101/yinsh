-- Fix foreign keys referencing auth.users to use ON DELETE CASCADE
-- so deleting a user cascades cleanly through all dependent tables.

-- friends.friend_a
ALTER TABLE public.friends DROP CONSTRAINT friends_friend_a_fkey;
ALTER TABLE public.friends ADD CONSTRAINT friends_friend_a_fkey
  FOREIGN KEY (friend_a) REFERENCES auth.users(id) ON DELETE CASCADE;

-- friends.friend_b
ALTER TABLE public.friends DROP CONSTRAINT friends_friend_b_fkey;
ALTER TABLE public.friends ADD CONSTRAINT friends_friend_b_fkey
  FOREIGN KEY (friend_b) REFERENCES auth.users(id) ON DELETE CASCADE;

-- games.white_player_id
ALTER TABLE public.games DROP CONSTRAINT games_white_player_id_fkey;
ALTER TABLE public.games ADD CONSTRAINT games_white_player_id_fkey
  FOREIGN KEY (white_player_id) REFERENCES auth.users(id) ON DELETE CASCADE;

-- games.black_player_id
ALTER TABLE public.games DROP CONSTRAINT games_black_player_id_fkey;
ALTER TABLE public.games ADD CONSTRAINT games_black_player_id_fkey
  FOREIGN KEY (black_player_id) REFERENCES auth.users(id) ON DELETE CASCADE;

-- games.winner_id
ALTER TABLE public.games DROP CONSTRAINT games_winner_id_fkey;
ALTER TABLE public.games ADD CONSTRAINT games_winner_id_fkey
  FOREIGN KEY (winner_id) REFERENCES auth.users(id) ON DELETE CASCADE;

-- friend_requests.sender_id
ALTER TABLE public.friend_requests DROP CONSTRAINT friend_requests_sender_id_fkey;
ALTER TABLE public.friend_requests ADD CONSTRAINT friend_requests_sender_id_fkey
  FOREIGN KEY (sender_id) REFERENCES auth.users(id) ON DELETE CASCADE;

-- friend_requests.receiver_id
ALTER TABLE public.friend_requests DROP CONSTRAINT friend_requests_receiver_id_fkey;
ALTER TABLE public.friend_requests ADD CONSTRAINT friend_requests_receiver_id_fkey
  FOREIGN KEY (receiver_id) REFERENCES auth.users(id) ON DELETE CASCADE;

-- rating_history.opponent_id
ALTER TABLE public.rating_history DROP CONSTRAINT rating_history_opponent_id_fkey;
ALTER TABLE public.rating_history ADD CONSTRAINT rating_history_opponent_id_fkey
  FOREIGN KEY (opponent_id) REFERENCES auth.users(id) ON DELETE CASCADE;
