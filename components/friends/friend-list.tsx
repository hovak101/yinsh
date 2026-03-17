'use client';

import Link from 'next/link';
import { Play, Users } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface Friend {
  id: string;
  username: string;
  avatar_url: string | null;
}

interface FriendListProps {
  friends: Friend[];
}

export default function FriendList({ friends }: FriendListProps) {
  if (friends.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center gap-2 py-8">
        <Users className="h-8 w-8 text-muted-foreground opacity-50" />
        <p className="text-sm font-medium tracking-tight text-muted-foreground">No friends yet.</p>
      </div>
    );
  }

  return (
    <div>
      <h2 className="text-sm font-bold tracking-tight mb-2 text-muted-foreground uppercase">
        Friends ({friends.length})
      </h2>
      <div className="border border-border rounded-lg p-2 max-h-80 overflow-y-auto flex flex-col gap-1">
      {friends.map(friend => (
        <div key={friend.id} className="flex items-center justify-between gap-4 px-3 py-2 rounded-lg hover:bg-secondary/60 transition-colors">
          <Link href={`/member/${friend.username}`} className="flex items-center gap-2 font-semibold tracking-tight text-foreground hover:text-primary transition-colors truncate">
            {friend.avatar_url ? (
              <img src={friend.avatar_url} alt={friend.username} className="h-8 w-8 rounded-full object-cover flex-shrink-0" />
            ) : (
              <span className="h-8 w-8 rounded-full bg-primary/20 text-primary flex items-center justify-center text-sm font-bold flex-shrink-0">
                {friend.username.charAt(0).toUpperCase()}
              </span>
            )}
            {friend.username}
          </Link>
          <Button variant="default" size="icon" asChild className="rounded-full h-8 w-8 hover:scale-110 transition-transform shadow-md flex-shrink-0">
            <Link href={`/game/create?opponent_id=${friend.id}&opponent_username=${encodeURIComponent(friend.username)}`}>
              <Play className="h-4 w-4" />
            </Link>
          </Button>
        </div>
      ))}
      </div>
    </div>
  );
}
