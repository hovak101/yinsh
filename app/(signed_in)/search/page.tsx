'use client';

import { useSearchParams } from 'next/navigation';
import { useEffect, useState, Suspense } from 'react';
import { Search } from 'lucide-react';
import SearchResultRow, { type SearchResult } from '@/components/search/search-result-row';
import { createClient } from '@/lib/supabase/client';

function SearchResults() {
  const searchParams = useSearchParams();
  const q = searchParams.get('q') ?? '';
  const [results, setResults] = useState<SearchResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [userId, setUserId] = useState<string | null>(null);

  useEffect(() => {
    const supabase = createClient();
    supabase.auth.getUser().then(({ data }) => setUserId(data.user?.id ?? null));
  }, []);

  useEffect(() => {
    if (!q.trim()) {
      setResults([]);
      return;
    }

    setLoading(true);
    fetch(`/api/search?q=${encodeURIComponent(q)}`)
      .then(res => res.json())
      .then(data => setResults(data.results ?? []))
      .finally(() => setLoading(false));
  }, [q]);

  useEffect(() => {
    if (!userId || results.length === 0) return;
    const supabase = createClient();

    const channel = supabase
      .channel('search-friends')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'friends' }, (payload) => {
        const row = payload.new as { friend_a: string; friend_b: string };
        const otherId = row.friend_a === userId ? row.friend_b : row.friend_b === userId ? row.friend_a : null;
        if (!otherId) return;

        setResults((prev) =>
          prev.map((r) => r.id === otherId ? { ...r, relationship: 'friend' } : r)
        );
      })
      .subscribe();

    return () => { supabase.removeChannel(channel); };
  }, [userId, results.length]);

  return (
    <div>
      <h1 className="text-lg font-bold tracking-tight mb-4">
        Search results for &ldquo;{q}&rdquo;
      </h1>

      {loading && (
        <p className="text-sm text-muted-foreground">Searching...</p>
      )}

      {!loading && results.length === 0 && q.trim() && (
        <div className="flex flex-col items-center justify-center gap-2 py-8">
          <Search className="h-8 w-8 text-muted-foreground opacity-50" />
          <p className="text-sm font-medium tracking-tight text-muted-foreground">No players found.</p>
        </div>
      )}

      {results.length > 0 && (
        <div className="border border-border rounded-lg p-2 flex flex-col gap-1">
          {results.map(result => (
            <SearchResultRow key={result.id} result={result} />
          ))}
        </div>
      )}
    </div>
  );
}

export default function SearchPage() {
  return (
    <main className="px-4 md:px-8 py-8 max-w-3xl mx-auto">
      <div className="bg-card rounded-2xl p-6 shadow-sm">
        <Suspense fallback={<p className="text-sm text-muted-foreground">Loading...</p>}>
          <SearchResults />
        </Suspense>
      </div>
    </main>
  );
}
