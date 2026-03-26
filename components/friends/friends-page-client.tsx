'use client';

import { useEffect, useState, useCallback } from 'react';
import { createClient } from '@/lib/supabase/client';
import FriendList from './friend-list';
import FriendRequests from './friend-requests';

interface Friend {
  id: string;
  username: string;
  avatar_url: string | null;
}

interface FriendRequest {
  id: number;
  username: string;
}

interface FriendsPageClientProps {
  userId: string;
  initialFriends: Friend[];
  initialIncoming: FriendRequest[];
  initialOutgoing: FriendRequest[];
}

export default function FriendsPageClient({
  userId,
  initialFriends,
  initialIncoming,
  initialOutgoing,
}: FriendsPageClientProps) {
  const [friends, setFriends] = useState(initialFriends);
  const [incoming, setIncoming] = useState(initialIncoming);
  const [outgoing, setOutgoing] = useState(initialOutgoing);

  const fetchUserInfo = useCallback(async (id: string): Promise<{ username: string; avatar_url: string | null }> => {
    const supabase = createClient();
    const { data } = await supabase
      .from('user_info')
      .select('username, avatar_url')
      .eq('id', id)
      .maybeSingle();
    return { username: data?.username ?? 'Unknown', avatar_url: data?.avatar_url ?? null };
  }, []);

  useEffect(() => {
    const supabase = createClient();

    const channel = supabase
      .channel(`friends:${userId}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'friend_requests' },
        async (payload) => {
          const row = payload.new as {
            id: number;
            sender_id: string;
            receiver_id: string;
            status: string;
          };

          if (row.status !== 'pending') return;

          if (row.receiver_id === userId) {
            const { username } = await fetchUserInfo(row.sender_id);
            setIncoming((prev) => {
              if (prev.some((r) => r.id === row.id)) return prev;
              return [...prev, { id: row.id, username }];
            });
          } else if (row.sender_id === userId) {
            const { username } = await fetchUserInfo(row.receiver_id);
            setOutgoing((prev) => {
              if (prev.some((r) => r.id === row.id)) return prev;
              return [...prev, { id: row.id, username }];
            });
          }
        }
      )
      .on(
        'postgres_changes',
        { event: 'DELETE', schema: 'public', table: 'friend_requests' },
        (payload) => {
          const oldId = (payload.old as { id: number }).id;
          setIncoming((prev) => prev.filter((r) => r.id !== oldId));
          setOutgoing((prev) => prev.filter((r) => r.id !== oldId));
        }
      )
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'friends' },
        async (payload) => {
          const row = payload.new as {
            id: number;
            friend_a: string;
            friend_b: string;
          };

          const otherId =
            row.friend_a === userId ? row.friend_b : row.friend_b === userId ? row.friend_a : null;

          if (!otherId) return;

          const { username, avatar_url } = await fetchUserInfo(otherId);
          setFriends((prev) => {
            if (prev.some((f) => f.id === otherId)) return prev;
            return [...prev, { id: otherId, username, avatar_url }];
          });

          // Clear any matching friend request now that the friendship exists
          setOutgoing((prev) => prev.filter((r) => r.username !== username));
          setIncoming((prev) => prev.filter((r) => r.username !== username));
        }
      )
      .on(
        'postgres_changes',
        { event: 'DELETE', schema: 'public', table: 'friends' },
        (payload) => {
          const old = payload.old as { friend_a?: string; friend_b?: string };
          const otherId =
            old.friend_a === userId ? old.friend_b :
            old.friend_b === userId ? old.friend_a : null;

          if (!otherId) return;

          setFriends((prev) => prev.filter((f) => f.id !== otherId));
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [userId, fetchUserInfo]);

  const handleAccept = async (requestId: number) => {
    setIncoming((prev) => prev.filter((r) => r.id !== requestId));

    const res = await fetch('/api/friend-requests', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ request_id: requestId, action: 'accept' }),
    });

    if (!res.ok) {
      // Re-fetch would be ideal, but the realtime will correct state anyway
    }
  };

  const handleReject = async (requestId: number) => {
    setIncoming((prev) => prev.filter((r) => r.id !== requestId));

    await fetch('/api/friend-requests', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ request_id: requestId, action: 'reject' }),
    });
  };

  const handleCancel = async (requestId: number) => {
    setOutgoing((prev) => prev.filter((r) => r.id !== requestId));

    await fetch('/api/friend-requests', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ request_id: requestId }),
    });
  };

  return (
    <div className="flex flex-col gap-4">
      <FriendRequests
        incoming={incoming}
        outgoing={outgoing}
        onAccept={handleAccept}
        onReject={handleReject}
        onCancel={handleCancel}
      />
      <FriendList friends={friends} />
    </div>
  );
}
