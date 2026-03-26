'use client';

import Link from 'next/link';
import { useState, useEffect } from 'react';
import { UserPlus, Check, Clock } from 'lucide-react';
import { Button } from '@/components/ui/button';

export type Relationship = 'self' | 'friend' | 'request_sent' | 'request_received' | 'none';

export interface SearchResult {
  id: string;
  username: string;
  avatar_url: string | null;
  relationship: Relationship;
  request_id: number | null;
  elo: number | null;
}

export default function SearchResultRow({ result }: { result: SearchResult }) {
  const [relationship, setRelationship] = useState<Relationship>(result.relationship);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setRelationship(result.relationship);
  }, [result.relationship]);

  async function sendRequest() {
    setLoading(true);
    const res = await fetch('/api/friend-requests', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ receiver_id: result.id }),
    });
    if (res.ok) setRelationship('request_sent');
    setLoading(false);
  }

  async function acceptRequest() {
    setLoading(true);
    const res = await fetch('/api/friend-requests', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ request_id: result.request_id, action: 'accept' }),
    });
    if (res.ok) setRelationship('friend');
    setLoading(false);
  }

  const initial = result.username?.[0]?.toUpperCase() ?? '?';

  return (
    <div className="flex items-center justify-between gap-4 px-3 py-2 rounded-lg hover:bg-secondary/60 transition-colors">
      <div className="flex items-center gap-3 min-w-0">
        <div className="h-10 w-10 rounded-full bg-primary/20 flex items-center justify-center text-sm font-bold text-primary flex-shrink-0">
          {initial}
        </div>
        <div className="flex flex-col min-w-0">
          <Link
            href={`/member/${result.username}`}
            className="font-semibold tracking-tight text-foreground hover:text-primary transition-colors truncate"
          >
            {result.username}
          </Link>
          {result.elo !== null && (
            <span className="text-xs text-muted-foreground">{result.elo} ELO</span>
          )}
        </div>
      </div>

      <div className="flex-shrink-0">
        {relationship === 'self' && (
          <span className="text-xs text-muted-foreground font-medium px-2 py-1 rounded-full bg-secondary">You</span>
        )}
        {relationship === 'friend' && (
          <span className="text-xs text-muted-foreground font-medium px-2 py-1 rounded-full bg-secondary">Friends</span>
        )}
        {relationship === 'request_sent' && (
          <span className="flex items-center gap-1 text-xs text-muted-foreground font-medium px-2 py-1 rounded-full bg-secondary">
            <Clock className="h-3 w-3" /> Pending
          </span>
        )}
        {relationship === 'request_received' && (
          <Button size="sm" variant="default" onClick={acceptRequest} disabled={loading} className="rounded-full h-7 text-xs">
            <Check className="h-3.5 w-3.5 mr-1" /> Accept
          </Button>
        )}
        {relationship === 'none' && (
          <Button size="icon" variant="ghost" onClick={sendRequest} disabled={loading} title="Send Friend Request" className="rounded-full h-8 w-8 hover:bg-primary/20 hover:text-primary">
            <UserPlus className="h-4 w-4" />
          </Button>
        )}
      </div>
    </div>
  );
}
