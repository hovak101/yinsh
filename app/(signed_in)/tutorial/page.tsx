'use client';

import React, { useState, useMemo } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import Link from 'next/link';
import LocalGameBoard from '@/components/yinsh/local-game-board';
import { YinshBoard } from '@/lib/yinsh/YinshBoard';
import type { CubeCoord } from '@/lib/yinsh/YinshBoard';

function c(q: number, r: number): CubeCoord {
  return { q, r, s: -q - r };
}

interface Step {
  title: string;
  description: string;
  buildBoard: () => YinshBoard;
}

const STEPS: Step[] = [
  {
    title: 'Place Rings',
    description:
      'Each player places 5 rings on the board, alternating turns (White first). Tap any empty intersection to place a ring. Once all 10 rings are placed, the main game begins.',
    buildBoard: () => new YinshBoard(),
  },
  {
    title: 'Move & Flip',
    description:
      'Select one of your rings and slide it along a straight line to an empty space. A marker is left behind where the ring was.\n\nWhen your ring passes over markers, they all flip color. This is the core mechanic — flip opponent markers to build your rows.',
    buildBoard: () => {
      const b = new YinshBoard();
      const positions: [number, number][] = [
        [0, -2], [1, -3], [-2, 0], [3, -1], [2, -1],
        [-1, 3], [-3, 1], [0, 3], [3, -3], [-3, 3],
      ];
      for (const [q, r] of positions) {
        b.placeRing(c(q, r), b.getState().currentPlayer);
      }
      return b;
    },
  },
  {
    title: 'Score & Win',
    description:
      'Form 5 of your markers in a row to score! Remove those 5 markers and one of your rings from the board.\n\nFirst to 3 points wins. Each score costs you a ring, so the game gets harder as you progress.\n\nTips:\n• Rings move in straight lines only\n• Rings cannot jump over other rings\n• A ring can jump over markers but must land on the first empty space after them',
    buildBoard: () => {
      const b = new YinshBoard();
      const positions: [number, number][] = [
        [0, -2], [1, -3], [-2, 0], [3, -1], [2, -1],
        [-1, 3], [-3, 1], [0, 3], [3, -3], [-3, 3],
      ];
      for (const [q, r] of positions) {
        b.placeRing(c(q, r), b.getState().currentPlayer);
      }
      return b;
    },
  },
];

export default function TutorialPage() {
  const [stepIndex, setStepIndex] = useState(0);
  const step = STEPS[stepIndex];
  const board = useMemo(() => step.buildBoard(), [stepIndex]);

  const sideContent = (
    <div className="flex flex-col gap-4 flex-1 min-h-0">
      <Link
        href="/home"
        className="text-xs text-muted-foreground hover:text-foreground transition-colors flex items-center gap-1"
      >
        <ChevronLeft className="h-3 w-3" /> Back to Home
      </Link>

      <div className="text-xs text-muted-foreground text-center">
        {stepIndex + 1} / {STEPS.length}
      </div>

      <h2 className="text-lg font-bold tracking-tight text-center">
        {step.title}
      </h2>

      <div className="flex-1 overflow-y-auto">
        <p className="text-sm text-muted-foreground leading-relaxed whitespace-pre-line">
          {step.description}
        </p>
      </div>

      <div className="flex items-center justify-between gap-2 shrink-0">
        <Button
          variant="ghost"
          size="icon"
          className="h-9 w-9"
          onClick={() => setStepIndex(Math.max(0, stepIndex - 1))}
          disabled={stepIndex === 0}
        >
          <ChevronLeft className="w-5 h-5" />
        </Button>

        <div className="flex gap-1">
          {STEPS.map((_, i) => (
            <button
              key={i}
              onClick={() => setStepIndex(i)}
              className={`h-1.5 rounded-full transition-all ${
                i === stepIndex ? 'w-4 bg-primary' : 'w-1.5 bg-muted-foreground/30'
              }`}
            />
          ))}
        </div>

        <Button
          variant="ghost"
          size="icon"
          className="h-9 w-9"
          onClick={() => setStepIndex(Math.min(STEPS.length - 1, stepIndex + 1))}
          disabled={stepIndex === STEPS.length - 1}
        >
          <ChevronRight className="w-5 h-5" />
        </Button>
      </div>

      {stepIndex === STEPS.length - 1 && (
        <Button asChild className="w-full rounded-full">
          <Link href="/game/create">Start Playing</Link>
        </Button>
      )}
    </div>
  );

  return (
    <LocalGameBoard
      key={stepIndex}
      initialBoard={board}
      sideContent={sideContent}
    />
  );
}
