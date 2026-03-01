// 1. Coordinate Types
export type AxialCoord = { q: number; r: number }; // Used for DB storage
export type CubeCoord = { q: number; r: number; s: number }; // Used for engine logic

export type PlayerColor = 'WHITE' | 'BLACK';
export type GameStatus = 'IN_PROGRESS' | 'WHITE_WINS' | 'BLACK_WINS' | 'DRAW';

export type CellContent = 'WHITE_RING' | 'BLACK_RING' | 'WHITE_MARKER' | 'BLACK_MARKER';
export type Phase = 'SETUP' | 'MAIN' | 'REMOVE_ROW' | 'REMOVE_RING' | 'FINISHED';

export interface BoardSnapshot {
  cells: Record<string, CellContent>;
  currentPlayer: PlayerColor;
  phase: Phase;
  score: { white: number; black: number };
  rows: [CubeCoord, CubeCoord][];
}

export interface ActionResponse {
  success: boolean;
  message?: string;
  state?: any;
}

// Minimal Supabase interface — injected by caller so this file stays isomorphic.
interface SupabaseLike {
  from(table: string): {
    select(cols: string): {
      eq(col: string, val: string): {
        order(col: string): Promise<{ data: any[] | null; error: any }>;
      };
    };
  };
}

export const ACTION = {
  PLACE_RING:  'place_ring',
  MOVE_RING:   'move_ring',
  REMOVE_ROW:  'remove_row',
  REMOVE_RING: 'remove_ring',
} as const;

// 2. Translation Utilities (use at the DB boundary in your API routes)
export function axialToCube(hex: AxialCoord): CubeCoord {
  return { q: hex.q, r: hex.r, s: -hex.q - hex.r };
}

export function cubeToAxial(cube: CubeCoord): AxialCoord {
  return { q: cube.q, r: cube.r };
}

// 3. The Core Game Engine Class (pure logic, no Supabase import)
export class YinshBoard {
  private grid: Map<string, CellContent>;
  private currentPlayer: PlayerColor;
  private phase: Phase;
  private ringsPlaced: { white: number; black: number };
  private score: { white: number; black: number };
  private supabase?: SupabaseLike;

  constructor(supabase?: SupabaseLike) {
    this.grid = new Map();
    this.currentPlayer = 'WHITE';
    this.phase = 'SETUP';
    this.ringsPlaced = { white: 0, black: 0 };
    this.score = { white: 0, black: 0 };
    this.supabase = supabase;
  }

  // ---------------------------------------------------------------------------
  // Private helpers
  // ---------------------------------------------------------------------------

  private key(c: CubeCoord): string {
    return `${c.q},${c.r},${c.s}`;
  }

  /**
   * Valid YINSH board positions: a hexagon of cube-radius 5 (91 cells) minus
   * the 6 corner cells where exactly two coordinates have |value| = 5.
   * Total: 91 − 6 = 85 intersections.
   */
  private isValidPosition(c: CubeCoord): boolean {
    const aq = Math.abs(c.q);
    const ar = Math.abs(c.r);
    const as = Math.abs(c.s);
    if (Math.max(aq, ar, as) > 5) return false;
    const count5 = (aq === 5 ? 1 : 0) + (ar === 5 ? 1 : 0) + (as === 5 ? 1 : 0);
    return count5 < 2;
  }

  /**
   * Unit step vector from `from` toward `to` along a hex axis.
   * Caller must ensure `isStraightLine(from, to)` is true and from !== to.
   */
  private directionOf(from: CubeCoord, to: CubeCoord): CubeCoord {
    const dq = to.q - from.q;
    const dr = to.r - from.r;
    const ds = to.s - from.s;
    const steps = Math.max(Math.abs(dq), Math.abs(dr), Math.abs(ds));
    return { q: dq / steps, r: dr / steps, s: ds / steps };
  }

  /** Cells strictly between `from` and `to` (both endpoints excluded). */
  private stepsBetween(from: CubeCoord, to: CubeCoord): CubeCoord[] {
    const dir = this.directionOf(from, to);
    const cells: CubeCoord[] = [];
    let cur: CubeCoord = { q: from.q + dir.q, r: from.r + dir.r, s: from.s + dir.s };
    while (cur.q !== to.q || cur.r !== to.r || cur.s !== to.s) {
      cells.push({ ...cur });
      cur = { q: cur.q + dir.q, r: cur.r + dir.r, s: cur.s + dir.s };
    }
    return cells;
  }

  /**
   * In cube coordinates (where q+r+s=0 for every valid cell) a straight hex
   * line requires exactly one of the three differences to be zero.
   */
  private isStraightLine(from: CubeCoord, to: CubeCoord): boolean {
    const dq = to.q - from.q;
    const dr = to.r - from.r;
    const ds = to.s - from.s;
    return dq === 0 || dr === 0 || ds === 0;
  }

  /** Parse an axial "q,r" string from the DB into a CubeCoord. */
  private parseAxial(s: string): CubeCoord {
    const [q, r] = s.split(',').map(Number);
    return axialToCube({ q, r });
  }

  // ---------------------------------------------------------------------------
  // PHASE 1 — Setup: each player places 5 rings alternately
  // ---------------------------------------------------------------------------

  public placeRing(to: CubeCoord, player: PlayerColor): ActionResponse {
    if (this.phase !== 'SETUP')
      return { success: false, message: 'Not in setup phase' };
    if (player !== this.currentPlayer)
      return { success: false, message: 'Not your turn' };
    if (!this.isValidPosition(to))
      return { success: false, message: 'Invalid board position' };

    const k = this.key(to);
    if (this.grid.has(k))
      return { success: false, message: 'Position already occupied' };

    this.grid.set(k, player === 'WHITE' ? 'WHITE_RING' : 'BLACK_RING');
    if (player === 'WHITE') this.ringsPlaced.white++;
    else this.ringsPlaced.black++;

    this.currentPlayer = this.currentPlayer === 'WHITE' ? 'BLACK' : 'WHITE';
    if (this.ringsPlaced.white === 5 && this.ringsPlaced.black === 5)
      this.phase = 'MAIN';

    return { success: true };
  }

  // ---------------------------------------------------------------------------
  // PHASE 2 — Main gameplay: move a ring, flip markers, detect rows
  // ---------------------------------------------------------------------------

  public attemptMove(from: CubeCoord, to: CubeCoord, player: PlayerColor): ActionResponse {
    if (this.phase !== 'MAIN')
      return { success: false, message: 'Not in main phase' };
    if (player !== this.currentPlayer)
      return { success: false, message: 'Not your turn' };

    const ringContent: CellContent  = player === 'WHITE' ? 'WHITE_RING'   : 'BLACK_RING';
    const markContent: CellContent  = player === 'WHITE' ? 'WHITE_MARKER' : 'BLACK_MARKER';

    if (this.grid.get(this.key(from)) !== ringContent)
      return { success: false, message: 'No friendly ring at source' };
    if (this.key(from) === this.key(to))
      return { success: false, message: 'Must move to a different position' };
    if (!this.isStraightLine(from, to))
      return { success: false, message: 'Move must be along a straight line' };
    if (!this.isValidPosition(to))
      return { success: false, message: 'Destination is not a valid board position' };
    if (this.grid.has(this.key(to)))
      return { success: false, message: 'Destination is occupied' };

    // Walk path from from+dir up to (but not including) `to`.
    // YINSH movement rule: the ring slides over empty cells, jumps over a run of
    // markers, and MUST land on the very first empty cell after the last marker.
    // State: 'empty_before' until the first marker; 'markers' from then on.
    const dir = this.directionOf(from, to);
    let state: 'empty_before' | 'markers' = 'empty_before';
    let cur: CubeCoord = { q: from.q + dir.q, r: from.r + dir.r, s: from.s + dir.s };

    while (cur.q !== to.q || cur.r !== to.r || cur.s !== to.s) {
      const content = this.grid.get(this.key(cur));

      if (content === 'WHITE_RING' || content === 'BLACK_RING')
        return { success: false, message: 'Path blocked by a ring' };

      if (content === 'WHITE_MARKER' || content === 'BLACK_MARKER') {
        state = 'markers';
      } else {
        // First empty cell after a marker run — the ring must stop here.
        // Since cur !== to, the requested destination overshoots.
        if (state === 'markers')
          return { success: false, message: 'Must stop at first empty cell after markers' };
      }

      cur = { q: cur.q + dir.q, r: cur.r + dir.r, s: cur.s + dir.s };
    }

    // Execute: flip every marker between from and to, then move the ring.
    for (const cell of this.stepsBetween(from, to)) {
      const content = this.grid.get(this.key(cell));
      if (content === 'WHITE_MARKER') this.grid.set(this.key(cell), 'BLACK_MARKER');
      else if (content === 'BLACK_MARKER') this.grid.set(this.key(cell), 'WHITE_MARKER');
    }

    this.grid.set(this.key(from), markContent);   // leave a marker where the ring was
    this.grid.set(this.key(to),   ringContent);   // ring lands at destination

    // If any 5-in-a-row was created, enter row-removal phase (same player goes next).
    // Otherwise hand the turn to the opponent.
    if (this.checkForRows().length > 0) {
      this.phase = 'REMOVE_ROW';
    } else {
      this.currentPlayer = this.currentPlayer === 'WHITE' ? 'BLACK' : 'WHITE';
    }

    return { success: true };
  }

  // ---------------------------------------------------------------------------
  // PHASE 3 — Board evaluation: find every run of ≥ 5 same-colour markers
  // ---------------------------------------------------------------------------

  public checkForRows(): [CubeCoord, CubeCoord][] {
    const results: [CubeCoord, CubeCoord][] = [];

    // Only three positive-axis directions are needed; scanning both would double-count.
    const axes: CubeCoord[] = [
      { q: 1, r: 0,  s: -1 },
      { q: 0, r: 1,  s: -1 },
      { q: 1, r: -1, s: 0  },
    ];

    for (const dir of axes) {
      for (const [k, content] of this.grid) {
        if (content !== 'WHITE_MARKER' && content !== 'BLACK_MARKER') continue;

        const [q, r, s] = k.split(',').map(Number);
        const cell: CubeCoord = { q, r, s };

        // Only start a run at the first cell (no same-colour predecessor).
        const prev: CubeCoord = { q: cell.q - dir.q, r: cell.r - dir.r, s: cell.s - dir.s };
        if (this.grid.get(this.key(prev)) === content) continue;

        // Walk forward collecting the full run.
        const run: CubeCoord[] = [];
        let cur = { ...cell };
        while (this.grid.get(this.key(cur)) === content) {
          run.push({ ...cur });
          cur = { q: cur.q + dir.q, r: cur.r + dir.r, s: cur.s + dir.s };
        }

        // Emit every window of exactly 5.
        for (let i = 0; i <= run.length - 5; i++) {
          results.push([run[i], run[i + 4]]);
        }
      }
    }

    return results;
  }

  // ---------------------------------------------------------------------------
  // PHASE 4 — Scoring: remove a 5-marker row, then remove one of your rings
  // ---------------------------------------------------------------------------

  public deleteRow(from: CubeCoord, to: CubeCoord, player: PlayerColor): ActionResponse {
    if (this.phase !== 'REMOVE_ROW')
      return { success: false, message: 'Not in row-removal phase' };
    if (player !== this.currentPlayer)
      return { success: false, message: 'Not your turn' };
    if (this.key(from) === this.key(to))
      return { success: false, message: 'Row cannot be a single cell' };
    if (!this.isStraightLine(from, to))
      return { success: false, message: 'Not a straight line' };

    const markerContent: CellContent = player === 'WHITE' ? 'WHITE_MARKER' : 'BLACK_MARKER';
    const cells = [from, ...this.stepsBetween(from, to), to];

    if (cells.length !== 5)
      return { success: false, message: 'Row must be exactly 5 markers' };

    for (const cell of cells) {
      if (this.grid.get(this.key(cell)) !== markerContent)
        return { success: false, message: 'Not all cells contain your markers' };
    }

    for (const cell of cells) this.grid.delete(this.key(cell));

    this.score[player.toLowerCase() as 'white' | 'black']++;
    this.phase = 'REMOVE_RING';

    return { success: true };
  }

  public removeRing(coord: CubeCoord, player: PlayerColor): ActionResponse {
    if (this.phase !== 'REMOVE_RING')
      return { success: false, message: 'Not in ring-removal phase' };
    if (player !== this.currentPlayer)
      return { success: false, message: 'Not your turn' };

    const ringContent: CellContent = player === 'WHITE' ? 'WHITE_RING' : 'BLACK_RING';
    const k = this.key(coord);

    if (this.grid.get(k) !== ringContent)
      return { success: false, message: 'No friendly ring at that position' };

    this.grid.delete(k);

    const scoreKey = player.toLowerCase() as 'white' | 'black';
    if (this.score[scoreKey] >= 3) {
      this.phase = 'FINISHED';
      return { success: true };
    }

    // If rows still exist (e.g. multiple simultaneous rows), stay on same player.
    if (this.checkForRows().length > 0) {
      this.phase = 'REMOVE_ROW';
    } else {
      this.phase = 'MAIN';
      this.currentPlayer = this.currentPlayer === 'WHITE' ? 'BLACK' : 'WHITE';
    }

    return { success: true };
  }

  // ---------------------------------------------------------------------------
  // PHASE 5 — Win detection
  // ---------------------------------------------------------------------------

  public checkWinCondition(): GameStatus {
    if (this.score.white >= 3) return 'WHITE_WINS';
    if (this.score.black >= 3) return 'BLACK_WINS';
    return 'IN_PROGRESS';
  }

  // ---------------------------------------------------------------------------
  // Public state snapshot
  // ---------------------------------------------------------------------------

  public getState(): BoardSnapshot {
    return {
      cells: Object.fromEntries(this.grid) as Record<string, CellContent>,
      currentPlayer: this.currentPlayer,
      phase: this.phase,
      score: { ...this.score },
      rows: this.phase === 'REMOVE_ROW' ? this.checkForRows() : [],
    };
  }

  // ---------------------------------------------------------------------------
  // State reconstruction from DB action log
  // ---------------------------------------------------------------------------

  public async loadBoardFromDb(gameId: string): Promise<boolean> {
    if (!this.supabase) return false;

    try {
      const { data, error } = await this.supabase
        .from('game_actions')
        .select('*')
        .eq('game_id', gameId)
        .order('sequence_number');

      if (error || !data) return false;

      for (const row of data) {
        const coord1: CubeCoord = this.parseAxial(row.coord_1);
        const coord2: CubeCoord | null = row.coord_2 ? this.parseAxial(row.coord_2) : null;
        const player = this.currentPlayer;

        let result: ActionResponse;
        switch (row.action_type) {
          case ACTION.PLACE_RING:
            result = this.placeRing(coord1, player);
            break;
          case ACTION.MOVE_RING:
            if (!coord2) return false;
            result = this.attemptMove(coord1, coord2, player);
            break;
          case ACTION.REMOVE_ROW:
            if (!coord2) return false;
            result = this.deleteRow(coord1, coord2, player);
            break;
          case ACTION.REMOVE_RING:
            result = this.removeRing(coord1, player);
            break;
          default:
            return false;
        }

        if (!result.success) return false;
      }

      return true;
    } catch {
      return false;
    }
  }
}
