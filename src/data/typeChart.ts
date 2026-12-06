/** The 17 types of Generation V (Fairy came in Gen VI), in the games' order. */
export const TYPES = [
  'normal',
  'fire',
  'water',
  'electric',
  'grass',
  'ice',
  'fighting',
  'poison',
  'ground',
  'flying',
  'psychic',
  'bug',
  'rock',
  'ghost',
  'dragon',
  'dark',
  'steel',
] as const

export type TypeName = (typeof TYPES)[number]

interface Matchups {
  /** Super effective (2×). */
  strong?: TypeName[]
  /** Not very effective (½×). */
  weak?: TypeName[]
  /** No effect (0×). */
  none?: TypeName[]
}

/** Gen II–V chart, by attacking type (Steel still resists Ghost and Dark). */
const CHART: Record<TypeName, Matchups> = {
  normal: { weak: ['rock', 'steel'], none: ['ghost'] },
  fire: {
    strong: ['grass', 'ice', 'bug', 'steel'],
    weak: ['fire', 'water', 'rock', 'dragon'],
  },
  water: { strong: ['fire', 'ground', 'rock'], weak: ['water', 'grass', 'dragon'] },
  electric: {
    strong: ['water', 'flying'],
    weak: ['electric', 'grass', 'dragon'],
    none: ['ground'],
  },
  grass: {
    strong: ['water', 'ground', 'rock'],
    weak: ['fire', 'grass', 'poison', 'flying', 'bug', 'dragon', 'steel'],
  },
  ice: {
    strong: ['grass', 'ground', 'flying', 'dragon'],
    weak: ['fire', 'water', 'ice', 'steel'],
  },
  fighting: {
    strong: ['normal', 'ice', 'rock', 'dark', 'steel'],
    weak: ['poison', 'flying', 'psychic', 'bug'],
    none: ['ghost'],
  },
  poison: { strong: ['grass'], weak: ['poison', 'ground', 'rock', 'ghost'], none: ['steel'] },
  ground: {
    strong: ['fire', 'electric', 'poison', 'rock', 'steel'],
    weak: ['grass', 'bug'],
    none: ['flying'],
  },
  flying: { strong: ['grass', 'fighting', 'bug'], weak: ['electric', 'rock', 'steel'] },
  psychic: { strong: ['fighting', 'poison'], weak: ['psychic', 'steel'], none: ['dark'] },
  bug: {
    strong: ['grass', 'psychic', 'dark'],
    weak: ['fire', 'fighting', 'poison', 'flying', 'ghost', 'steel'],
  },
  rock: { strong: ['fire', 'ice', 'flying', 'bug'], weak: ['fighting', 'ground', 'steel'] },
  ghost: { strong: ['psychic', 'ghost'], weak: ['dark', 'steel'], none: ['normal'] },
  dragon: { strong: ['dragon'], weak: ['steel'] },
  dark: { strong: ['psychic', 'ghost'], weak: ['fighting', 'dark', 'steel'] },
  steel: { strong: ['ice', 'rock'], weak: ['fire', 'water', 'electric', 'steel'] },
}

const isType = (t: string): t is TypeName => (TYPES as readonly string[]).includes(t)

/** Damage multiplier of an attacking type against a Pokémon's types (0, ¼, ½, 1, 2 or 4). */
export function effectiveness(attack: TypeName, defender: string[]): number {
  const m = CHART[attack]
  let x = 1
  for (const t of defender) {
    if (!isType(t)) continue
    if (m.none?.includes(t)) return 0
    if (m.strong?.includes(t)) x *= 2
    else if (m.weak?.includes(t)) x /= 2
  }
  return x
}

/**
 * A Pokémon's defensive profile as bit masks over `TYPES` (bit i = TYPES[i]): attacking types it
 * resists (½× or less, immunities included) and is weak to (2× or more).
 */
export function defenseMasks(defender: string[]): { resists: number; weak: number } {
  let resists = 0
  let weak = 0
  if (!defender.some(isType)) return { resists, weak } // unknown types: nothing known
  TYPES.forEach((attack, i) => {
    const x = effectiveness(attack, defender)
    if (x <= 0.5) resists |= 1 << i
    else if (x >= 2) weak |= 1 << i
  })
  return { resists, weak }
}

/** The types whose bits are set in a mask. */
export const typesIn = (mask: number): TypeName[] => TYPES.filter((_, i) => mask & (1 << i))

/** How many bits are set. */
export function bitCount(mask: number): number {
  let n = 0
  for (let m = mask; m; m &= m - 1) n++
  return n
}
