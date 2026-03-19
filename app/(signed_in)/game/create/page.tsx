'use client';

import { Suspense, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

function CreateGameForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const opponentIdParam = searchParams.get('opponent_id') ?? '';
  const opponentUsername = searchParams.get('opponent_username');

  const [opponentId, setOpponentId] = useState(opponentIdParam);
  const [myColor, setMyColor] = useState<'white' | 'black'>('white');
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const res = await fetch('/api/game-invites', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ opponent_id: opponentId, current_user_color: myColor }),
      });

      const data = await res.json();

      if (!res.ok) {
        setError(data.error ?? 'Failed to send invite');
        return;
      }

      setSuccess(true);
      setTimeout(() => router.push('/home'), 1500);
    } catch {
      setError('Network error');
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="px-4 md:px-8 py-6 md:py-10 mx-auto">
      <div
        className="mx-auto w-full max-w-md mt-6"
        style={{ clipPath: 'polygon(50% 0%, 100% 25%, 100% 75%, 50% 100%, 0% 75%, 0% 25%)' }}
      >
        <div
          className="bg-border p-[2px]"
          style={{ clipPath: 'polygon(50% 0%, 100% 25%, 100% 75%, 50% 100%, 0% 75%, 0% 25%)' }}
        >
          <div
            className="bg-background"
            style={{ clipPath: 'polygon(50% 0%, 100% 25%, 100% 75%, 50% 100%, 0% 75%, 0% 25%)' }}
          >
            <div className="px-6 md:px-10 pt-10 md:pt-16 pb-10 md:pb-16 space-y-5">
              {opponentUsername && (
                <h1 className="text-2xl font-bold tracking-tight text-foreground">
                  Challenge: <strong className="text-foreground">{opponentUsername}</strong>
                </h1>
              )}

              {success ? (
                <div className="text-center space-y-2">
                  <p className="text-sm font-semibold text-green-600">Invite sent!</p>
                  <p className="text-xs text-muted-foreground">Redirecting to home...</p>
                </div>
              ) : (
                <form onSubmit={handleSubmit} className="flex flex-col gap-5">
                  {!opponentUsername && (
                    <div className="flex flex-col gap-1.5">
                      <label htmlFor="opponent-id" className="text-sm font-medium text-foreground">
                        Opponent User ID
                      </label>
                      <Input
                        id="opponent-id"
                        type="text"
                        value={opponentId}
                        onChange={e => setOpponentId(e.target.value)}
                        required
                        placeholder="Paste opponent's UUID"
                      />
                    </div>
                  )}

                  <div className="flex flex-col gap-1.5">
                    <span className="text-sm font-medium text-foreground">You Play:</span>
                    <div className="flex gap-3">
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
                  </div>

                  {error && <p className="text-sm text-destructive font-medium">{error}</p>}

                  <Button type="submit" disabled={loading} className="w-full rounded-full">
                    {loading ? 'Sending...' : 'Send Invite'}
                  </Button>
                </form>
              )}
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}

export default function CreateGamePage() {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Loading...</p>}>
      <CreateGameForm />
    </Suspense>
  );
}
