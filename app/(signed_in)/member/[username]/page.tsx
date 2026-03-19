import { notFound } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import ProfileView from '@/components/profile/profile-view';
import { getPlayerRatings, getActiveGameModes, getRatingHistory, DEFAULT_RATING } from '@/lib/elo';

interface Props {
  params: Promise<{ username: string }>;
}

export default async function ProfilePage({ params }: Props) {
  const { username } = await params;
  const supabase = await createClient();

  // Get the viewed user's profile
  const { data: profile } = await supabase
    .from('user_info')
    .select('id, username, display_name, bio, avatar_url, created_at')
    .ilike('username', username)
    .single();

  if (!profile) {
    notFound();
  }

  // Get current auth user to determine if this is own profile
  const { data: { user } } = await supabase.auth.getUser();
  const isOwnProfile = user?.id === profile.id;

  // Check if current user is friends with viewed user
  let isFriend = false;
  if (user && !isOwnProfile) {
    const [a, b] = [user.id, profile.id].sort();
    const { data: friendship } = await supabase
      .from('friends')
      .select('friend_a')
      .eq('friend_a', a)
      .eq('friend_b', b)
      .maybeSingle();
    isFriend = !!friendship;
  }

  // Fetch the viewed user's friends
  const { data: friendships } = await supabase
    .from('friends')
    .select('friend_a, friend_b')
    .or(`friend_a.eq.${profile.id},friend_b.eq.${profile.id}`);

  let friends: { id: string; username: string }[] = [];

  if (friendships && friendships.length > 0) {
    const friendIds = friendships.map(f =>
      f.friend_a === profile.id ? f.friend_b : f.friend_a
    );

    const { data: friendInfos } = await supabase
      .from('user_info')
      .select('id, username')
      .in('id', friendIds);

    friends = friendInfos ?? [];
  }

  const [ratings, gameModes, ratingHistory] = await Promise.all([
    getPlayerRatings(supabase, profile.id),
    getActiveGameModes(supabase),
    getRatingHistory(supabase, profile.id),
  ]);

  // Resolve opponent usernames for game history
  const opponentIds = [...new Set(ratingHistory.map(e => e.opponent_id))];
  let opponentMap: Record<string, string> = {};
  if (opponentIds.length > 0) {
    const { data: opponents } = await supabase
      .from('user_info')
      .select('id, username')
      .in('id', opponentIds);
    if (opponents) {
      opponentMap = Object.fromEntries(opponents.map(o => [o.id, o.username]));
    }
  }

  const gameHistory = ratingHistory.map(entry => ({
    ...entry,
    opponentUsername: opponentMap[entry.opponent_id] ?? 'Unknown',
  }));

  // For each active game mode, use existing rating or synthesize a default
  const mergedRatings = gameModes.map(mode => {
    const existing = ratings.find(r => r.game_mode === mode.id);
    if (existing) return existing;
    return {
      player_id: profile.id,
      game_mode: mode.id,
      rating: DEFAULT_RATING,
      games_played: 0,
      wins: 0,
      losses: 0,
      peak_rating: DEFAULT_RATING,
      updated_at: new Date().toISOString(),
    };
  });

  return (
    <ProfileView
      profile={profile}
      friends={friends}
      ratings={mergedRatings}
      gameModes={gameModes}
      gameHistory={gameHistory}
      ratingHistory={ratingHistory}
      isOwnProfile={isOwnProfile}
      isFriend={isFriend}
      userId={user?.id ?? null}
    />
  );
}
