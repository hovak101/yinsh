'use client';

import { useEffect, useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import GameInviteList from './game-invite-list';

export interface GameInvite {
  id: number;
  sender_id: string;
  receiver_id: string;
  sender_color: string;
  opponent_username: string;
  opponent_avatar_url: string | null;
  created_at: string;
  time_control_ms: number | null;
}

interface GameInvitesClientProps {
  userId: string;
  initialIncoming: GameInvite[];
  initialOutgoing: GameInvite[];
}

export default function GameInvitesClient({
  userId,
  initialIncoming,
  initialOutgoing,
}: GameInvitesClientProps) {
  const [incoming, setIncoming] = useState(initialIncoming);
  const [outgoing, setOutgoing] = useState(initialOutgoing);
  const [loadingId, setLoadingId] = useState<number | null>(null);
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

  // Re-fetch all game invites from DB (catches missed realtime events)
  const refetch = useCallback(async () => {
    const supabase = createClient();

    const [{ data: rawIncoming }, { data: rawOutgoing }] = await Promise.all([
      supabase
        .from('game_invites')
        .select('id, sender_id, receiver_id, sender_color, created_at, time_control_ms')
        .eq('receiver_id', userId)
        .eq('status', 'pending')
        .order('created_at', { ascending: false }),
      supabase
        .from('game_invites')
        .select('id, sender_id, receiver_id, sender_color, created_at, time_control_ms')
        .eq('sender_id', userId)
        .eq('status', 'pending')
        .order('created_at', { ascending: false }),
    ]);

    const allOpponentIds = [
      ...(rawIncoming ?? []).map(i => i.sender_id),
      ...(rawOutgoing ?? []).map(i => i.receiver_id),
    ];
    const uniqueIds = [...new Set(allOpponentIds)];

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

    setIncoming((rawIncoming ?? []).map(inv => ({
      id: inv.id,
      sender_id: inv.sender_id,
      receiver_id: inv.receiver_id,
      sender_color: inv.sender_color,
      opponent_username: userMap.get(inv.sender_id)?.username ?? 'Unknown',
      opponent_avatar_url: userMap.get(inv.sender_id)?.avatar_url ?? null,
      created_at: inv.created_at,
      time_control_ms: inv.time_control_ms ?? null,
    })));

    setOutgoing((rawOutgoing ?? []).map(inv => ({
      id: inv.id,
      sender_id: inv.sender_id,
      receiver_id: inv.receiver_id,
      sender_color: inv.sender_color,
      opponent_username: userMap.get(inv.receiver_id)?.username ?? 'Unknown',
      opponent_avatar_url: userMap.get(inv.receiver_id)?.avatar_url ?? null,
      created_at: inv.created_at,
      time_control_ms: inv.time_control_ms ?? null,
    })));
  }, [userId]);

  useEffect(() => {
    const supabase = createClient();

    const channel = supabase
      .channel(`game_invites:${userId}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'game_invites' },
        async (payload) => {
          const row = payload.new as {
            id: number;
            sender_id: string;
            receiver_id: string;
            sender_color: string;
            status: string;
            created_at: string;
            time_control_ms: number | null;
          };

          if (row.status !== 'pending') return;

          if (row.receiver_id === userId) {
            const { username, avatar_url } = await fetchUserInfo(row.sender_id);
            setIncoming((prev) => {
              if (prev.some((i) => i.id === row.id)) return prev;
              return [...prev, {
                id: row.id,
                sender_id: row.sender_id,
                receiver_id: row.receiver_id,
                sender_color: row.sender_color,
                opponent_username: username,
                opponent_avatar_url: avatar_url,
                created_at: row.created_at,
                time_control_ms: row.time_control_ms ?? null,
              }];
            });
          } else if (row.sender_id === userId) {
            const { username, avatar_url } = await fetchUserInfo(row.receiver_id);
            setOutgoing((prev) => {
              if (prev.some((i) => i.id === row.id)) return prev;
              return [...prev, {
                id: row.id,
                sender_id: row.sender_id,
                receiver_id: row.receiver_id,
                sender_color: row.sender_color,
                opponent_username: username,
                opponent_avatar_url: avatar_url,
                created_at: row.created_at,
                time_control_ms: row.time_control_ms ?? null,
              }];
            });
          }
        }
      )
      .on(
        'postgres_changes',
        { event: 'DELETE', schema: 'public', table: 'game_invites' },
        (payload) => {
          const oldId = (payload.old as { id: number }).id;
          setIncoming((prev) => prev.filter((i) => i.id !== oldId));
          setOutgoing((prev) => prev.filter((i) => i.id !== oldId));
        }
      )
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'game_invites' },
        (payload) => {
          const row = payload.new as {
            id: number;
            sender_id: string;
            status: string;
            game_id: number | null;
          };

          // If an invite we sent was accepted, navigate to the game
          if (row.status === 'accepted' && row.sender_id === userId && row.game_id) {
            setOutgoing((prev) => prev.filter((i) => i.id !== row.id));
            router.push(`/game/${row.game_id}`);
          }

          // Remove from lists if no longer pending
          if (row.status !== 'pending') {
            setIncoming((prev) => prev.filter((i) => i.id !== row.id));
            setOutgoing((prev) => prev.filter((i) => i.id !== row.id));
          }
        }
      )
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          refetch();
        }
      });

    return () => {
      supabase.removeChannel(channel);
    };
  }, [userId, fetchUserInfo, router, refetch]);

  // Polling fallback: re-fetch every 30s in case realtime silently disconnects
  useEffect(() => {
    const id = setInterval(refetch, 30_000);
    return () => clearInterval(id);
  }, [refetch]);

  const handleAccept = async (inviteId: number) => {
    setLoadingId(inviteId);
    try {
      const res = await fetch('/api/game-invites', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ invite_id: inviteId, action: 'accept' }),
      });
      const data = await res.json();
      if (res.ok && data.game_id) {
        setIncoming((prev) => prev.filter((i) => i.id !== inviteId));
        router.push(`/game/${data.game_id}`);
      }
    } finally {
      setLoadingId(null);
    }
  };

  const handleDecline = async (inviteId: number) => {
    setLoadingId(inviteId);
    setIncoming((prev) => prev.filter((i) => i.id !== inviteId));
    await fetch('/api/game-invites', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ invite_id: inviteId, action: 'decline' }),
    });
    setLoadingId(null);
  };

  const handleCancel = async (inviteId: number) => {
    setLoadingId(inviteId);
    setOutgoing((prev) => prev.filter((i) => i.id !== inviteId));
    await fetch('/api/game-invites', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ invite_id: inviteId }),
    });
    setLoadingId(null);
  };

  return (
    <GameInviteList
      incoming={incoming}
      outgoing={outgoing}
      loadingId={loadingId}
      onAccept={handleAccept}
      onDecline={handleDecline}
      onCancel={handleCancel}
    />
  );
}
