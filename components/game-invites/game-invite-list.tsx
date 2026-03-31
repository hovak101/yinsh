'use client';

import Link from 'next/link';
import { Check, X, Swords } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { type GameInvite } from './game-invites-client';

interface GameInviteListProps {
  incoming: GameInvite[];
  outgoing: GameInvite[];
  loadingId: number | null;
  onAccept: (id: number) => void;
  onDecline: (id: number) => void;
  onCancel: (id: number) => void;
}

function formatTimeControl(ms: number | null): string | null {
  if (ms == null) return null;
  const mins = ms / 60000;
  return `${mins} min`;
}

function timeAgo(dateStr: string) {
  const diff = Date.now() - new Date(dateStr).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

export default function GameInviteList({
  incoming,
  outgoing,
  loadingId,
  onAccept,
  onDecline,
  onCancel,
}: GameInviteListProps) {
  if (incoming.length === 0 && outgoing.length === 0) return null;

  return (
    <div className="w-full max-w-md flex flex-col gap-4">
      {incoming.length > 0 && (
        <div>
          <h2 className="text-sm font-bold tracking-tight mb-2 text-muted-foreground uppercase flex items-center gap-1.5">
            <Swords className="h-3.5 w-3.5" />
            Game Invites ({incoming.length})
          </h2>
          <div className="border border-border rounded-lg p-2 flex flex-col gap-1">
            {incoming.map((invite) => (
              <div
                key={invite.id}
                className="flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg hover:bg-secondary/60 transition-colors"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <Link
                    href={`/member/${invite.opponent_username}`}
                    className="flex items-center gap-2 min-w-0"
                  >
                    {invite.opponent_avatar_url ? (
                      <img
                        src={invite.opponent_avatar_url}
                        alt={invite.opponent_username}
                        className="h-8 w-8 rounded-full object-cover flex-shrink-0"
                      />
                    ) : (
                      <span className="h-8 w-8 rounded-full bg-primary/20 text-primary flex items-center justify-center text-sm font-bold flex-shrink-0">
                        {invite.opponent_username.charAt(0).toUpperCase()}
                      </span>
                    )}
                    <div className="flex flex-col min-w-0">
                      <span className="font-semibold tracking-tight text-foreground truncate hover:text-primary transition-colors">
                        {invite.opponent_username}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        as {invite.sender_color === 'white' ? 'Black' : 'White'}
                        {invite.time_control_ms ? ` · ${formatTimeControl(invite.time_control_ms)}` : ''}
                        {' · '}{timeAgo(invite.created_at)}
                      </span>
                    </div>
                  </Link>
                </div>
                <div className="flex gap-1 flex-shrink-0">
                  <Button
                    size="icon"
                    variant="ghost"
                    onClick={() => onAccept(invite.id)}
                    disabled={loadingId === invite.id}
                    title="Accept"
                    className="rounded-full h-8 w-8 hover:bg-green-500/20 hover:text-green-600"
                  >
                    <Check className="h-4 w-4" />
                  </Button>
                  <Button
                    size="icon"
                    variant="ghost"
                    onClick={() => onDecline(invite.id)}
                    disabled={loadingId === invite.id}
                    title="Decline"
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
            Sent Invites ({outgoing.length})
          </h2>
          <div className="border border-border rounded-lg p-2 flex flex-col gap-1">
            {outgoing.map((invite) => (
              <div
                key={invite.id}
                className="flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg hover:bg-secondary/60 transition-colors"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <Link
                    href={`/member/${invite.opponent_username}`}
                    className="flex items-center gap-2 min-w-0"
                  >
                    {invite.opponent_avatar_url ? (
                      <img
                        src={invite.opponent_avatar_url}
                        alt={invite.opponent_username}
                        className="h-8 w-8 rounded-full object-cover flex-shrink-0"
                      />
                    ) : (
                      <span className="h-8 w-8 rounded-full bg-primary/20 text-primary flex items-center justify-center text-sm font-bold flex-shrink-0">
                        {invite.opponent_username.charAt(0).toUpperCase()}
                      </span>
                    )}
                    <div className="flex flex-col min-w-0">
                      <span className="font-semibold tracking-tight text-foreground truncate hover:text-primary transition-colors">
                        {invite.opponent_username}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        waiting
                        {invite.time_control_ms ? ` · ${formatTimeControl(invite.time_control_ms)}` : ''}
                        {' · '}{timeAgo(invite.created_at)}
                      </span>
                    </div>
                  </Link>
                </div>
                <Button
                  size="icon"
                  variant="ghost"
                  onClick={() => onCancel(invite.id)}
                  disabled={loadingId === invite.id}
                  title="Cancel Invite"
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
