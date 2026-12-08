import type { Encounter } from '@/stores/encounters'

export interface RunStats {
  /** Every logged encounter. */
  total: number
  /** Caught (in the party or box). */
  alive: number
  /** Fainted. */
  dead: number
  missed: number
  /** Soul link: whose Pokémon actually fainted (from "Who fainted?"). */
  blunders: { p1: number; p2: number; shared: number }
}

/** Counts for the run stats dialog. */
export function runStats(encounters: Encounter[]): RunStats {
  const count = (pred: (e: Encounter) => boolean) => encounters.filter(pred).length
  const alive = count((e) => e.status === 'caught')
  const dead = count((e) => e.status === 'fainted')
  const missed = count((e) => e.status === 'missed')
  const deadBy = (who: Encounter['faintedBy']) =>
    count((e) => e.status === 'fainted' && e.faintedBy === who)
  return {
    total: encounters.length,
    alive,
    dead,
    missed,
    blunders: { p1: deadBy(0), p2: deadBy(1), shared: deadBy('shared') },
  }
}
