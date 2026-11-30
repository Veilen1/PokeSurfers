import type { SubmitRunRequest } from '@trailkin/shared'

const KEY_PREFIX = 'pokesurfers.pending-runs.v1.'
const MAX_PENDING_RUNS = 20

export type PendingStorage = Pick<Storage, 'getItem' | 'setItem'>

function storageKey(profileId: string): string {
  return `${KEY_PREFIX}${profileId}`
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isPendingRun(value: unknown): value is SubmitRunRequest {
  if (!isRecord(value)) return false
  return Number.isSafeInteger(value.score)
    && Number.isSafeInteger(value.durationMs)
    && Number.isSafeInteger(value.collectedCoins)
    && typeof value.creatureId === 'string'
    && value.creatureId.length > 0
}

export function readPendingRuns(
  profileId: string,
  storage: PendingStorage = window.localStorage,
): SubmitRunRequest[] {
  try {
    const raw = storage.getItem(storageKey(profileId))
    if (!raw) return []
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed.filter(isPendingRun).slice(0, MAX_PENDING_RUNS)
  } catch {
    return []
  }
}

export function writePendingRuns(
  profileId: string,
  runs: SubmitRunRequest[],
  storage: PendingStorage = window.localStorage,
): void {
  try {
    storage.setItem(storageKey(profileId), JSON.stringify(runs.slice(-MAX_PENDING_RUNS)))
  } catch {
    // Private browsing can reject storage; the caller still sees the notice.
  }
}

export function queuePendingRun(
  profileId: string,
  run: SubmitRunRequest,
  storage: PendingStorage = window.localStorage,
): void {
  writePendingRuns(profileId, [...readPendingRuns(profileId, storage), run], storage)
}
