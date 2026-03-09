'use client';

import Link from 'next/link';
import { Play } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface Friend {
  id: string;
  username: string;
}

interface FriendListProps {
  friends: Friend[];
}

export default function FriendList({ friends }: FriendListProps) {
  if (friends.length === 0) {
    return <p className="text-muted-foreground">No friends yet.</p>;
  }

  return (
    <div className="grid grid-cols-[1fr_auto] gap-y-2">
      {friends.map(friend => (
        <>
          <span key={`name-${friend.id}`} className="self-center">{friend.username}</span>
          <Button key={`btn-${friend.id}`} variant="ghost" size="icon" asChild>
            <Link href={`/game/create?opponent_id=${friend.id}&opponent_username=${encodeURIComponent(friend.username)}`}>
              <Play className="h-4 w-4" />
            </Link>
          </Button>
        </>
      ))}
    </div>
  );
}
