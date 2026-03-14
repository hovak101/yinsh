DROP POLICY "Senders can cancel pending requests" ON public.friend_requests;

CREATE POLICY "Users can delete own requests"
  ON public.friend_requests FOR DELETE TO authenticated
  USING (auth.uid() = sender_id OR auth.uid() = receiver_id);
