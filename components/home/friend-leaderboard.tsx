import { Trophy } from 'lucide-react';

const PLACEHOLDER_FRIENDS = [
  { rank: 1, initial: 'A', username: 'alice', elo: 1482 },
  { rank: 2, initial: 'B', username: 'bob', elo: 1390 },
  { rank: 3, initial: 'C', username: 'carol', elo: 1311 },
  { rank: 4, initial: 'D', username: 'dave', elo: 1278 },
  { rank: 5, initial: 'E', username: 'eve', elo: 1205 },
];

export default function FriendLeaderboard() {
  return (
    <div className="flex flex-col gap-2 flex-1 min-h-0">
      <h2 className="text-sm font-semibold tracking-tight flex items-center gap-2">
        <Trophy className="h-4 w-4" /> Friends
      </h2>
      <div className="border border-border rounded-lg p-2 flex flex-col gap-1 overflow-y-auto flex-1">
        {PLACEHOLDER_FRIENDS.map((f) => (
          <div
            key={f.rank}
            className="flex items-center gap-3 px-3 py-2 rounded-lg hover:bg-secondary/60 transition-colors"
          >
            <span className="text-xs text-muted-foreground w-4 text-right flex-shrink-0">
              {f.rank}
            </span>
            <span className="h-7 w-7 rounded-full bg-primary/20 text-primary flex items-center justify-center text-xs font-bold flex-shrink-0">
              {f.initial}
            </span>
            <span className="text-sm font-semibold tracking-tight truncate flex-1">
              {f.username}
            </span>
            <span className="text-sm font-bold flex-shrink-0">{f.elo}</span>
          </div>
        ))}
        <p className="text-xs text-muted-foreground text-center py-2">Coming soon</p>
      </div>
    </div>
  );
}
