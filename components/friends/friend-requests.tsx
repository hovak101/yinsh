'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Check, X } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface FriendRequest {
  id: number;
  username: string;
}

interface FriendRequestsProps {
  incoming: FriendRequest[];
  outgoing: FriendRequest[];
  onAccept: (requestId: number) => Promise<void>;
  onReject: (requestId: number) => Promise<void>;
  onCancel: (requestId: number) => Promise<void>;
}

export default function FriendRequests({ incoming, outgoing, onAccept, onReject, onCancel }: FriendRequestsProps) {
  const [loadingId, setLoadingId] = useState<number | null>(null);

  async function handleAccept(requestId: number) {
    setLoadingId(requestId);
    await onAccept(requestId);
    setLoadingId(null);
  }

  async function handleReject(requestId: number) {
    setLoadingId(requestId);
    await onReject(requestId);
    setLoadingId(null);
  }

  async function handleCancel(requestId: number) {
    setLoadingId(requestId);
    await onCancel(requestId);
    setLoadingId(null);
  }

  if (incoming.length === 0 && outgoing.length === 0) return null;

  return (
    <div className="flex flex-col gap-4">
      {incoming.length > 0 && (
        <div>
          <h2 className="text-sm font-bold tracking-tight mb-2 text-muted-foreground uppercase">
            Friend Requests ({incoming.length})
          </h2>
          <div className="border border-border rounded-lg p-2 flex flex-col gap-1">
            {incoming.map(req => (
              <div key={req.id} className="flex items-center justify-between gap-4 px-3 py-2 rounded-lg hover:bg-secondary/60 transition-colors">
                <Link href={`/member/${req.username}`} className="font-semibold tracking-tight text-foreground hover:text-primary transition-colors truncate">
                  {req.username}
                </Link>
                <div className="flex gap-1 flex-shrink-0">
                  <Button
                    size="icon"
                    variant="ghost"
                    onClick={() => handleAccept(req.id)}
                    disabled={loadingId === req.id}
                    title="Accept"
                    className="rounded-full h-8 w-8 hover:bg-green-500/20 hover:text-green-600"
                  >
                    <Check className="h-4 w-4" />
                  </Button>
                  <Button
                    size="icon"
                    variant="ghost"
                    onClick={() => handleReject(req.id)}
                    disabled={loadingId === req.id}
                    title="Reject"
                    className="rounded-full h-8 w-8 hover:bg-destructive/20 hover:text-destructive"
                  >
                    <X className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {outgoing.length > 0 && (
        <div>
          <h2 className="text-sm font-bold tracking-tight mb-2 text-muted-foreground uppercase">
            Sent Requests ({outgoing.length})
          </h2>
          <div className="border border-border rounded-lg p-2 flex flex-col gap-1">
            {outgoing.map(req => (
              <div key={req.id} className="flex items-center justify-between gap-4 px-3 py-2 rounded-lg hover:bg-secondary/60 transition-colors">
                <Link href={`/member/${req.username}`} className="font-semibold tracking-tight text-foreground hover:text-primary transition-colors truncate">
                  {req.username}
                </Link>
                <Button
                  size="icon"
                  variant="ghost"
                  onClick={() => handleCancel(req.id)}
                  disabled={loadingId === req.id}
                  title="Cancel Request"
                  className="rounded-full h-8 w-8 hover:bg-destructive/20 hover:text-destructive flex-shrink-0"
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
