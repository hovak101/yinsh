'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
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
}

export default function FriendRequests({ incoming, outgoing }: FriendRequestsProps) {
  const router = useRouter();
  const [incomingList, setIncomingList] = useState(incoming);
  const [outgoingList, setOutgoingList] = useState(outgoing);
  const [loadingId, setLoadingId] = useState<number | null>(null);

  async function handleAccept(requestId: number) {
    setLoadingId(requestId);
    const res = await fetch('/api/friend-requests', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ request_id: requestId, action: 'accept' }),
    });
    if (res.ok) {
      router.refresh();
    }
    setLoadingId(null);
  }

  async function handleReject(requestId: number) {
    setLoadingId(requestId);
    const res = await fetch('/api/friend-requests', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ request_id: requestId, action: 'reject' }),
    });
    if (res.ok) {
      setIncomingList(prev => prev.filter(r => r.id !== requestId));
    }
    setLoadingId(null);
  }

  async function handleCancel(requestId: number) {
    setLoadingId(requestId);
    const res = await fetch('/api/friend-requests', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ request_id: requestId }),
    });
    if (res.ok) {
      setOutgoingList(prev => prev.filter(r => r.id !== requestId));
    }
    setLoadingId(null);
  }

  if (incomingList.length === 0 && outgoingList.length === 0) return null;

  return (
    <div className="flex flex-col gap-4">
      {incomingList.length > 0 && (
        <div>
          <h2 className="text-sm font-bold tracking-tight mb-2 text-muted-foreground uppercase">
            Friend Requests ({incomingList.length})
          </h2>
          <div className="border border-border rounded-lg p-2 flex flex-col gap-1">
            {incomingList.map(req => (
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

      {outgoingList.length > 0 && (
        <div>
          <h2 className="text-sm font-bold tracking-tight mb-2 text-muted-foreground uppercase">
            Sent Requests ({outgoingList.length})
          </h2>
          <div className="border border-border rounded-lg p-2 flex flex-col gap-1">
            {outgoingList.map(req => (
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
