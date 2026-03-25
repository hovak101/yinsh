import { createClient } from '@/lib/supabase/server';
import { redirect } from 'next/navigation';
import Link from 'next/link';
import Image from 'next/image';
import { Button } from '@/components/ui/button';
import { BookUser, Swords } from 'lucide-react';
import SearchBar from '@/components/search/search-bar';
import FriendLeaderboard from '@/components/home/friend-leaderboard';
import HomeNotificationsClient from '@/components/home/home-notifications-client';
import type { GameInvite } from '@/components/game-invites/game-invites-client';

export default async function HomePage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect('/auth/login');

  // Fetch current user profile
  const { data: userInfo } = await supabase
    .from('user_info')
    .select('id, username, display_name, avatar_url')
    .eq('id', user.id)
    .single();

  // Fetch incoming game invites
  const { data: rawGameInvites } = await supabase
    .from('game_invites')
    .select('id, sender_id, receiver_id, sender_color, created_at')
    .eq('receiver_id', user.id)
    .eq('status', 'pending')
    .order('created_at', { ascending: false });

  // Fetch incoming friend requests
  const { data: rawFriendRequests } = await supabase
    .from('friend_requests')
    .select('id, sender_id')
    .eq('receiver_id', user.id)
    .eq('status', 'pending')
    .order('created_at', { ascending: false });

  // Batch-fetch usernames for game invite senders
  const gameInviteSenderIds = (rawGameInvites ?? []).map((i) => i.sender_id);
  const friendRequestSenderIds = (rawFriendRequests ?? []).map((r) => r.sender_id);
  const allIds = [...new Set([...gameInviteSenderIds, ...friendRequestSenderIds])];

  const userMap = new Map<string, { username: string; avatar_url: string | null }>();
  if (allIds.length > 0) {
    const { data: users } = await supabase
      .from('user_info')
      .select('id, username, avatar_url')
      .in('id', allIds);
    for (const u of users ?? []) {
      userMap.set(u.id, { username: u.username, avatar_url: u.avatar_url });
    }
  }

  const initialGameInvites: GameInvite[] = (rawGameInvites ?? []).map((inv) => {
    const info = userMap.get(inv.sender_id) ?? { username: 'Unknown', avatar_url: null };
    return {
      id: inv.id,
      sender_id: inv.sender_id,
      receiver_id: inv.receiver_id,
      sender_color: inv.sender_color,
      opponent_username: info.username,
      opponent_avatar_url: info.avatar_url,
      created_at: inv.created_at,
    };
  });

  const initialFriendRequests = (rawFriendRequests ?? []).map((req) => ({
    id: req.id,
    username: userMap.get(req.sender_id)?.username ?? 'Unknown',
  }));

  const displayName = userInfo?.display_name ?? userInfo?.username ?? '?';
  const username = userInfo?.username ?? '';
  const initial = displayName[0]?.toUpperCase() ?? '?';

  return (
    <div className="grid grid-cols-3 gap-4 h-[calc(100vh-2.5rem)]">

      {/* Column 1: Profile + Friend Leaderboard */}
      <div className="bg-card rounded-2xl p-4 shadow-sm flex flex-col gap-4 min-h-0">
        {/* Profile */}
        <Link
          href={`/member/${username}`}
          className="flex flex-col items-center gap-2 p-3 rounded-xl hover:bg-secondary/60 transition-colors"
        >
          {userInfo?.avatar_url ? (
            <Image
              src={userInfo.avatar_url}
              alt={displayName}
              width={64}
              height={64}
              className="h-16 w-16 rounded-full object-cover"
            />
          ) : (
            <div className="h-16 w-16 rounded-full bg-primary/20 text-primary flex items-center justify-center text-2xl font-bold">
              {initial}
            </div>
          )}
          <span className="font-semibold tracking-tight text-sm w-full text-center truncate">
            @{username}
          </span>
        </Link>

        {/* Friend Leaderboard */}
        <FriendLeaderboard />
      </div>

      {/* Column 2: Actions */}
      <div className="bg-card rounded-2xl p-4 shadow-sm flex flex-col gap-3">
        <SearchBar />
        <Button variant="outline" size="lg" className="w-full" asChild>
          <Link href="/friends">
            <BookUser className="h-4 w-4 mr-2" /> Friends
          </Link>
        </Button>
        <Button size="lg" className="w-full" asChild>
          <Link href="/game/create">
            <Swords className="h-4 w-4 mr-2" /> Create Game
          </Link>
        </Button>
      </div>

      {/* Column 3: Notifications */}
      <div className="bg-card rounded-2xl p-4 shadow-sm min-h-0">
        <HomeNotificationsClient
          userId={user.id}
          initialGameInvites={initialGameInvites}
          initialFriendRequests={initialFriendRequests}
        />
      </div>

    </div>
  );
}
