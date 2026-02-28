// 1. Coordinate Types
export type AxialCoord = { q: number; r: number }; // Used for DB storage
export type CubeCoord = { q: number; r: number; s: number }; // Used for Engine logic

export type PlayerColor = 'WHITE' | 'BLACK';
export type GameStatus = 'IN_PROGRESS' | 'WHITE_WINS' | 'BLACK_WINS' | 'DRAW';

export interface ActionResponse {
  success: boolean;
  message?: string;
  state?: any; 
}

// 2. Translation Utilities (Use these at the DB boundary in your API route)
export function axialToCube(hex: AxialCoord): CubeCoord {
    return { q: hex.q, r: hex.r, s: -hex.q - hex.r };
}

export function cubeToAxial(cube: CubeCoord): AxialCoord {
    return { q: cube.q, r: cube.r };
}

// 3. The Core Game Engine Class (Now running on Cube math)
export class YinshBoard {
  // We can serialize the CubeCoord into a string like "q,r,s" for the Map key
  private grid: Map<string, string>; 
  private currentPlayer: PlayerColor;

  constructor() {
    this.grid = new Map();
    this.currentPlayer = 'WHITE'; 
  }

  // Load state (receives Axial from DB, translates to Cube internally)
  public async loadBoardFromDb(gameId: string): Promise<boolean> {
    return true; 
  }

  // PHASE 1: Setup
  public placeRing(to: CubeCoord, player: PlayerColor): ActionResponse {
    return { success: true };
  }

  // PHASE 2: Main Gameplay
  public attemptMove(from: CubeCoord, to: CubeCoord, player: PlayerColor): ActionResponse {
    // Math is now much easier: a valid straight line means exactly one 
    // of the axes (q, r, or s) must remain constant between `from` and `to`.
    return { success: true };
  }

  // PHASE 3: Board Evaluation
  public checkForRows(): [CubeCoord, CubeCoord][] {
    return []; 
  }

  // PHASE 4: Scoring
  public deleteRow(from: CubeCoord, to: CubeCoord, player: PlayerColor): ActionResponse {
    return { success: true };
  }

  public removeRing(coord: CubeCoord, player: PlayerColor): ActionResponse {
    return { success: true };
  }

  // PHASE 5: Game Loop Checking
  public checkWinCondition(): GameStatus {
    return 'IN_PROGRESS';
  }
}