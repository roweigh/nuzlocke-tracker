import { describe, expect, it } from 'vitest'
import { suggestTeams } from '../teamSuggestions'
import type { Encounter, PairMember } from '@/stores/encounters'

/** A caught pair: [type, level] for each player (level optional). */
const pair = (
  slug: string,
  a: [string, number?],
  b: [string, number?] | null = null,
  status: Encounter['status'] = 'caught',
): PairMember => ({
  slug,
  encounter: {
    status,
    players: [
      { species: slug, speciesId: 1, primaryType: a[0], level: a[1] },
      b ? { species: `${slug}-2`, speciesId: 2, primaryType: b[0], level: b[1] } : null,
    ],
  },
})

const SOLO = { players: [0] as (0 | 1)[] }
const LINK = { players: [0, 1] as (0 | 1)[] }

/** Every primary type in a team (all active players). */
const typesOf = (slugs: string[], pool: PairMember[], players: (0 | 1)[]) =>
  slugs.flatMap((s) =>
    players.map((i) => pool.find((c) => c.slug === s)!.encounter.players[i]!.primaryType),
  )

describe('suggestTeams', () => {
  it('has nothing to suggest without caught pairs', () => {
    expect(suggestTeams([pair('a', ['fire'], null, 'fainted')], SOLO)).toEqual({
      size: 0,
      count: 0,
      capped: false,
      teams: [],
    })
  })

  it('counts combinations, not permutations', () => {
    // 4 distinct types, teams of 2 → C(4,2) = 6.
    const pool = ['fire', 'water', 'grass', 'bug'].map((t) => pair(t, [t]))
    const result = suggestTeams(pool, { ...SOLO, partySize: 2 })

    expect(result.size).toBe(2)
    expect(result.count).toBe(6)
    const keys = result.teams.map((t) => [...t.slugs].sort().join('+'))
    expect(new Set(keys).size).toBe(keys.length)
  })

  it('never repeats a primary type, across both soul-link sides', () => {
    const pool = [
      pair('a', ['fire', 10], ['water', 10]),
      pair('b', ['water', 20], ['grass', 20]), // clashes with a (water)
      pair('c', ['bug', 5], ['rock', 5]),
      pair('d', ['ice', 7], ['fire', 7]), // clashes with a (fire)
    ]
    const result = suggestTeams(pool, LINK)

    // b + c + d covers water, grass, bug, rock, ice, fire: the only valid 3-pair team
    // (any team with a repeats water or fire).
    expect(result.size).toBe(3)
    expect(result.count).toBe(1)
    expect(result.teams[0]!.slugs.sort()).toEqual(['b', 'c', 'd'])
    for (const team of result.teams) {
      const types = typesOf(team.slugs, pool, [0, 1])
      expect(new Set(types).size).toBe(types.length)
    }
  })

  it('drops a pair whose own Pokémon share a type', () => {
    const pool = [pair('same', ['fire'], ['fire']), pair('ok', ['water'], ['grass'])]
    const result = suggestTeams(pool, LINK)
    expect(result.size).toBe(1)
    expect(result.teams.map((t) => t.slugs)).toEqual([['ok']])
  })

  it('uses the largest size that has a valid team', () => {
    // Three water types: at most one of them, so the best is 3 (water + fire + grass).
    const pool = [
      pair('w1', ['water']),
      pair('w2', ['water']),
      pair('w3', ['water']),
      pair('f', ['fire']),
      pair('g', ['grass']),
    ]
    const result = suggestTeams(pool, SOLO)
    expect(result.size).toBe(3)
    expect(result.count).toBe(3) // one per water Pokémon
  })

  it('ranks by total level and respects the limit', () => {
    const pool = [
      pair('weak', ['fire', 5]),
      pair('strong', ['fire', 50]),
      pair('mid', ['fire', 20]),
      pair('w', ['water', 10]),
    ]
    const result = suggestTeams(pool, { ...SOLO, limit: 2 })

    expect(result.size).toBe(2)
    expect(result.count).toBe(3)
    expect(result.teams).toEqual([
      { slugs: ['strong', 'w'], totalLevel: 60, kept: 0 },
      { slugs: ['mid', 'w'], totalLevel: 30, kept: 0 },
    ])
  })

  describe('closest to party', () => {
    const pool = [
      pair('weak', ['fire', 5]),
      pair('strong', ['fire', 50]),
      pair('w', ['water', 10]),
      pair('g', ['grass', 30]),
    ]

    it('ranks teams keeping more party members first, then by level', () => {
      // Party: weak + w. Valid 3-teams: {weak|strong} + w + g.
      const result = suggestTeams(pool, { ...SOLO, rank: 'closest', party: ['weak', 'w'] })

      expect(result.size).toBe(3)
      expect(result.teams.map((t) => [t.slugs.sort(), t.kept, t.totalLevel])).toEqual([
        [['g', 'w', 'weak'], 2, 45], // keeps both, despite the lower level
        [['g', 'strong', 'w'], 1, 90],
      ])
    })

    it('is the same as level ranking with an empty party', () => {
      const byLevel = suggestTeams(pool, SOLO).teams.map((t) => t.slugs.sort())
      const closest = suggestTeams(pool, { ...SOLO, rank: 'closest', party: [] }).teams.map((t) =>
        t.slugs.sort(),
      )
      expect(closest).toEqual(byLevel)
    })
  })

  describe('defensive coverage', () => {
    /** A solo candidate whose Pokémon has these full types (looked up by species id). */
    const FULL: Record<number, string[]> = {}
    let nextId = 100
    const mon = (slug: string, types: string[], level = 10): PairMember => {
      const id = nextId++
      FULL[id] = types
      return {
        slug,
        encounter: {
          status: 'caught',
          players: [{ species: slug, speciesId: id, primaryType: types[0], level }, null],
        },
      }
    }
    const typesOf = (id: number) => FULL[id]
    const COVER = { ...SOLO, rank: 'coverage' as const, typesOf, partySize: 2 }

    it('ranks teams resisting more attacking types first, whatever their level', () => {
      const pool = [
        mon('steel', ['steel', 'flying'], 5), // resists lots (immune to Poison and Ground)
        mon('normal', ['normal'], 90), // resists nothing (immune to Ghost only)
        mon('water', ['water'], 10),
      ]
      const result = suggestTeams(pool, COVER)

      expect(result.teams.map((t) => [...t.slugs].sort().join('+'))).toEqual([
        'steel+water',
        'normal+steel',
        'normal+water',
      ])
      const [best, , worst] = result.teams
      expect(best!.coverage!.resisted[0]).toBeGreaterThan(worst!.coverage!.resisted[0]!)
    })

    it('orders by most resisted, then fewest uncovered weaknesses', () => {
      const pool = ['grass', 'fire', 'ground', 'water', 'electric', 'bug', 'rock'].map((t) =>
        mon(t, [t]),
      )
      const teams = suggestTeams(pool, { ...COVER, partySize: 3, limit: 50 }).teams
      const score = (t: (typeof teams)[number]) => ({
        resisted: t.coverage!.resisted[0]!,
        uncovered: t.coverage!.uncovered[0]!.length,
      })
      for (let k = 1; k < teams.length; k++) {
        const [a, b] = [score(teams[k - 1]!), score(teams[k]!)]
        expect(a.resisted).toBeGreaterThanOrEqual(b.resisted)
        expect(a.resisted > b.resisted || a.uncovered <= b.uncovered).toBe(true)
      }
      // Fire + Grass: Flying and Poison hit Grass, and nothing on the team resists them.
      const fg = suggestTeams([pool[0]!, pool[1]!], COVER).teams[0]!
      expect(fg.coverage!.uncovered[0]).toEqual(expect.arrayContaining(['flying', 'poison']))
    })

    it("scores each soul-link player's side and adds them up", () => {
      const pair2 = (slug: string, a: string[], b: string[]): PairMember => {
        const [x, y] = [nextId++, nextId++]
        FULL[x] = a
        FULL[y] = b
        return {
          slug,
          encounter: {
            status: 'caught',
            players: [
              { species: slug, speciesId: x, primaryType: a[0] },
              { species: `${slug}-2`, speciesId: y, primaryType: b[0] },
            ],
          },
        }
      }
      const result = suggestTeams([pair2('p', ['steel'], ['water'])], {
        ...LINK,
        rank: 'coverage',
        typesOf,
      })
      expect(result.teams[0]!.coverage!.resisted).toEqual([12, 4]) // Steel 11 + Poison immunity
    })

    it('counts Pokémon with unknown types as resisting nothing', () => {
      const result = suggestTeams([pair('mystery', ['water'])], {
        ...SOLO,
        rank: 'coverage',
        typesOf: () => undefined,
      })
      expect(result.teams[0]!.coverage).toEqual({ resisted: [0], uncovered: [[]] })
    })
  })

  it('only checks player 1 in a solo run', () => {
    // Player 2 sides would clash, but they don't count when solo.
    const pool = [pair('a', ['fire'], ['water']), pair('b', ['grass'], ['water'])]
    expect(suggestTeams(pool, SOLO).size).toBe(2)
    expect(suggestTeams(pool, LINK).size).toBe(1)
  })

  it('stops counting at maxCount', () => {
    const pool = ['fire', 'water', 'grass', 'bug', 'rock'].map((t) => pair(t, [t]))
    const result = suggestTeams(pool, { ...SOLO, partySize: 2, maxCount: 3 })
    expect(result.count).toBe(3)
    expect(result.capped).toBe(true)
  })
})
