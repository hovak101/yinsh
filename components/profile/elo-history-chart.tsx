'use client';

import { useState, useMemo } from 'react';
import { TrendingUp } from 'lucide-react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
} from 'recharts';
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
} from '@/components/ui/dropdown-menu';
import { Button } from '@/components/ui/button';
import type { RatingHistoryEntry, GameMode } from '@/lib/elo/types';

type Timeframe = '1w' | '1m' | '1y' | 'all';

const TIMEFRAMES: { value: Timeframe; label: string }[] = [
  { value: '1w', label: '1W' },
  { value: '1m', label: '1M' },
  { value: '1y', label: '1Y' },
  { value: 'all', label: 'All' },
];

function getTimeframeCutoff(tf: Timeframe): Date | null {
  if (tf === 'all') return null;
  const now = new Date();
  if (tf === '1w') now.setDate(now.getDate() - 7);
  else if (tf === '1m') now.setDate(now.getDate() - 30);
  else if (tf === '1y') now.setFullYear(now.getFullYear() - 1);
  return now;
}

interface ChartPoint {
  date: string;
  rating: number;
  label: string;
  delta: number;
}

interface EloHistoryChartProps {
  ratingHistory: RatingHistoryEntry[];
  gameModes: GameMode[];
}

export default function EloHistoryChart({ ratingHistory, gameModes }: EloHistoryChartProps) {
  const availableModes = useMemo(() => {
    const modesInHistory = new Set(ratingHistory.map(e => e.game_mode));
    return gameModes.filter(m => modesInHistory.has(m.id));
  }, [ratingHistory, gameModes]);

  const [selectedMode, setSelectedMode] = useState<string>(
    availableModes[0]?.id ?? 'standard'
  );
  const [selectedTimeframe, setSelectedTimeframe] = useState<Timeframe>('all');

  const chartData = useMemo(() => {
    const modeEntries = ratingHistory.filter(e => e.game_mode === selectedMode);
    const cutoff = getTimeframeCutoff(selectedTimeframe);
    const filtered = cutoff
      ? modeEntries.filter(e => new Date(e.created_at) >= cutoff)
      : modeEntries;

    if (filtered.length === 0) return [];

    const points: ChartPoint[] = [];

    // Prepend initial point using the first entry's rating_before
    const first = filtered[0];
    const firstDate = new Date(first.created_at);
    points.push({
      date: firstDate.toISOString(),
      rating: first.rating_before,
      label: firstDate.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
      delta: 0,
    });

    for (const entry of filtered) {
      const d = new Date(entry.created_at);
      points.push({
        date: d.toISOString(),
        rating: entry.rating_after,
        label: d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
        delta: entry.rating_delta,
      });
    }

    return points;
  }, [ratingHistory, selectedMode, selectedTimeframe]);

  const selectedModeName = gameModes.find(m => m.id === selectedMode)?.name ?? selectedMode;

  return (
    <div className="border border-border rounded-lg p-3">
      {/* Header */}
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-2 text-sm font-semibold tracking-tight">
          <TrendingUp className="h-4 w-4" />
          Rating History
        </div>
        {availableModes.length > 1 && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm" className="text-xs h-7">
                {selectedModeName}
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {availableModes.map(mode => (
                <DropdownMenuItem
                  key={mode.id}
                  onClick={() => setSelectedMode(mode.id)}
                >
                  {mode.name}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>

      {/* Timeframe buttons */}
      <div className="flex gap-1 mb-3">
        {TIMEFRAMES.map(tf => (
          <button
            key={tf.value}
            onClick={() => setSelectedTimeframe(tf.value)}
            className={`px-2 py-0.5 rounded text-xs font-medium transition-colors ${
              selectedTimeframe === tf.value
                ? 'bg-primary text-primary-foreground'
                : 'bg-secondary text-muted-foreground hover:text-foreground'
            }`}
          >
            {tf.label}
          </button>
        ))}
      </div>

      {/* Chart */}
      {chartData.length === 0 ? (
        <div className="h-48 flex items-center justify-center text-sm text-muted-foreground">
          No rated games in this period.
        </div>
      ) : (
        <div className="h-48">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={chartData} margin={{ top: 5, right: 5, bottom: 20, left: 0 }}>
              <XAxis
                dataKey="label"
                tick={{ fontSize: 12, fill: 'hsl(var(--muted-foreground))' }}
                tickLine={false}
                axisLine={false}
                interval="preserveStartEnd"
                angle={-35}
                textAnchor="end"
                dy={5}
              />
              <YAxis
                width={45}
                tick={{ fontSize: 12, fill: 'hsl(var(--muted-foreground))' }}
                tickLine={false}
                axisLine={false}
                domain={['auto', 'auto']}
              />
              <Tooltip content={<CustomTooltip />} />
              <Line
                type="linear"
                dataKey="rating"
                stroke="hsl(var(--chart-1))"
                strokeWidth={2}
                dot={chartData.length <= 2}
                activeDot={{ r: 4 }}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}

function CustomTooltip({ active, payload }: { active?: boolean; payload?: Array<{ payload: ChartPoint }> }) {
  if (!active || !payload?.length) return null;
  const point = payload[0].payload;
  const date = new Date(point.date).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });

  const deltaStr = point.delta > 0 ? `+${point.delta}` : `${point.delta}`;
  const deltaColor = point.delta > 0 ? 'text-green-500' : point.delta < 0 ? 'text-red-500' : 'text-muted-foreground';

  return (
    <div className="bg-popover border border-border rounded-lg px-3 py-2 shadow-md text-sm">
      <p className="text-muted-foreground text-xs">{date}</p>
      <div className="flex items-center gap-2">
        <span className="font-semibold">{point.rating}</span>
        {point.delta !== 0 && (
          <span className={`text-xs font-medium ${deltaColor}`}>{deltaStr}</span>
        )}
      </div>
    </div>
  );
}
