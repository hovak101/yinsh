-- New profile columns
ALTER TABLE public.user_info
  ADD COLUMN IF NOT EXISTS display_name text,
  ADD COLUMN IF NOT EXISTS bio text,
  ADD COLUMN IF NOT EXISTS avatar_url text;

-- Users can update their own row
CREATE POLICY "Users can update own info"
  ON public.user_info FOR UPDATE TO authenticated
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);

-- Anyone can view anyone's friendships (for profile pages)
CREATE POLICY "Anyone can view friendships"
  ON public.friends FOR SELECT
  USING (true);
