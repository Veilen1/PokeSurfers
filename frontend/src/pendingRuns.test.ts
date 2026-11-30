import { describe, expect, it } from 'vitest'
import type { SubmitRunRequest } from '@trailkin/shared'
import { queuePendingRun, readPendingRuns, writePendingRuns, type PendingStorage } from './pendingRuns'

function memoryStorage(): PendingStorage & { values: Map<string, string> } {
  const values = new Map<string, string>()
  return {
    values,
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => { values.set(key, value) },
  }
}

const run: SubmitRunRequest = {
  score: 4_000_000,
  durationMs: 600_000,
  collectedCoins: 200,
  creatureId: 'bulbasaur',
}

describe('pending run queue', () => {
  it('keeps runs per profile and replays them in order', () => {
    const storage = memoryStorage()
    queuePendingRun('account-a', run, storage)
    queuePendingRun('account-a', { ...run, score: 1_500_000 }, storage)
    queuePendingRun('account-b', { ...run, score: 900_000 }, storage)

    expect(readPendingRuns('account-a', storage).map((item) => item.score)).toEqual([4_000_000, 1_500_000])
    expect(readPendingRuns('account-b', storage).map((item) => item.score)).toEqual([900_000])
  })

  it('survives malformed storage and caps the queue', () => {
    const storage = memoryStorage()
    storage.setItem('pokesurfers.pending-runs.v1.broken', '{not json')
    expect(readPendingRuns('broken', storage)).toEqual([])

    for (let index = 0; index < 25; index += 1) {
      queuePendingRun('many', { ...run, score: index }, storage)
    }
    const queued = readPendingRuns('many', storage)
    expect(queued).toHaveLength(20)
    expect(queued[0].score).toBe(5)
    expect(queued[19].score).toBe(24)
  })

  it('drops malformed entries and can clear the queue', () => {
    const storage = memoryStorage()
    storage.setItem('pokesurfers.pending-runs.v1.account', JSON.stringify([
      run,
      { ...run, score: 'nope' },
      null,
    ]))
    expect(readPendingRuns('account', storage)).toEqual([run])
    writePendingRuns('account', [], storage)
    expect(readPendingRuns('account', storage)).toEqual([])
  })
})
