'use client';

import { useEffect, useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { Bell } from 'lucide-react';
import type { GameInvite } from '@/components/game-invites/game-invites-client';
import GameInviteList from '@/components/game-invites/game-invite-list';
import FriendRequests from '@/components/friends/friend-requests';

interface FriendRequest {
  id: number;
  username: string;
}

interface HomeNotificationsClientProps {
  userId: string;
  initialGameInvites: GameInvite[];
  initialFriendRequests: FriendRequest[];
}

export default function HomeNotificationsClient({
  userId,
  initialGameInvites,
  initialFriendRequests,
}: HomeNotificationsClientProps) {
  const [gameInvites, setGameInvites] = useState(initialGameInvites);
  const [friendRequests, setFriendRequests] = useState(initialFriendRequests);
  const [loadingGameId, setLoadingGameId] = useState<number | null>(null);
  const router = useRouter();

  const fetchUserInfo = useCallback(async (id: string) => {
    const supabase = createClient();
    const { data } = await supabase
      .from('user_info')
      .select('username, avatar_url')
      .eq('id', id)
      .maybeSingle();
    return { username: data?.username ?? 'Unknown', avatar_url: data?.avatar_url ?? null };
  }, []);

  // Re-fetch all notification data from DB (catches missed realtime events)
  const refetch = useCallback(async () => {
    const supabase = createClient();

    const [{ data: rawInvites }, { data: rawRequests }] = await Promise.all([
      supabase
        .from('game_invites')
        .select('id, sender_id, receiver_id, sender_color, created_at, time_control_ms')
        .eq('receiver_id', userId)
        .eq('status', 'pending')
        .order('created_at', { ascending: false }),
      supabase
        .from('friend_requests')
        .select('id, sender_id')
        .eq('receiver_id', userId)
        .eq('status', 'pending')
        .order('created_at', { ascending: false }),
    ]);

    const allSenderIds = [
      ...(rawInvites ?? []).map(i => i.sender_id),
      ...(rawRequests ?? []).map(r => r.sender_id),
    ];
    const uniqueIds = [...new Set(allSenderIds)];

    const userMap = new Map<string, { username: string; avatar_url: string | null }>();
    if (uniqueIds.length > 0) {
      const { data: users } = await supabase
        .from('user_info')
        .select('id, username, avatar_url')
        .in('id', uniqueIds);
      for (const u of users ?? []) {
        userMap.set(u.id, { username: u.username, avatar_url: u.avatar_url });
      }
    }

    setGameInvites((rawInvites ?? []).map(inv => ({
      id: inv.id,
      sender_id: inv.sender_id,
      receiver_id: inv.receiver_id,
      sender_color: inv.sender_color,
      opponent_username: userMap.get(inv.sender_id)?.username ?? 'Unknown',
      opponent_avatar_url: userMap.get(inv.sender_id)?.avatar_url ?? null,
      created_at: inv.created_at,
      time_control_ms: inv.time_control_ms ?? null,
    })));

    setFriendRequests((rawRequests ?? []).map(req => ({
      id: req.id,
      username: userMap.get(req.sender_id)?.username ?? 'Unknown',
    })));
  }, [userId]);

  useEffect(() => {
    const supabase = createClient();

    const channel = supabase
      .channel(`home-notifications:${userId}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'game_invites' },
        async (payload) => {
          const row = payload.new as {
            id: number; sender_id: string; receiver_id: string;
            sender_color: string; status: string; created_at: string;
            time_control_ms: number | null;
          };
          if (row.status !== 'pending' || row.receiver_id !== userId) return;
          const { username, avatar_url } = await fetchUserInfo(row.sender_id);
          setGameInvites((prev) => {
            if (prev.some((i) => i.id === row.id)) return prev;
            return [...prev, {
              id: row.id, sender_id: row.sender_id, receiver_id: row.receiver_id,
              sender_color: row.sender_color, opponent_username: username,
              opponent_avatar_url: avatar_url, created_at: row.created_at,
              time_control_ms: row.time_control_ms ?? null,
            }];
          });
        }
      )
      .on(
        'postgres_changes',
        { event: 'DELETE', schema: 'public', table: 'game_invites' },
        (payload) => {
          const oldId = (payload.old as { id: number }).id;
          setGameInvites((prev) => prev.filter((i) => i.id !== oldId));
        }
      )
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'game_invites' },
        (payload) => {
          const row = payload.new as { id: number; status: string };
          if (row.status !== 'pending') {
            setGameInvites((prev) => prev.filter((i) => i.id !== row.id));
          }
        }
      )
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'friend_requests' },
        async (payload) => {
          const row = payload.new as {
            id: number; sender_id: string; receiver_id: string; status: string;
          };
          if (row.status !== 'pending' || row.receiver_id !== userId) return;
          const { username } = await fetchUserInfo(row.sender_id);
          setFriendRequests((prev) => {
            if (prev.some((r) => r.id === row.id)) return prev;
            return [...prev, { id: row.id, username }];
          });
        }
      )
      .on(
        'postgres_changes',
        { event: 'DELETE', schema: 'public', table: 'friend_requests' },
        (payload) => {
          const oldId = (payload.old as { id: number }).id;
          setFriendRequests((prev) => prev.filter((r) => r.id !== oldId));
        }
      )
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          refetch();
        }
      });

    return () => { supabase.removeChannel(channel); };
  }, [userId, fetchUserInfo, refetch]);

  // Polling fallback: re-fetch every 30s in case realtime silently disconnects
  useEffect(() => {
    const id = setInterval(refetch, 30_000);
    return () => clearInterval(id);
  }, [refetch]);

  const handleAcceptGame = async (inviteId: number) => {
    setLoadingGameId(inviteId);
    const res = await fetch('/api/game-invites', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ invite_id: inviteId, action: 'accept' }),
    });
    const data = await res.json();
    if (res.ok && data.game_id) {
      setGameInvites((prev) => prev.filter((i) => i.id !== inviteId));
      router.push(`/game/${data.game_id}`);
    }
    setLoadingGameId(null);
  };

  const handleDeclineGame = async (inviteId: number) => {
    setLoadingGameId(inviteId);
    setGameInvites((prev) => prev.filter((i) => i.id !== inviteId));
    await fetch('/api/game-invites', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ invite_id: inviteId, action: 'decline' }),
    });
    setLoadingGameId(null);
  };

  const handleAcceptFriend = async (requestId: number) => {
    setFriendRequests((prev) => prev.filter((r) => r.id !== requestId));
    await fetch('/api/friend-requests', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ request_id: requestId, action: 'accept' }),
    });
  };

  const handleRejectFriend = async (requestId: number) => {
    setFriendRequests((prev) => prev.filter((r) => r.id !== requestId));
    await fetch('/api/friend-requests', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ request_id: requestId, action: 'reject' }),
    });
  };

  const isEmpty = gameInvites.length === 0 && friendRequests.length === 0;

  return (
    <div className="flex flex-col h-full gap-0">
      <h2 className="text-sm font-semibold tracking-tight flex items-center gap-2 mb-3 flex-shrink-0">
        <Bell className="h-4 w-4" /> Notifications
      </h2>

      {isEmpty ? (
        <div className="flex-1 flex items-center justify-center">
          <p className="text-sm text-muted-foreground">No notifications</p>
        </div>
      ) : (
        <div className="flex flex-col flex-1 min-h-0 gap-3">
          {/* Game invites — top half */}
          <div className="flex-1 min-h-0 overflow-y-auto">
            {gameInvites.length > 0 ? (
              <GameInviteList
                incoming={gameInvites}
                outgoing={[]}
                loadingId={loadingGameId}
                onAccept={handleAcceptGame}
                onDecline={handleDeclineGame}
                onCancel={async () => {}}
              />
            ) : (
              <p className="text-xs text-muted-foreground px-1">No game invites</p>
            )}
          </div>

          <hr className="border-border flex-shrink-0" />

          {/* Friend requests — bottom half */}
          <div className="flex-1 min-h-0 overflow-y-auto">
            {friendRequests.length > 0 ? (
              <FriendRequests
                incoming={friendRequests}
                outgoing={[]}
                onAccept={handleAcceptFriend}
                onReject={handleRejectFriend}
                onCancel={async () => {}}
              />
            ) : (
              <p className="text-xs text-muted-foreground px-1">No friend requests</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
