'use client';

import { useState, useRef, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Camera, Pencil, X, Save, Users, UserMinus, Trophy, Swords } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { createClient } from '@/lib/supabase/client';
import type { GameMode, PlayerRating, RatingHistoryEntry } from '@/lib/elo/types';
import EloHistoryChart from '@/components/profile/elo-history-chart';

interface Profile {
  id: string;
  username: string;
  display_name: string | null;
  bio: string | null;
  avatar_url: string | null;
  created_at: string;
}

interface Friend {
  id: string;
  username: string;
}

interface GameHistoryEntry {
  id: number;
  game_id: number;
  opponent_id: string;
  opponentUsername: string;
  result: 'win' | 'loss';
  rating_delta: number;
  rating_after: number;
  created_at: string;
}

interface ProfileViewProps {
  profile: Profile;
  friends: Friend[];
  ratings: PlayerRating[];
  gameModes: GameMode[];
  gameHistory: GameHistoryEntry[];
  ratingHistory: RatingHistoryEntry[];
  isOwnProfile: boolean;
  isFriend: boolean;
  userId: string | null;
}

export default function ProfileView({ profile, friends, ratings, gameModes, gameHistory, ratingHistory, isOwnProfile, isFriend: initialIsFriend, userId }: ProfileViewProps) {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [isFriend, setIsFriend] = useState(initialIsFriend);
  const [removing, setRemoving] = useState(false);
  const [friendsList, setFriendsList] = useState<Friend[]>(friends);

  // Realtime subscription for isFriend toggle (current user ↔ viewed profile)
  useEffect(() => {
    if (!userId || isOwnProfile) return;

    const supabase = createClient();
    const [a, b] = [userId, profile.id].sort();

    const channel = supabase
      .channel(`profile-friend:${a}:${b}`)
      .on(
        'postgres_changes',
        { event: 'DELETE', schema: 'public', table: 'friends' },
        (payload) => {
          const old = payload.old as { friend_a?: string; friend_b?: string };
          if (old.friend_a === a && old.friend_b === b) {
            setIsFriend(false);
          }
        }
      )
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'friends' },
        (payload) => {
          const row = payload.new as { friend_a: string; friend_b: string };
          if (row.friend_a === a && row.friend_b === b) {
            setIsFriend(true);
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [userId, profile.id, isOwnProfile]);

  // Realtime subscription for the viewed profile's full friends list
  useEffect(() => {
    const supabase = createClient();

    const channel = supabase
      .channel(`profile-friends-list:${profile.id}`)
      .on(
        'postgres_changes',
        { event: 'DELETE', schema: 'public', table: 'friends' },
        (payload) => {
          const old = payload.old as { friend_a?: string; friend_b?: string };
          if (old.friend_a === profile.id || old.friend_b === profile.id) {
            const removedId = old.friend_a === profile.id ? old.friend_b : old.friend_a;
            setFriendsList(prev => prev.filter(f => f.id !== removedId));
          }
        }
      )
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'friends' },
        (payload) => {
          const row = payload.new as { friend_a: string; friend_b: string };
          if (row.friend_a === profile.id || row.friend_b === profile.id) {
            const newFriendId = row.friend_a === profile.id ? row.friend_b : row.friend_a;
            // Fetch the new friend's username
            supabase
              .from('user_info')
              .select('id, username')
              .eq('id', newFriendId)
              .single()
              .then(({ data }) => {
                if (data) {
                  setFriendsList(prev => {
                    if (prev.some(f => f.id === data.id)) return prev;
                    return [...prev, { id: data.id, username: data.username }];
                  });
                }
              });
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [profile.id]);

  async function handleRemoveFriend() {
    setRemoving(true);
    setIsFriend(false); // optimistic

    const res = await fetch('/api/friends', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ friend_id: profile.id }),
    });

    if (!res.ok) {
      setIsFriend(true); // revert on error
    }
    setRemoving(false);
  }

  const [displayName, setDisplayName] = useState(profile.display_name ?? '');
  const [bio, setBio] = useState(profile.bio ?? '');
  const [avatarUrl, setAvatarUrl] = useState(profile.avatar_url);
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
  const [pendingFile, setPendingFile] = useState<File | null>(null);

  function cancelEdit() {
    setEditing(false);
    setDisplayName(profile.display_name ?? '');
    setBio(profile.bio ?? '');
    setAvatarPreview(null);
    setPendingFile(null);
  }

  function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setPendingFile(file);
    setAvatarPreview(URL.createObjectURL(file));
  }

  async function handleSave() {
    setSaving(true);
    try {
      let newAvatarUrl = avatarUrl;

      // Upload avatar if a new file was selected
      if (pendingFile) {
        const supabase = createClient();
        const ext = pendingFile.name.split('.').pop() ?? 'png';
        const path = `${profile.id}/avatar.${ext}`;

        const { error: uploadError } = await supabase.storage
          .from('avatars')
          .upload(path, pendingFile, { upsert: true });

        if (uploadError) {
          console.error('Avatar upload failed:', uploadError.message);
          setSaving(false);
          return;
        }

        const { data: urlData } = supabase.storage
          .from('avatars')
          .getPublicUrl(path);

        // Append timestamp to bust cache
        newAvatarUrl = `${urlData.publicUrl}?t=${Date.now()}`;
      }

      const res = await fetch('/api/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          display_name: displayName,
          bio,
          avatar_url: newAvatarUrl,
        }),
      });

      if (!res.ok) {
        const err = await res.json();
        console.error('Profile update failed:', err.error);
        setSaving(false);
        return;
      }

      setAvatarUrl(newAvatarUrl);
      setAvatarPreview(null);
      setPendingFile(null);
      setEditing(false);
      router.refresh();
    } finally {
      setSaving(false);
    }
  }

  const shownAvatar = avatarPreview ?? avatarUrl;
  const initial = (profile.display_name ?? profile.username)?.[0]?.toUpperCase() ?? '?';
  const memberSince = new Date(profile.created_at).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
  });

  return (
    <div className="w-full max-w-2xl mx-auto flex flex-col gap-6">
      {/* Header + Bio */}
      <div className="bg-card rounded-2xl p-5 shadow-sm flex flex-col gap-4">
      <div className="flex flex-col sm:flex-row items-center sm:items-start gap-4 sm:gap-5">
        {/* Avatar */}
        <div className="relative flex-shrink-0">
          <div className="h-24 w-24 rounded-full bg-secondary border-2 border-border overflow-hidden flex items-center justify-center">
            {shownAvatar ? (
              <img
                src={shownAvatar}
                alt={profile.username}
                className="h-full w-full object-cover"
              />
            ) : (
              <span className="text-3xl font-bold text-muted-foreground">{initial}</span>
            )}
          </div>
          {editing && (
            <button
              onClick={() => fileInputRef.current?.click()}
              className="absolute bottom-0 right-0 h-8 w-8 rounded-full bg-primary text-primary-foreground flex items-center justify-center shadow-md hover:scale-110 transition-transform"
            >
              <Camera className="h-4 w-4" />
            </button>
          )}
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={handleFileSelect}
          />
        </div>

        {/* Name & username */}
        <div className="flex-1 min-w-0">
          {editing ? (
            <Input
              value={displayName}
              onChange={e => setDisplayName(e.target.value)}
              placeholder="Display name"
              maxLength={50}
              className="text-lg font-bold mb-1"
            />
          ) : (
            <h1 className="text-2xl font-bold tracking-tight truncate">
              {profile.display_name ?? profile.username}
            </h1>
          )}
          <p className="text-sm text-muted-foreground">@{profile.username}</p>
          <p className="text-xs text-muted-foreground mt-1">Member since {memberSince}</p>
        </div>

        {/* Edit / Save / Cancel */}
        {isOwnProfile && (
          <div className="flex gap-2 flex-shrink-0">
            {editing ? (
              <>
                <Button size="sm" variant="ghost" onClick={cancelEdit} disabled={saving}>
                  <X className="h-4 w-4 mr-1" /> Cancel
                </Button>
                <Button size="sm" onClick={handleSave} disabled={saving}>
                  <Save className="h-4 w-4 mr-1" /> {saving ? 'Saving...' : 'Save'}
                </Button>
              </>
            ) : (
              <Button size="sm" variant="outline" onClick={() => setEditing(true)}>
                <Pencil className="h-4 w-4 mr-1" /> Edit
              </Button>
            )}
          </div>
        )}

        {/* Remove Friend */}
        {!isOwnProfile && isFriend && (
          <div className="flex-shrink-0">
            <Button
              size="sm"
              variant="destructive"
              onClick={handleRemoveFriend}
              disabled={removing}
            >
              <UserMinus className="h-4 w-4 mr-1" /> {removing ? 'Removing...' : 'Remove Friend'}
            </Button>
          </div>
        )}
      </div>

      {/* Bio (inside the same card) */}
      {(editing || profile.bio) && (
        <div>
          {editing ? (
            <div>
              <Textarea
                value={bio}
                onChange={e => setBio(e.target.value)}
                placeholder="Write a short bio..."
                maxLength={300}
                rows={3}
                className="resize-none"
              />
              <p className="text-xs text-muted-foreground text-right mt-1">{bio.length}/300</p>
            </div>
          ) : (
            <p className="text-sm text-foreground/80">{profile.bio}</p>
          )}
        </div>
      )}
      </div>

      {/* Ratings + Rating History */}
      <div className="bg-card rounded-2xl p-4 shadow-sm flex flex-col gap-4">
        <div>
          <h2 className="text-sm font-semibold tracking-tight flex items-center gap-2 mb-2">
            <Trophy className="h-4 w-4" /> Ratings
          </h2>
          <div className="grid gap-2">
            {gameModes.map(mode => {
              const r = ratings.find(r => r.game_mode === mode.id);
              const rating = r?.rating ?? 1200;
              const wins = r?.wins ?? 0;
              const losses = r?.losses ?? 0;
              const gamesPlayed = r?.games_played ?? 0;
              const peakRating = r?.peak_rating ?? 1200;
              return (
                <div key={mode.id} className="border border-border rounded-lg p-3 flex items-center justify-between">
                  <div>
                    <div className="text-sm font-medium">{mode.name}</div>
                    <div className="text-xs text-muted-foreground">
                      {wins}W - {losses}L
                      {gamesPlayed > 0 && (
                        <span className="ml-1">({Math.round((wins / gamesPlayed) * 100)}%)</span>
                      )}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-lg font-bold">{rating}</div>
                    <div className="text-xs text-muted-foreground">Peak: {peakRating}</div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {ratingHistory.length > 0 && (
          <EloHistoryChart ratingHistory={ratingHistory} gameModes={gameModes} />
        )}
      </div>

      {/* Game History */}
      <div className="bg-card rounded-2xl p-4 shadow-sm">
        <h2 className="text-sm font-semibold tracking-tight flex items-center gap-2 mb-2">
          <Swords className="h-4 w-4" /> Game History
        </h2>
        {gameHistory.length === 0 ? (
          <p className="text-sm text-muted-foreground">No games played yet.</p>
        ) : (
          <div className="border border-border rounded-lg p-2 max-h-80 overflow-y-auto flex flex-col gap-1">
            {[...gameHistory].reverse().map(game => {
              const isWin = game.result === 'win';
              const date = new Date(game.created_at);
              const dateStr = date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
              return (
                <Link key={game.id} href={`/game/${game.game_id}`} className="flex items-center justify-between px-3 py-2 rounded-lg hover:bg-secondary/60 transition-colors text-sm">
                  <div className="flex items-center gap-3 min-w-0">
                    <span className={`font-bold text-xs w-5 ${isWin ? 'text-green-500' : 'text-red-500'}`}>
                      {isWin ? 'W' : 'L'}
                    </span>
                    <span className="font-semibold tracking-tight text-foreground truncate">
                      {game.opponentUsername}
                    </span>
                  </div>
                  <div className="flex items-center gap-4 flex-shrink-0">
                    <span className={`text-xs font-medium ${isWin ? 'text-green-500' : 'text-red-500'}`}>
                      {isWin ? '+' : ''}{game.rating_delta}
                    </span>
                    <span className="text-xs text-muted-foreground w-20 text-right">{dateStr}</span>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </div>

      {/* Friends */}
      <div className="bg-card rounded-2xl p-4 shadow-sm">
        <h2 className="text-sm font-semibold tracking-tight flex items-center gap-2 mb-2">
          <Users className="h-4 w-4" /> Friends ({friendsList.length})
        </h2>
        {friendsList.length === 0 ? (
          <p className="text-sm text-muted-foreground">No friends yet.</p>
        ) : (
          <div className="border border-border rounded-lg p-2 max-h-60 overflow-y-auto flex flex-col gap-1">
            {friendsList.map(friend => (
              <Link
                key={friend.id}
                href={`/member/${friend.username}`}
                className="px-3 py-2 rounded-lg hover:bg-secondary/60 transition-colors font-semibold tracking-tight text-foreground hover:text-primary text-sm truncate"
              >
                {friend.username}
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
