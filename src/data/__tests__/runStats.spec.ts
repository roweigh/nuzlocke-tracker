import { describe, expect, it } from 'vitest'
import { runStats } from '../runStats'
import type { Encounter } from '@/stores/encounters'

const e = (status: Encounter['status'], faintedBy?: Encounter['faintedBy']): Encounter => ({
  status,
  players: [{ species: 'patrat', speciesId: 504 }, null],
  ...(faintedBy !== undefined ? { faintedBy } : {}),
})

describe('runStats', () => {
  it('is all zeros for no encounters', () => {
    expect(runStats([])).toEqual({
      total: 0,
      alive: 0,
      dead: 0,
      missed: 0,
      blunders: { p1: 0, p2: 0, shared: 0 },
      aliveOfCaught: null,
    })
  })

  it('counts encounters by status, blunders by culprit, and % alive of caught', () => {
    const stats = runStats([
      e('caught'),
      e('caught'),
      e('caught'),
      e('fainted', 0),
      e('fainted', 1),
      e('fainted', 'shared'),
      e('fainted'), // dead, culprit unknown (e.g. single-player)
      e('missed'),
    ])

    expect(stats).toMatchObject({ total: 8, alive: 3, dead: 4, missed: 1 })
    expect(stats.blunders).toEqual({ p1: 1, p2: 1, shared: 1 })
    expect(stats.aliveOfCaught).toBe(3 / 7)
  })

  it('ignores missed encounters for % alive of caught', () => {
    expect(runStats([e('missed'), e('missed')]).aliveOfCaught).toBeNull()
    expect(runStats([e('caught'), e('missed')]).aliveOfCaught).toBe(1)
  })
})
