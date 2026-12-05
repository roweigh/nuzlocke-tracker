import type { Encounter } from '@/stores/encounters'

export interface Candidate {
  slug: string
  encounter: Encounter
}

export interface SuggestedTeam {
  /** The pairs' location slugs, strongest first. */
  slugs: string[]
  /** Sum of every active player's Pokémon level in the team (missing levels count as 0). */
  totalLevel: number
  /** How many of its pairs are already in the party. */
  kept: number
}

export interface TeamSuggestions {
  /** Pairs per team (6, or fewer when 6 can't satisfy the clause). 0 = no candidates. */
  size: number
  /** How many valid teams of that size exist (up to `maxCount`). */
  count: number
  /** True when counting stopped at `maxCount`. */
  capped: boolean
  /** The best teams by total level, best first. */
  teams: SuggestedTeam[]
}

interface Options {
  /** Players whose Pokémon count (both in a soul link, just player 1 otherwise). */
  players: (0 | 1)[]
  /** Party size. */
  partySize?: number
  /** How many top teams to return. */
  limit?: number
  /** Stop counting after this many valid teams (keeps huge boxes from freezing the page). */
  maxCount?: number
  /**
   * 'level': highest total level first. 'closest': keeps the most current party members first
   * (fewest swaps), then level; with an empty party that's the same as 'level'.
   */
  rank?: 'level' | 'closest'
  /** The current party's slugs (for 'closest'). */
  party?: string[]
}

interface Prepared {
  slug: string
  /** Primary types of the pair's active Pokémon (unknown types are left out: never clash). */
  types: string[]
  level: number
  /** Already in the party. */
  inParty: boolean
}

/**
 * Valid party compositions under the dupe primary-type clause: no primary type repeats among all
 * active players' Pokémon in the party. Combinations, not permutations. Uses the largest team size
 * that has any valid team, ranked by total level or by closeness to the current party.
 */
export function suggestTeams(candidates: Candidate[], options: Options): TeamSuggestions {
  const {
    players,
    partySize = 6,
    limit = 10,
    maxCount = 200_000,
    rank = 'level',
    party = [],
  } = options
  const inParty = new Set(party)

  // Only complete, caught pairs; a pair that clashes with itself can never be in the party.
  const pool: Prepared[] = []
  for (const { slug, encounter } of candidates) {
    if (encounter.status !== 'caught') continue
    const mons = players.map((i) => encounter.players[i])
    if (mons.some((p) => !p)) continue
    const types = mons.map((p) => p!.primaryType).filter((t): t is string => !!t)
    if (new Set(types).size !== types.length) continue
    const level = mons.reduce((sum, p) => sum + (p!.level ?? 0), 0)
    pool.push({ slug, types, level, inParty: inParty.has(slug) })
  }
  // Best candidates first, so the best teams turn up early even if counting is capped: party
  // members first when ranking by closeness, then strongest (ties: slug order, for stability).
  pool.sort(
    (a, b) =>
      (rank === 'closest' ? Number(b.inParty) - Number(a.inParty) : 0) ||
      b.level - a.level ||
      a.slug.localeCompare(b.slug),
  )

  /** True if team `a` ranks above team `b`. */
  const better = (a: SuggestedTeam, b: SuggestedTeam) =>
    rank === 'closest' && a.kept !== b.kept ? a.kept > b.kept : a.totalLevel > b.totalLevel

  for (let size = Math.min(partySize, pool.length); size > 0; size--) {
    const result = search(pool, size, limit, maxCount, better)
    if (result.count > 0) return { size, ...result }
  }
  return { size: 0, count: 0, capped: false, teams: [] }
}

function search(
  pool: Prepared[],
  size: number,
  limit: number,
  maxCount: number,
  better: (a: SuggestedTeam, b: SuggestedTeam) => boolean,
) {
  let count = 0
  let capped = false
  const top: SuggestedTeam[] = []
  const used = new Set<string>()
  const chosen: Prepared[] = []

  const record = () => {
    count++
    const team: SuggestedTeam = {
      slugs: chosen.map((c) => c.slug),
      totalLevel: chosen.reduce((sum, c) => sum + c.level, 0),
      kept: chosen.filter((c) => c.inParty).length,
    }
    // Keep the best `limit` teams (ties keep discovery order).
    const at = top.findIndex((t) => better(team, t))
    if (at >= 0) top.splice(at, 0, team)
    else top.push(team)
    if (top.length > limit) top.pop()
  }

  const walk = (start: number) => {
    if (capped) return
    if (chosen.length === size) {
      record()
      if (count >= maxCount) capped = true
      return
    }
    // Not enough candidates left to fill the team.
    for (let i = start; i <= pool.length - (size - chosen.length); i++) {
      const c = pool[i]!
      if (c.types.some((t) => used.has(t))) continue
      c.types.forEach((t) => used.add(t))
      chosen.push(c)
      walk(i + 1)
      chosen.pop()
      c.types.forEach((t) => used.delete(t))
      if (capped) return
    }
  }

  walk(0)
  return { count, capped, teams: top }
}
