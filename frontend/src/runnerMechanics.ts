export type RunnerAction = 'run' | 'jump' | 'slide'

export const PLAYER_Z = 2.3
export const PLAYER_HEIGHT = 2.4
export const PLATFORM_HEIGHT = 1.25
export const SLIDE_DURATION_SECONDS = 0.62
export const GRAVITY = 34
export const JUMP_VELOCITY = 14.8
export const FAST_FALL_VELOCITY = 22
export const SPEED_START = 11
export const SPEED_PER_METER = 0.018
/** The early curve tops out at 30 m/s around 1,056 m. */
export const EARLY_SPEED_CAP = 30
/** From here the late logarithmic ramp begins. */
export const LATE_SPEED_START_DISTANCE = 2_000
/** Every doubling of the late distance adds this many m/s. */
export const LATE_SPEED_LOG_SCALE = 6
export const LATE_SPEED_LOG_DISTANCE = 1_000
/** Master Ball hoverboard lifetime. */
export const HOVERBOARD_DURATION_SECONDS = 30
export const MAX_MULTIPLIER = 10
export const METERS_PER_MULTIPLIER = 200
export const POINTS_PER_METER = 8
export const MOUNT_TOLERANCE = 0.55
/** Just high enough that a ground jump cannot mount it, but a jump from the low platform can. */
export const TALL_PLATFORM_HEIGHT = 3.9
/** Feet height that clears a vine arch when jumping from a platform or a boost. */
export const BRANCH_CLEAR_HEIGHT = TALL_PLATFORM_HEIGHT - MOUNT_TOLERANCE
/** Longest physics step; larger frames are split so jump height stays stable. */
const MAX_PHYSICS_STEP = 1 / 60

export interface PlayerState {
  lane: number
  /** Height of the runner's feet above the track. */
  y: number
  velocityY: number
  slideRemaining: number
  grounded: boolean
}

export interface PlatformLike {
  lane: number
  z: number
  length: number
  height: number
}

export interface StepResult {
  /** The runner ran into the side of a platform and could not climb it. */
  wallHit: boolean
  landed: boolean
}

export function createPlayerState(lane = 1): PlayerState {
  return { lane, y: 0, velocityY: 0, slideRemaining: 0, grounded: true }
}

/** Highest platform top underneath the runner, or 0 for the track. */
export function platformTopAt(platforms: readonly PlatformLike[], lane: number, z: number): number {
  let top = 0
  for (const platform of platforms) {
    if (platform.lane !== lane) continue
    if (z < platform.z - platform.length / 2 || z > platform.z + platform.length / 2) continue
    if (platform.height > top) top = platform.height
  }
  return top
}

export function jump(state: PlayerState, boost = 1): boolean {
  if (!state.grounded) return false
  state.velocityY = JUMP_VELOCITY * boost
  state.grounded = false
  state.slideRemaining = 0
  return true
}

/** Slides on the ground, or drops fast when already in the air. */
export function slide(state: PlayerState): boolean {
  if (!state.grounded) {
    state.velocityY = Math.min(state.velocityY, -FAST_FALL_VELOCITY)
    return false
  }
  state.slideRemaining = SLIDE_DURATION_SECONDS
  return true
}

export function stepPlayer(state: PlayerState, delta: number, platforms: readonly PlatformLike[]): StepResult {
  state.slideRemaining = Math.max(0, state.slideRemaining - delta)
  const support = platformTopAt(platforms, state.lane, PLAYER_Z)
  const gap = support - state.y

  // Ledge grab: if the runner is within reach of a roof (jumping from the
  // ground or from another platform), pull them onto it instead of dropping.
  if (gap > 0 && gap <= MOUNT_TOLERANCE + 1e-6) {
    state.y = support
    state.velocityY = 0
    state.grounded = true
    return { wallHit: false, landed: true }
  }

  if (state.grounded && gap > 0.45) {
    return { wallHit: true, landed: false }
  }

  if (!state.grounded || state.y > support + 0.001) {
    // Remember the height before gravity so a runner can only land on a roof
    // by falling onto it from above. Without this a mid-air lane change could
    // pop the runner onto the side of a tall platform from below.
    const previousY = state.y
    state.velocityY -= GRAVITY * delta
    state.y += state.velocityY * delta
    if (previousY >= support - 0.001) {
      if (state.y <= support) {
        const landed = !state.grounded && state.velocityY < 0
        state.y = support
        state.velocityY = 0
        state.grounded = true
        return { wallHit: false, landed }
      }
    } else if (support > 0) {
      // The runner is inside the solid side of a platform, not above it.
      return { wallHit: true, landed: false }
    }
    state.grounded = false
    return { wallHit: false, landed: false }
  }

  state.y = support
  state.velocityY = 0
  state.grounded = true
  return { wallHit: false, landed: false }
}

/** Advances the runner in fixed substeps so slow frames do not raise the jump
 * apex: semi-implicit Euler overshoots badly with a single large delta. */
export function stepPlayerFrame(
  state: PlayerState,
  delta: number,
  platforms: readonly PlatformLike[],
): StepResult {
  const steps = Math.max(1, Math.ceil(delta / MAX_PHYSICS_STEP))
  const stepDelta = delta / steps
  let wallHit = false
  let landed = false
  for (let step = 0; step < steps; step += 1) {
    const result = stepPlayer(state, stepDelta, platforms)
    wallHit = wallHit || result.wallHit
    landed = landed || result.landed
    if (result.wallHit) break
  }
  return { wallHit, landed }
}

/** A lane change is blocked when the destination lane has a solid platform
 * whose roof is too high to mount; otherwise the runner would clip into its
 * side and stop against a wall that is already behind the camera. */
export function laneChangeBlocked(
  state: PlayerState,
  platforms: readonly PlatformLike[],
  targetLane: number,
): boolean {
  const support = platformTopAt(platforms, targetLane, PLAYER_Z)
  return support > state.y + MOUNT_TOLERANCE + 1e-6
}

/** Logs are low enough to clear with a jump. */
export function clearsBarrier(state: PlayerState): boolean {
  return state.y >= 0.95
}

/** Vines and arches can be slid under, or jumped over from a platform/boost. */
export function passesBranch(state: PlayerState): boolean {
  return state.slideRemaining > 0 || state.y >= BRANCH_CLEAR_HEIGHT
}

/** Coins sit a little above the surface the runner is on. */
export function coinInReach(state: PlayerState, coinY: number): boolean {
  return Math.abs(state.y + 1 - coinY) <= 1.1
}

export function speedAt(distance: number): number {
  if (distance <= LATE_SPEED_START_DISTANCE) {
    return Math.min(SPEED_START + distance * SPEED_PER_METER, EARLY_SPEED_CAP)
  }
  // Logarithmic growth never stops, but each extra m/s costs more distance.
  return EARLY_SPEED_CAP + LATE_SPEED_LOG_SCALE * Math.log2(
    1 + (distance - LATE_SPEED_START_DISTANCE) / LATE_SPEED_LOG_DISTANCE,
  )
}

/** Subway-style score multiplier: it climbs every few hundred metres. */
export function multiplierAt(distance: number): number {
  return Math.min(1 + Math.floor(distance / METERS_PER_MULTIPLIER), MAX_MULTIPLIER)
}
