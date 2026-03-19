import { createClient } from '@/lib/supabase/server';
import { redirect } from 'next/navigation';
import Link from 'next/link';
import { Button } from "@/components/ui/button";
import { BookUser } from 'lucide-react';
import GameInvitesClient, { type GameInvite } from '@/components/game-invites/game-invites-client';

export default async function HomePage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect('/auth/login');

  // Fetch pending game invites received by this user
  const { data: rawIncoming } = await supabase
    .from('game_invites')
    .select('id, sender_id, receiver_id, sender_color, created_at')
    .eq('receiver_id', user.id)
    .eq('status', 'pending')
    .order('created_at', { ascending: false });

  // Fetch pending game invites sent by this user
  const { data: rawOutgoing } = await supabase
    .from('game_invites')
    .select('id, sender_id, receiver_id, sender_color, created_at')
    .eq('sender_id', user.id)
    .eq('status', 'pending')
    .order('created_at', { ascending: false });

  // Gather user IDs to look up
  const userIds = new Set<string>();
  for (const inv of rawIncoming ?? []) userIds.add(inv.sender_id);
  for (const inv of rawOutgoing ?? []) userIds.add(inv.receiver_id);

  // Batch fetch user info
  const userMap = new Map<string, { username: string; avatar_url: string | null }>();
  if (userIds.size > 0) {
    const { data: users } = await supabase
      .from('user_info')
      .select('id, username, avatar_url')
      .in('id', [...userIds]);
    for (const u of users ?? []) {
      userMap.set(u.id, { username: u.username, avatar_url: u.avatar_url });
    }
  }

  const mapInvite = (inv: { id: number; sender_id: string; receiver_id: string; sender_color: string; created_at: string }, lookupId: string): GameInvite => {
    const info = userMap.get(lookupId) ?? { username: 'Unknown', avatar_url: null };
    return {
      id: inv.id,
      sender_id: inv.sender_id,
      receiver_id: inv.receiver_id,
      sender_color: inv.sender_color,
      opponent_username: info.username,
      opponent_avatar_url: info.avatar_url,
      created_at: inv.created_at,
    };
  };

  const initialIncoming: GameInvite[] = (rawIncoming ?? []).map((inv) => mapInvite(inv, inv.sender_id));
  const initialOutgoing: GameInvite[] = (rawOutgoing ?? []).map((inv) => mapInvite(inv, inv.receiver_id));

  return (
    <div className="flex flex-col items-center justify-center h-full gap-6">
      <GameInvitesClient
        userId={user.id}
        initialIncoming={initialIncoming}
        initialOutgoing={initialOutgoing}
      />
      <Button variant="outline" size="lg" asChild>
        <Link href="/friends">
          <BookUser /> Friends
        </Link>
      </Button>
    </div>
  );
}
