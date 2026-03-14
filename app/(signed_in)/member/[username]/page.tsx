import { notFound } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import ProfileView from '@/components/profile/profile-view';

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

  return (
    <ProfileView
      profile={profile}
      friends={friends}
      isOwnProfile={isOwnProfile}
      isFriend={isFriend}
      userId={user?.id ?? null}
    />
  );
}
