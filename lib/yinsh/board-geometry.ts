import {
  CubeCoord,
  PlayerColor,
  cubeToAxial,
} from './YinshBoard';

export const HEX_SIZE = 32;
export const PIECE_SCALE = 1.6;
export const BOARD_LINE_WIDTH = 2;
export const INTERSECTION_DOT_SIZE = Math.max(BOARD_LINE_WIDTH, 2);
export const SHOW_INTERSECTION_DOTS = false
const SQRT3 = Math.sqrt(3);

export function hexToPixel(q: number, r: number): { x: number; y: number } {
  return {
    x: HEX_SIZE * 1.5 * q,
    y: HEX_SIZE * ((SQRT3 / 2) * q + SQRT3 * r),
  };
}

export function cubeKey(c: CubeCoord): string {
  return `${c.q},${c.r},${c.s}`;
}

export function coordToAxial(c: CubeCoord): string {
  return `${cubeToAxial(c).q},${cubeToAxial(c).r}`;
}

export const VALID_CELLS = ((): CubeCoord[] => {
  const cells: CubeCoord[] = [];
  for (let q = -5; q <= 5; q++) {
    for (let r = -5; r <= 5; r++) {
      const s = -q - r;
      if (Math.abs(s) > 5) continue;
      const count5 =
        (Math.abs(q) === 5 ? 1 : 0) +
        (Math.abs(r) === 5 ? 1 : 0) +
        (Math.abs(s) === 5 ? 1 : 0);
      if (count5 < 2) cells.push({ q, r, s });
    }
  }
  return cells;
})();

export const VALID_SET = new Set(VALID_CELLS.map(cubeKey));

export const POS_DIRS: CubeCoord[] = [
  { q: 1, r: -1, s: 0 },
  { q: 1, r: 0, s: -1 },
  { q: 0, r: 1, s: -1 },
];

export const GRID_LINES = ((): [CubeCoord, CubeCoord][] => {
  const lines: [CubeCoord, CubeCoord][] = [];
  for (const c of VALID_CELLS) {
    for (const d of POS_DIRS) {
      const n = { q: c.q + d.q, r: c.r + d.r, s: c.s + d.s };
      if (VALID_SET.has(cubeKey(n))) lines.push([c, n]);
    }
  }
  return lines;
})();

export function rowCells(from: CubeCoord, to: CubeCoord): CubeCoord[] {
  const dq = to.q - from.q, dr = to.r - from.r, ds = to.s - from.s;
  const steps = Math.max(Math.abs(dq), Math.abs(dr), Math.abs(ds));
  const dirQ = dq / steps, dirR = dr / steps, dirS = ds / steps;
  const cells: CubeCoord[] = [];
  for (let i = 0; i <= steps; i++) {
    cells.push({ q: from.q + i * dirQ, r: from.r + i * dirR, s: from.s + i * dirS });
  }
  return cells;
}

export function computeValidDestinations(
  cells: Record<string, string>,
  from: CubeCoord,
  player: PlayerColor,
): CubeCoord[] {
  const ringContent = player === 'WHITE' ? 'WHITE_RING' : 'BLACK_RING';
  const fromKey = cubeKey(from);
  if (cells[fromKey] !== ringContent) return [];

  const results: CubeCoord[] = [];

  for (const to of VALID_CELLS) {
    const toKey = cubeKey(to);
    if (fromKey === toKey) continue;
    if (cells[toKey]) continue;

    const dq = to.q - from.q, dr = to.r - from.r, ds = to.s - from.s;
    if (dq !== 0 && dr !== 0 && ds !== 0) continue;

    const steps = Math.max(Math.abs(dq), Math.abs(dr), Math.abs(ds));
    const dirQ = dq / steps, dirR = dr / steps, dirS = ds / steps;

    let blocked = false;
    let state: 'empty_before' | 'markers' = 'empty_before';
    let curQ = from.q + dirQ, curR = from.r + dirR, curS = from.s + dirS;

    while (curQ !== to.q || curR !== to.r || curS !== to.s) {
      const content = cells[`${curQ},${curR},${curS}`];
      if (content === 'WHITE_RING' || content === 'BLACK_RING') {
        blocked = true;
        break;
      }
      if (content === 'WHITE_MARKER' || content === 'BLACK_MARKER') {
        state = 'markers';
      } else {
        if (state === 'markers') {
          blocked = true;
          break;
        }
      }
      curQ += dirQ; curR += dirR; curS += dirS;
    }

    if (!blocked) results.push(to);
  }

  return results;
}

export const BOARD_VIEWBOX = '-270 -280 540 560';

export function cubeToNotation(c: CubeCoord): string {
  const letter = String.fromCharCode('a'.charCodeAt(0) + c.q + 5); // a-k for q=-5..5
  const number = c.r + 6; // 1-11 for r=-5..5
  return `${letter}${number}`;
}

export function axialToNotation(axialStr: string): string {
  const [q, r] = axialStr.split(',').map(Number);
  return cubeToNotation({ q, r, s: -q - r });
}
