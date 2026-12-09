import { effectiveness, TYPES, type TypeName } from './typeChart'

/** A Pokémon to check: a name (for tooltips) and its full types. */
export interface CoverageMon {
  name: string
  /** Empty when unknown: then it counts as neither weak nor resisting. */
  types: string[]
}

/** Against one attacking type: who takes more damage, and who takes less. */
export interface CoverageCell {
  /** 2× or more. */
  weak: string[]
  /** 4×: the worst of `weak` (also listed there). */
  quad: string[]
  /** ½× or ¼×. */
  resist: string[]
  /** 0×. */
  immune: string[]
}

/** Someone is weak to it and nobody resists it (or is immune). */
export const isUncovered = (c: CoverageCell) =>
  c.weak.length > 0 && c.resist.length + c.immune.length === 0

/**
 * Types worth adding to cover these holes (attacking types the group is weak to and doesn't
 * resist): the ones resisting the most of them, less any of them they're weak to themselves.
 * Only types that fill more holes than they open, best first.
 */
export function suggestTypes(holes: TypeName[], limit = 3): TypeName[] {
  return TYPES.map((t) => {
    let score = 0
    for (const attack of holes) {
      const x = effectiveness(attack, [t])
      if (x < 1) score++
      else if (x > 1) score--
    }
    return { t, score }
  })
    .filter((s) => s.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((s) => s.t)
}

/**
 * Attacking types a team should be very wary of: one type threatening several members with
 * nobody to switch in. At least 2 members are weak to it, and the pressure (weak members, a 4×
 * weakness counting double) beats the cover (members resisting it or immune) by 2 or more.
 * The worst `limit`, by that margin, then pressure.
 */
export function stackedWeaknesses(coverage: Record<TypeName, CoverageCell>, limit = 3): TypeName[] {
  const pressure = (c: CoverageCell) => c.weak.length + c.quad.length
  const margin = (c: CoverageCell) => pressure(c) - c.resist.length - c.immune.length
  return TYPES.filter((t) => coverage[t].weak.length >= 2 && margin(coverage[t]) >= 2)
    .sort(
      (a, b) =>
        margin(coverage[b]) - margin(coverage[a]) || pressure(coverage[b]) - pressure(coverage[a]),
    )
    .slice(0, limit)
}

/** Defensive coverage of a group of Pokémon, per attacking type (Gen V chart). */
export function defensiveCoverage(mons: CoverageMon[]): Record<TypeName, CoverageCell> {
  const known = mons.filter((m) => m.types.length)
  return Object.fromEntries(
    TYPES.map((attack) => {
      const cell: CoverageCell = { weak: [], quad: [], resist: [], immune: [] }
      for (const m of known) {
        const x = effectiveness(attack, m.types)
        if (x === 0) cell.immune.push(m.name)
        else if (x < 1) cell.resist.push(m.name)
        else if (x > 1) {
          cell.weak.push(m.name)
          if (x >= 4) cell.quad.push(m.name)
        }
      }
      return [attack, cell]
    }),
  ) as Record<TypeName, CoverageCell>
}
