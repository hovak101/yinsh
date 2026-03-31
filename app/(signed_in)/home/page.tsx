import { createClient } from '@/lib/supabase/server';
import { redirect } from 'next/navigation';
import Link from 'next/link';
import Image from 'next/image';
import { Button } from '@/components/ui/button';
import { BookUser, Swords, GraduationCap } from 'lucide-react';
import InlineSearchBar from '@/components/search/inline-search-bar';
import FriendLeaderboard from '@/components/home/friend-leaderboard';
import HomeNotificationsClient from '@/components/home/home-notifications-client';
import ActiveGamesList from '@/components/home/active-games-list';
import type { ActiveGame } from '@/components/home/active-games-list';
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
    .select('id, sender_id, receiver_id, sender_color, created_at, time_control_ms')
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

  // Fetch active games (in_progress or waiting_for_opponent)
  const { data: rawActiveGames } = await supabase
    .from('games')
    .select('id, status, white_player_id, black_player_id')
    .or(`white_player_id.eq.${user.id},black_player_id.eq.${user.id}`)
    .in('status', ['in_progress', 'waiting_for_opponent']);

  // Batch-fetch usernames for game invite senders + active game opponents
  const gameInviteSenderIds = (rawGameInvites ?? []).map((i) => i.sender_id);
  const friendRequestSenderIds = (rawFriendRequests ?? []).map((r) => r.sender_id);
  const activeGameOpponentIds = (rawActiveGames ?? []).map(g =>
    g.white_player_id === user.id ? g.black_player_id : g.white_player_id
  );
  const allIds = [...new Set([...gameInviteSenderIds, ...friendRequestSenderIds, ...activeGameOpponentIds])];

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
      time_control_ms: inv.time_control_ms ?? null,
    };
  });

  const initialFriendRequests = (rawFriendRequests ?? []).map((req) => ({
    id: req.id,
    username: userMap.get(req.sender_id)?.username ?? 'Unknown',
  }));

  const initialActiveGames: ActiveGame[] = (rawActiveGames ?? []).map((g) => {
    const oppId = g.white_player_id === user.id ? g.black_player_id : g.white_player_id;
    const opp = userMap.get(oppId);
    return {
      id: g.id,
      status: g.status ?? 'in_progress',
      opponent_id: oppId,
      opponent_username: opp?.username ?? 'Unknown',
      opponent_avatar_url: opp?.avatar_url ?? null,
    };
  });

  const hasActiveGame = initialActiveGames.length > 0;

  // --- Leaderboard data ---
  // 1. Fetch friend IDs
  const { data: friendships } = await supabase
    .from('friends')
    .select('friend_a, friend_b')
    .or(`friend_a.eq.${user.id},friend_b.eq.${user.id}`);

  const friendIds = (friendships ?? []).map(f =>
    f.friend_a === user.id ? f.friend_b : f.friend_a
  );
  const leaderboardIds = [user.id, ...friendIds];

  // 2. Fetch user_info for all leaderboard players
  const { data: leaderboardUsers } = await supabase
    .from('user_info')
    .select('id, username, avatar_url')
    .in('id', leaderboardIds);

  // 3. Fetch current ratings (standard mode)
  const { data: leaderboardRatings } = await supabase
    .from('player_ratings')
    .select('player_id, rating')
    .in('player_id', leaderboardIds)
    .eq('game_mode', 'standard');

  // 4. Fetch weekly rating_history entries
  const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
  const { data: weeklyHistory } = await supabase
    .from('rating_history')
    .select('player_id, rating_delta')
    .in('player_id', leaderboardIds)
    .eq('game_mode', 'standard')
    .gte('created_at', weekAgo);

  // 5. Aggregate and build leaderboard entries
  const lbUserMap = new Map((leaderboardUsers ?? []).map(u => [u.id, u]));
  const ratingMap = new Map((leaderboardRatings ?? []).map(r => [r.player_id, r.rating]));

  const weeklyDeltaMap = new Map<string, number>();
  for (const entry of weeklyHistory ?? []) {
    weeklyDeltaMap.set(entry.player_id, (weeklyDeltaMap.get(entry.player_id) ?? 0) + entry.rating_delta);
  }

  const leaderboardEntries = leaderboardIds
    .map(id => ({
      player_id: id,
      username: lbUserMap.get(id)?.username ?? 'Unknown',
      avatar_url: lbUserMap.get(id)?.avatar_url ?? null,
      elo: ratingMap.get(id) ?? 1200,
      weekly_delta: weeklyDeltaMap.get(id) ?? 0,
      is_self: id === user.id,
    }))
    .sort((a, b) => b.weekly_delta - a.weekly_delta)
    .map((entry, i) => ({ ...entry, rank: i + 1 }));

  const displayName = userInfo?.display_name ?? userInfo?.username ?? '?';
  const username = userInfo?.username ?? '';
  const initial = displayName[0]?.toUpperCase() ?? '?';

  return (
    <div className="flex flex-col gap-4 md:grid md:grid-cols-2 lg:grid-cols-3 lg:gap-4 lg:h-[calc(100vh-2.5rem)]">

      {/* Column 1: Profile + Friend Leaderboard */}
      <div className="flex flex-col gap-4 min-h-0 order-1">
        {/* Profile */}
        <div className="bg-card rounded-2xl shadow-lg">
          <Link
            href={`/member/${username}`}
            className="flex flex-row items-center gap-3 p-4 rounded-2xl hover:bg-secondary/60 transition-colors"
          >
            {userInfo?.avatar_url ? (
              <Image
                src={userInfo.avatar_url}
                alt={displayName}
                width={128}
                height={128}
                className="h-16 w-16 rounded-full object-cover flex-shrink-0"
              />
            ) : (
              <div className="h-16 w-16 rounded-full bg-primary/20 text-primary flex items-center justify-center text-2xl font-bold flex-shrink-0">
                {initial}
              </div>
            )}
            <span className="font-semibold tracking-tight text-sm truncate">
              {username}
            </span>
          </Link>
        </div>

        {/* Friend Leaderboard */}
        <div className="flex-1 min-h-0 flex flex-col">
          <FriendLeaderboard entries={leaderboardEntries} />
        </div>
      </div>

      {/* Column 2: Actions */}
      <div className="flex flex-col gap-3 order-first md:order-none">
        <div className="bg-card rounded-2xl p-4 shadow-lg flex flex-col gap-3">
          <InlineSearchBar />
          <Button variant="outline" size="lg" className="w-full" asChild>
            <Link href="/friends">
              <BookUser className="h-4 w-4 mr-2" /> Friends
            </Link>
          </Button>
          {hasActiveGame ? (
            <Button size="lg" className="w-full" asChild>
              <Link href={`/game/${initialActiveGames[0].id}`}>
                <Swords className="h-4 w-4 mr-2" /> Resume Game
              </Link>
            </Button>
          ) : (
            <Button size="lg" className="w-full" asChild>
              <Link href="/game/create">
                <Swords className="h-4 w-4 mr-2" /> Create Game
              </Link>
            </Button>
          )}
        </div>
        <Link
          href="/tutorial"
          className="flex items-center justify-center gap-2 py-2 text-sm font-medium text-white/70 hover:text-white/90 transition-colors"
        >
          <GraduationCap className="h-4 w-4" /> Learn to Play
        </Link>
        <ActiveGamesList userId={user.id} initialGames={initialActiveGames} />
      </div>

      {/* Column 3: Notifications */}
      <div className="bg-card rounded-2xl p-4 shadow-lg min-h-0 order-2 md:col-span-2 lg:col-span-1">
        <HomeNotificationsClient
          userId={user.id}
          initialGameInvites={initialGameInvites}
          initialFriendRequests={initialFriendRequests}
        />
      </div>

    </div>
  );
}
