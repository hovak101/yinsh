import { createClient } from '@/lib/supabase/server';
import FriendList from '@/components/friends/friend-list';

export default async function FriendsPage() {
  const supabase = await createClient();

  const { data: { user } } = await supabase.auth.getUser();

  let friends: { id: string; username: string }[] = [];

  if (user) {
    const { data: friendships } = await supabase
      .from('friends')
      .select('friend_a, friend_b')
      .or(`friend_a.eq.${user.id},friend_b.eq.${user.id}`);

    if (friendships && friendships.length > 0) {
      const friendIds = friendships.map(f =>
        f.friend_a === user.id ? f.friend_b : f.friend_a
      );

      const { data: userInfos } = await supabase
        .from('user_info')
        .select('id, username')
        .in('id', friendIds);

      friends = userInfos ?? [];
    }
  }

  return (
    <main style={{ padding: '2rem', maxWidth: '480px', margin: '0 auto' }}>
      <h1>Friends</h1>
      <FriendList friends={friends} />
    </main>
  );
}
