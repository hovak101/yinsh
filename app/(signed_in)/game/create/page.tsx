'use client';

import { Suspense, useState, useRef, useEffect, useCallback } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Search, Loader2, Swords, ChevronLeft } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import Link from 'next/link';

interface Friend {
  id: string;
  username: string;
  avatar_url: string | null;
}

function CreateGameForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const opponentIdParam = searchParams.get('opponent_id') ?? '';
  const opponentUsernameParam = searchParams.get('opponent_username') ?? '';

  // Selected opponent
  const [selectedId, setSelectedId] = useState(opponentIdParam);
  const [selectedUsername, setSelectedUsername] = useState(opponentUsernameParam);

  // Friends list
  const [friends, setFriends] = useState<Friend[]>([]);
  const [friendsLoading, setFriendsLoading] = useState(true);

  // Search
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<Friend[]>([]);
  const [searching, setSearching] = useState(false);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Game creation
  const [myColor, setMyColor] = useState<'white' | 'black'>('white');
  const [timeControl, setTimeControl] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const TIME_OPTIONS = [
    { label: 'No Limit', value: null },
    { label: '5 min', value: 300000 },
    { label: '10 min', value: 600000 },
    { label: '15 min', value: 900000 },
    { label: '30 min', value: 1800000 },
  ] as const;

  // Active game check
  const [activeGame, setActiveGame] = useState<{ id: number; status: string; opponent_username: string } | null>(null);

  // Load friends on mount
  useEffect(() => {
    async function loadFriends() {
      const supabase = createClient();
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      const { data: friendships } = await supabase
        .from('friends')
        .select('friend_a, friend_b')
        .or(`friend_a.eq.${user.id},friend_b.eq.${user.id}`);

      const friendIds = (friendships ?? []).map(f =>
        f.friend_a === user.id ? f.friend_b : f.friend_a
      );

      if (friendIds.length > 0) {
        const { data: userInfos } = await supabase
          .from('user_info')
          .select('id, username, avatar_url')
          .in('id', friendIds);
        setFriends(userInfos ?? []);
      }
      setFriendsLoading(false);

      // Check for existing active game
      const { data: game } = await supabase
        .from('games')
        .select('id, status, white_player_id, black_player_id')
        .or(`white_player_id.eq.${user.id},black_player_id.eq.${user.id}`)
        .in('status', ['waiting_for_opponent', 'in_progress'])
        .limit(1)
        .maybeSingle();

      if (game) {
        const opponentId = game.white_player_id === user.id
          ? game.black_player_id
          : game.white_player_id;
        const { data: opponentInfo } = await supabase
          .from('user_info')
          .select('username')
          .eq('id', opponentId)
          .single();
        setActiveGame({
          id: game.id,
          status: game.status ?? 'in_progress',
          opponent_username: opponentInfo?.username ?? 'Unknown',
        });
      }
    }
    loadFriends();
  }, []);

  // Debounced search
  const doSearch = useCallback(async (q: string) => {
    if (!q.trim()) {
      setSearchResults([]);
      return;
    }
    setSearching(true);
    try {
      const res = await fetch(`/api/search?q=${encodeURIComponent(q.trim())}`);
      const data = await res.json();
      // Filter out self, map to Friend shape
      const results: Friend[] = (data.results ?? [])
        .filter((r: { relationship: string }) => r.relationship !== 'self')
        .map((r: { id: string; username: string; avatar_url: string | null }) => ({
          id: r.id,
          username: r.username,
          avatar_url: r.avatar_url,
        }));
      setSearchResults(results);
    } finally {
      setSearching(false);
    }
  }, []);

  function handleSearchChange(e: React.ChangeEvent<HTMLInputElement>) {
    const val = e.target.value;
    setSearchQuery(val);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    if (!val.trim()) {
      setSearchResults([]);
      return;
    }
    debounceRef.current = setTimeout(() => doSearch(val), 300);
  }

  function selectOpponent(id: string, username: string) {
    setSelectedId(id);
    setSelectedUsername(username);
    setError(null);
  }

  function clearSelection() {
    setSelectedId('');
    setSelectedUsername('');
    setSearchQuery('');
    setSearchResults([]);
  }

  async function handleCreate() {
    if (!selectedId) return;
    setError(null);
    setLoading(true);

    try {
      const res = await fetch('/api/game-invites', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ opponent_id: selectedId, current_user_color: myColor, time_control_ms: timeControl }),
      });

      const data = await res.json();

      if (!res.ok) {
        setError(data.error ?? 'Failed to create game');
        if (data.existing_game_id) {
          setActiveGame({ id: data.existing_game_id, status: 'unknown', opponent_username: '' });
        }
        return;
      }

      if (data.game_id) {
        router.push(`/game/${data.game_id}`);
      }
    } catch {
      setError('Network error');
    } finally {
      setLoading(false);
    }
  }

  // Which list to show: search results take priority when searching
  const isSearching = searchQuery.trim().length > 0;
  const displayList = isSearching ? searchResults : friends;
  const showEmptySearch = isSearching && !searching && searchResults.length === 0;
  const showEmptyFriends = !isSearching && !friendsLoading && friends.length === 0;

  if (activeGame) {
    return (
      <main className="px-4 md:px-8 py-6 md:py-10 mx-auto max-w-md">
        <div className="flex items-center gap-3 mb-5">
          <Button variant="ghost" size="icon" className="rounded-full h-8 w-8" asChild>
            <Link href="/home"><ChevronLeft className="h-4 w-4" /></Link>
          </Button>
          <h1 className="text-lg font-bold tracking-tight">Create Game</h1>
        </div>
        <div className="bg-card rounded-2xl p-6 shadow-lg text-center">
          <Swords className="h-8 w-8 mx-auto mb-3 text-primary" />
          <h2 className="font-bold mb-2">You have an active game</h2>
          <p className="text-sm text-muted-foreground mb-4">
            {activeGame.status === 'in_progress'
              ? `Game in progress vs ${activeGame.opponent_username}`
              : `Waiting for ${activeGame.opponent_username} to join`}
          </p>
          <Button asChild className="w-full rounded-full">
            <Link href={`/game/${activeGame.id}`}>Go to Game</Link>
          </Button>
        </div>
      </main>
    );
  }

  return (
    <main className="px-4 md:px-8 py-6 md:py-10 mx-auto max-w-md">
      <div className="flex items-center gap-3 mb-5">
        <Button variant="ghost" size="icon" className="rounded-full h-8 w-8" asChild>
          <Link href="/home"><ChevronLeft className="h-4 w-4" /></Link>
        </Button>
        <h1 className="text-lg font-bold tracking-tight">Create Game</h1>
      </div>

      <div className="bg-card rounded-2xl shadow-lg overflow-hidden">
        {/* Step 1: Select opponent (or show selected) */}
        {selectedId ? (
          <div className="p-4 border-b border-border">
            <span className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Opponent</span>
            <div className="flex items-center justify-between mt-2">
              <div className="flex items-center gap-3">
                <span className="h-9 w-9 rounded-full bg-primary/20 text-primary flex items-center justify-center text-sm font-bold flex-shrink-0">
                  {selectedUsername.charAt(0).toUpperCase()}
                </span>
                <span className="font-semibold tracking-tight">{selectedUsername}</span>
              </div>
              <Button variant="ghost" size="sm" className="rounded-full text-xs text-muted-foreground" onClick={clearSelection}>
                Change
              </Button>
            </div>

            {/* Step 2: Color selection + time control + create */}
            <div className="mt-4 space-y-3">
              <span className="text-xs font-medium text-muted-foreground uppercase tracking-wide">You Play</span>
              <div className="flex gap-2">
                <Button
                  type="button"
                  variant={myColor === 'white' ? 'default' : 'outline'}
                  className="rounded-full flex-1"
                  onClick={() => setMyColor('white')}
                >
                  White
                </Button>
                <Button
                  type="button"
                  variant={myColor === 'black' ? 'default' : 'outline'}
                  className="rounded-full flex-1"
                  onClick={() => setMyColor('black')}
                >
                  Black
                </Button>
              </div>

              <span className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Time Control</span>
              <div className="flex gap-1.5 flex-wrap">
                {TIME_OPTIONS.map((opt) => (
                  <Button
                    key={opt.label}
                    type="button"
                    variant={timeControl === opt.value ? 'default' : 'outline'}
                    size="sm"
                    className="rounded-full text-xs"
                    onClick={() => setTimeControl(opt.value)}
                  >
                    {opt.label}
                  </Button>
                ))}
              </div>

              {error && <p className="text-sm text-destructive font-medium">{error}</p>}

              <Button
                className="w-full rounded-full"
                disabled={loading}
                onClick={handleCreate}
              >
                {loading ? (
                  <Loader2 className="h-4 w-4 animate-spin mr-2" />
                ) : (
                  <Swords className="h-4 w-4 mr-2" />
                )}
                {loading ? 'Creating...' : 'Start Game'}
              </Button>
            </div>
          </div>
        ) : (
          <>
            {/* Search bar */}
            <div className="p-3 border-b border-border">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground pointer-events-none" />
                <Input
                  type="text"
                  placeholder="Search for a player..."
                  value={searchQuery}
                  onChange={handleSearchChange}
                  className="pl-9 w-full"
                  autoComplete="off"
                />
                {searching && (
                  <Loader2 className="absolute right-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground animate-spin" />
                )}
              </div>
            </div>

            {/* Player list */}
            <div className="max-h-72 overflow-y-auto">
              {!isSearching && !friendsLoading && friends.length > 0 && (
                <div className="px-4 pt-3 pb-1">
                  <span className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Friends</span>
                </div>
              )}

              {friendsLoading && !isSearching && (
                <div className="flex items-center justify-center py-8">
                  <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
                </div>
              )}

              {showEmptyFriends && (
                <div className="text-center py-8">
                  <p className="text-sm text-muted-foreground">No friends yet. Search for players above.</p>
                </div>
              )}

              {showEmptySearch && (
                <div className="text-center py-6">
                  <p className="text-sm text-muted-foreground">No players found.</p>
                </div>
              )}

              {displayList.map((player) => (
                <button
                  key={player.id}
                  onClick={() => selectOpponent(player.id, player.username)}
                  className="w-full flex items-center gap-3 px-4 py-2.5 hover:bg-secondary/60 transition-colors text-left"
                >
                  {player.avatar_url ? (
                    <img
                      src={player.avatar_url}
                      alt={player.username}
                      className="h-9 w-9 rounded-full object-cover flex-shrink-0"
                    />
                  ) : (
                    <span className="h-9 w-9 rounded-full bg-primary/20 text-primary flex items-center justify-center text-sm font-bold flex-shrink-0">
                      {player.username.charAt(0).toUpperCase()}
                    </span>
                  )}
                  <span className="font-semibold tracking-tight text-sm truncate">{player.username}</span>
                </button>
              ))}
            </div>
          </>
        )}
      </div>
    </main>
  );
}

export default function CreateGamePage() {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground p-8">Loading...</p>}>
      <CreateGameForm />
    </Suspense>
  );
}
