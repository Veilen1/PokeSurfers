/** Game rules shared by the API and the offline guest client. */

export const SPEED_START = 11
export const SPEED_PER_METER = 0.018
/** The early curve tops out at 30 m/s around 1,056 m. */
export const EARLY_SPEED_CAP = 30
/** From here the late logarithmic ramp begins. */
export const LATE_SPEED_START_DISTANCE = 2_000
/** Every doubling of the late distance adds this many m/s. */
export const LATE_SPEED_LOG_SCALE = 6
export const LATE_SPEED_LOG_DISTANCE = 1_000
export const POINTS_PER_METER = 8
export const MAX_MULTIPLIER = 10
export const DOUBLE_SCORE_FACTOR = 2
export const MAX_RUN_DURATION_MS = 14_400_000
export const MAX_RUN_SCORE = 1_000_000_000
export const MAX_RUN_COINS = 1_000_000

/** Speed curve used by the runner and by run validation. */
export function speedAt(distance: number): number {
  if (distance <= LATE_SPEED_START_DISTANCE) {
    return Math.min(SPEED_START + distance * SPEED_PER_METER, EARLY_SPEED_CAP)
  }
  return EARLY_SPEED_CAP + LATE_SPEED_LOG_SCALE * Math.log2(
    1 + (distance - LATE_SPEED_START_DISTANCE) / LATE_SPEED_LOG_DISTANCE,
  )
}

/**
 * Highest score that a perfect run of this duration could reach. It assumes
 * the ×10 multiplier and the ×2 Great Ball bonus from the first metre, so it
 * is deliberately generous; it still rejects absurd short runs.
 */
export function maxScoreForDuration(durationMs: number): number {
  const seconds = Math.max(0, durationMs / 1_000)
  let distance = 0
  let score = 0
  for (let elapsed = 0; elapsed < seconds; elapsed += 1) {
    const speed = speedAt(distance)
    distance += speed
    score += speed * POINTS_PER_METER * MAX_MULTIPLIER * DOUBLE_SCORE_FACTOR
  }
  return Math.ceil(score + 5_000)
}

export function maxCoinsForDuration(durationMs: number): number {
  return Math.ceil((Math.max(0, durationMs) / 1_000) * 8 + 20)
}

export function levelForXp(xp: number): number {
  return Math.floor(xp / 100) + 1
}

export function isValidRun(
  score: number,
  durationMs: number,
  collectedCoins: number,
): boolean {
  if (!Number.isSafeInteger(score) || !Number.isSafeInteger(durationMs) || !Number.isSafeInteger(collectedCoins)) {
    return false
  }

  if (score < 0 || durationMs < 1_000 || durationMs > MAX_RUN_DURATION_MS || collectedCoins < 0) {
    return false
  }

  if (score > MAX_RUN_SCORE || collectedCoins > MAX_RUN_COINS) return false
  return score <= maxScoreForDuration(durationMs)
    && collectedCoins <= maxCoinsForDuration(durationMs)
}

export function rewardsForRun(score: number, durationMs: number, collectedCoins: number) {
  return {
    coins: collectedCoins + Math.floor(score / 500),
    xp: Math.floor(score / 250) + Math.floor(durationMs / 2_000),
  }
}
