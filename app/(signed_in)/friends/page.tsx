import { createClient } from '@/lib/supabase/server';
import FriendsPageClient from '@/components/friends/friends-page-client';

export default async function FriendsPage() {
  const supabase = await createClient();

  const { data: { user } } = await supabase.auth.getUser();

  let friends: { id: string; username: string; avatar_url: string | null }[] = [];
  let incoming: { id: number; username: string }[] = [];
  let outgoing: { id: number; username: string }[] = [];

  if (user) {
    // Fetch friends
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
        .select('id, username, avatar_url')
        .in('id', friendIds);

      friends = userInfos ?? [];
    }

    // Fetch incoming friend requests
    const { data: incomingReqs } = await supabase
      .from('friend_requests')
      .select('id, sender_id')
      .eq('receiver_id', user.id)
      .eq('status', 'pending');

    if (incomingReqs && incomingReqs.length > 0) {
      const senderIds = incomingReqs.map(r => r.sender_id);
      const { data: senderInfos } = await supabase
        .from('user_info')
        .select('id, username')
        .in('id', senderIds);

      const senderMap = new Map((senderInfos ?? []).map(u => [u.id, u.username]));
      incoming = incomingReqs.map(r => ({
        id: r.id,
        username: senderMap.get(r.sender_id) ?? 'Unknown',
      }));
    }

    // Fetch outgoing friend requests
    const { data: outgoingReqs } = await supabase
      .from('friend_requests')
      .select('id, receiver_id')
      .eq('sender_id', user.id)
      .eq('status', 'pending');

    if (outgoingReqs && outgoingReqs.length > 0) {
      const receiverIds = outgoingReqs.map(r => r.receiver_id);
      const { data: receiverInfos } = await supabase
        .from('user_info')
        .select('id, username')
        .in('id', receiverIds);

      const receiverMap = new Map((receiverInfos ?? []).map(u => [u.id, u.username]));
      outgoing = outgoingReqs.map(r => ({
        id: r.id,
        username: receiverMap.get(r.receiver_id) ?? 'Unknown',
      }));
    }
  }

  if (!user) {
    return null;
  }

  return (
    <main className="px-4 md:px-8 py-8 max-w-3xl mx-auto">
      <div className="bg-card rounded-2xl p-6 shadow-sm">
        <FriendsPageClient
          userId={user.id}
          initialFriends={friends}
          initialIncoming={incoming}
          initialOutgoing={outgoing}
        />
      </div>
    </main>
  );
}
