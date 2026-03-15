import React from 'react';
import { PIECE_SCALE } from '@/lib/yinsh/board-geometry';

export function BoardDefs() {
  return (
    <defs>
      <filter id="pieceShadow" x="-50%" y="-50%" width="200%" height="200%">
        <feDropShadow dx="0" dy="1" stdDeviation="1.5" floodOpacity="0.25" />
      </filter>
      <marker
        id="lastMoveArrow"
        viewBox="0 0 10 10"
        refX="5" refY="5"
        markerWidth="4" markerHeight="4"
        orient="auto-start-reverse"
      >
        <path d="M 0 0 L 10 5 L 0 10 z" fill="hsl(var(--move-highlight))" opacity="0.4" />
      </marker>
      <radialGradient id="boardBg" cx="50%" cy="50%" r="60%">
        <stop offset="0%" stopColor="hsl(var(--card))" />
        <stop offset="100%" stopColor="hsl(var(--background))" />
      </radialGradient>
    </defs>
  );
}

export function Ring({ x, y, color }: { x: number; y: number; color: 'WHITE' | 'BLACK' }) {
  const stroke = color === 'WHITE'
    ? 'hsl(var(--white-player))'
    : 'hsl(var(--black-player))';
  const highlight = color === 'WHITE'
    ? 'hsl(40 30% 96%)'
    : 'hsl(0 0% 28%)';
  return (
    <g filter="url(#pieceShadow)">
      <circle cx={x} cy={y} r={11 * PIECE_SCALE} fill="none" stroke={stroke} strokeWidth={4 * PIECE_SCALE} />
      <circle cx={x} cy={y} r={13.5 * PIECE_SCALE} fill="none" stroke={highlight} strokeWidth={0.5 * PIECE_SCALE} opacity={0.5} />
    </g>
  );
}

export function Marker({ x, y, color }: { x: number; y: number; color: 'WHITE' | 'BLACK' }) {
  const fill = color === 'WHITE'
    ? 'hsl(var(--white-player))'
    : 'hsl(var(--black-player))';
  return (
    <circle
      cx={x} cy={y} r={10 * PIECE_SCALE}
      fill={fill}
      filter="url(#pieceShadow)"
      style={{ transition: 'fill 0.3s ease' }}
    />
  );
}
