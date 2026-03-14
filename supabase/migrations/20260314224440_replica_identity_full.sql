-- Enable REPLICA IDENTITY FULL on friend_requests and friends tables
-- so Supabase Realtime DELETE events include all columns (needed for RLS evaluation)
ALTER TABLE public.friend_requests REPLICA IDENTITY FULL;
ALTER TABLE public.friends REPLICA IDENTITY FULL;
