import Link from 'next/link';
import { Trophy } from 'lucide-react';

interface LeaderboardEntry {
  rank: number;
  player_id: string;
  username: string;
  avatar_url: string | null;
  elo: number;
  weekly_delta: number;
  is_self: boolean;
}

interface FriendLeaderboardProps {
  entries: LeaderboardEntry[];
}

export default function FriendLeaderboard({ entries }: FriendLeaderboardProps) {
  return (
    <div className="flex flex-col gap-2 flex-1 min-h-0 p-4 bg-card rounded-2xl shadow-sm">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold tracking-tight flex items-center gap-2">
          <Trophy className="h-4 w-4" /> Friends Leaderboard
        </h2>
        <span className="text-xs text-muted-foreground">This Week</span>
      </div>
      <div className="border border-border rounded-lg p-2 flex flex-col gap-1 overflow-y-auto flex-1">
        {entries.length === 0 ? (
          <p className="text-xs text-muted-foreground text-center py-4">
            Add friends to see the leaderboard
          </p>
        ) : (
          entries.map((entry) => {
            const initial = entry.username[0]?.toUpperCase() ?? '?';
            const deltaStr =
              entry.weekly_delta > 0
                ? `+${entry.weekly_delta}`
                : entry.weekly_delta < 0
                  ? `${entry.weekly_delta}`
                  : '—';
            const deltaColor =
              entry.weekly_delta > 0
                ? 'text-green-500'
                : entry.weekly_delta < 0
                  ? 'text-red-500'
                  : 'text-muted-foreground';

            return (
              <Link
                key={entry.player_id}
                href={`/member/${entry.username}`}
                className={`flex items-center gap-3 px-3 py-2 rounded-lg hover:bg-secondary/60 transition-colors ${
                  entry.is_self ? 'bg-primary/5 ring-1 ring-primary/20' : ''
                }`}
              >
                <span className="text-xs text-muted-foreground w-5 text-right flex-shrink-0">
                  {entry.rank}
                </span>
                {entry.avatar_url ? (
                  <img
                    src={entry.avatar_url}
                    alt={entry.username}
                    className="h-7 w-7 rounded-full object-cover flex-shrink-0"
                  />
                ) : (
                  <span className="h-7 w-7 rounded-full bg-primary/20 text-primary flex items-center justify-center text-xs font-bold flex-shrink-0">
                    {initial}
                  </span>
                )}
                <span className="text-sm font-semibold tracking-tight truncate flex-1">
                  {entry.username}
                </span>
                <span className="text-sm font-bold flex-shrink-0 w-10 text-right">
                  {entry.elo}
                </span>
                <span className={`text-xs font-medium flex-shrink-0 w-10 text-right ${deltaColor}`}>
                  {deltaStr}
                </span>
              </Link>
            );
          })
        )}
      </div>
    </div>
  );
}
