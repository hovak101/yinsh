'use client';

import { useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';

export default function CreateGamePage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const opponentIdParam = searchParams.get('opponent_id') ?? '';
  const opponentUsername = searchParams.get('opponent_username');

  const [opponentId, setOpponentId] = useState(opponentIdParam);
  const [myColor, setMyColor] = useState<'white' | 'black'>('white');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const res = await fetch('/api/game/create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ opponent_id: opponentId, current_user_color: myColor }),
      });

      const data = await res.json();

      if (!res.ok) {
        setError(data.error ?? 'Failed to create game');
        return;
      }

      router.push(`/game/${data.game_id}`);
    } catch {
      setError('Network error');
    } finally {
      setLoading(false);
    }
  }

  return (
    <main style={{ padding: '2rem', maxWidth: '480px', margin: '0 auto' }}>
      <h1>Create Game</h1>
      {opponentUsername && (
        <p style={{ marginBottom: '1rem' }}>
          Playing against: <strong>{opponentUsername}</strong>
        </p>
      )}
      <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
        {!opponentUsername && (
          <div>
            <label htmlFor="opponent-id">Opponent User ID</label>
            <br />
            <input
              id="opponent-id"
              type="text"
              value={opponentId}
              onChange={e => setOpponentId(e.target.value)}
              required
              placeholder="Paste opponent's UUID"
              style={{ width: '100%', marginTop: '0.25rem' }}
            />
          </div>
        )}

        <fieldset style={{ border: 'none', padding: 0, margin: 0 }}>
          <legend>My color</legend>
          <label>
            <input
              type="radio"
              name="color"
              value="white"
              checked={myColor === 'white'}
              onChange={() => setMyColor('white')}
            />
            {' '}I play White
          </label>
          <br />
          <label>
            <input
              type="radio"
              name="color"
              value="black"
              checked={myColor === 'black'}
              onChange={() => setMyColor('black')}
            />
            {' '}I play Black
          </label>
        </fieldset>

        {error && <p style={{ color: 'red' }}>{error}</p>}

        <button type="submit" disabled={loading}>
          {loading ? 'Creating…' : 'Create Game'}
        </button>
      </form>
    </main>
  );
}
