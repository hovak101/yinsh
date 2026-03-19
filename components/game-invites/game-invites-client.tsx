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
          };

          // If an invite we sent was accepted, navigate to the game
          if (row.status === 'accepted' && row.sender_id === userId) {
            // Remove from outgoing
            setOutgoing((prev) => prev.filter((i) => i.id !== row.id));
            // Find the game - we need to look it up
            (async () => {
              const supabase = createClient();
              // Find most recent game between the two players
              const invite = outgoing.find((i) => i.id === row.id);
              if (invite) {
                const { data: game } = await supabase
                  .from('games')
                  .select('id')
                  .or(`and(white_player_id.eq.${userId},black_player_id.eq.${invite.receiver_id}),and(white_player_id.eq.${invite.receiver_id},black_player_id.eq.${userId})`)
                  .order('started_at', { ascending: false })
                  .limit(1)
                  .maybeSingle();
                if (game) {
                  router.push(`/game/${game.id}`);
                }
              }
            })();
          }

          // Remove from lists if no longer pending
          if (row.status !== 'pending') {
            setIncoming((prev) => prev.filter((i) => i.id !== row.id));
            setOutgoing((prev) => prev.filter((i) => i.id !== row.id));
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [userId, fetchUserInfo, router, outgoing]);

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
