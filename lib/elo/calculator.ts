export const DEFAULT_RATING = 1200;
const K_FACTOR_NEW = 40;
const K_FACTOR_ESTABLISHED = 20;
const NEW_PLAYER_THRESHOLD = 30;

export function getKFactor(gamesPlayed: number): number {
  return gamesPlayed < NEW_PLAYER_THRESHOLD ? K_FACTOR_NEW : K_FACTOR_ESTABLISHED;
}

export function expectedScore(playerRating: number, opponentRating: number): number {
  return 1.0 / (1.0 + Math.pow(10, (opponentRating - playerRating) / 400));
}

export function calculateRatingChange(
  playerRating: number,
  opponentRating: number,
  actualScore: 0 | 1,
  gamesPlayed: number,
): { newRating: number; delta: number } {
  const k = getKFactor(gamesPlayed);
  const expected = expectedScore(playerRating, opponentRating);
  const delta = Math.round(k * (actualScore - expected));
  return { newRating: playerRating + delta, delta };
}

export function previewRatingChanges(
  winnerRating: number,
  loserRating: number,
  winnerGamesPlayed: number,
  loserGamesPlayed: number,
): { winnerDelta: number; loserDelta: number } {
  const winner = calculateRatingChange(winnerRating, loserRating, 1, winnerGamesPlayed);
  const loser = calculateRatingChange(loserRating, winnerRating, 0, loserGamesPlayed);
  return { winnerDelta: winner.delta, loserDelta: loser.delta };
}
