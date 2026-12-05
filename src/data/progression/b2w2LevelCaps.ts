/**
 * Pokémon Black 2 / White 2 level caps: each Gym Leader, Elite Four member and the Champion, with
 * their team on Normal mode (first battle). The cap is their highest-level Pokémon's level.
 *
 * PokéAPI has no trainer data, so the teams (species + level) live here; each member's sprite and
 * types are looked up from PokéAPI by `speciesId`.
 *
 * Source: PokémonDB, https://pokemondb.net/black-white-2/gymleaders-elitefour
 * Trainer sprites: Pokémon Showdown (PokéAPI has none), https://play.pokemonshowdown.com/sprites/trainers/
 * — B2W2 versions where Showdown has them (Cheren, Elesa, Iris), Black/White otherwise.
 *
 * `after` is the story-order location slug (see ./b2w2.ts) the milestone is shown after. Cities
 * without wild encounters (Nimbasa, Mistralton, Opelucid) aren't rows, so those gyms sit after the
 * last location you visit before reaching them. Edit freely.
 */
export interface TeamMember {
  /** PokéAPI species slug. */
  species: string
  /** National dex id. */
  speciesId: number
  level: number
}

export interface LevelCap {
  id: string
  /** e.g. "Gym 1", "Elite Four", "Champion". */
  label: string
  name: string
  /** Where they're fought, e.g. "Virbank City Gym". */
  place: string
  /** Pokémon Showdown trainer sprite filename (without `.png`). */
  trainerSprite: string
  /** The gym's / member's type specialty, e.g. `poison`. */
  specialty: string
  /** Story location slug this milestone follows. */
  after: string
  /** Their team, in battle order. */
  team: TeamMember[]
  /** The level cap: their highest-level Pokémon's level (derived from `team`). */
  level: number
}

/** URL of a Pokémon Showdown trainer sprite. */
export function trainerSpriteUrl(file: string): string {
  return `https://play.pokemonshowdown.com/sprites/trainers/${file}.png`
}

const mon = (species: string, speciesId: number, level: number): TeamMember => ({
  species,
  speciesId,
  level,
})

/** Builds a cap, deriving its level from the team so the two can't disagree. */
const cap = (c: Omit<LevelCap, 'level'>): LevelCap => ({
  ...c,
  level: Math.max(...c.team.map((m) => m.level)),
})

export const B2W2_LEVEL_CAPS: LevelCap[] = [
  cap({
    id: 'cheren',
    label: 'Gym 1',
    name: 'Cheren',
    place: 'Aspertia City Gym',
    trainerSprite: 'cheren-gen5bw2',
    specialty: 'normal',
    after: 'aspertia-city',
    team: [mon('patrat', 504, 11), mon('lillipup', 506, 13)],
  }),
  cap({
    id: 'roxie',
    label: 'Gym 2',
    name: 'Roxie',
    place: 'Virbank City Gym',
    trainerSprite: 'roxie',
    specialty: 'poison',
    after: 'virbank-complex',
    team: [mon('koffing', 109, 16), mon('whirlipede', 544, 18)],
  }),
  cap({
    id: 'burgh',
    label: 'Gym 3',
    name: 'Burgh',
    place: 'Castelia City Gym',
    trainerSprite: 'burgh',
    specialty: 'bug',
    after: 'castelia-sewers',
    team: [mon('swadloon', 541, 22), mon('dwebble', 557, 22), mon('leavanny', 542, 24)],
  }),
  cap({
    id: 'elesa',
    label: 'Gym 4',
    name: 'Elesa',
    place: 'Nimbasa City Gym',
    trainerSprite: 'elesa-gen5bw2',
    specialty: 'electric',
    after: 'lostlorn-forest',
    team: [mon('emolga', 587, 28), mon('flaaffy', 180, 28), mon('zebstrika', 523, 30)],
  }),
  cap({
    id: 'clay',
    label: 'Gym 5',
    name: 'Clay',
    place: 'Driftveil City Gym',
    trainerSprite: 'clay',
    specialty: 'ground',
    after: 'driftveil-city',
    team: [mon('krokorok', 552, 31), mon('sandslash', 28, 31), mon('excadrill', 530, 33)],
  }),
  cap({
    id: 'skyla',
    label: 'Gym 6',
    name: 'Skyla',
    place: 'Mistralton City Gym',
    trainerSprite: 'skyla',
    specialty: 'flying',
    after: 'chargestone-cave',
    team: [mon('swoobat', 528, 37), mon('skarmory', 227, 37), mon('swanna', 581, 39)],
  }),
  cap({
    id: 'drayden',
    label: 'Gym 7',
    name: 'Drayden',
    place: 'Opelucid City Gym',
    trainerSprite: 'drayden',
    specialty: 'dragon',
    after: 'unova-route-11',
    team: [mon('druddigon', 621, 46), mon('flygon', 330, 46), mon('haxorus', 612, 48)],
  }),
  cap({
    id: 'marlon',
    label: 'Gym 8',
    name: 'Marlon',
    place: 'Humilau City Gym',
    trainerSprite: 'marlon',
    specialty: 'water',
    after: 'humilau-city',
    team: [mon('carracosta', 565, 49), mon('wailord', 321, 49), mon('jellicent', 593, 51)],
  }),
  cap({
    id: 'shauntal',
    label: 'Elite Four',
    name: 'Shauntal',
    place: 'Pokémon League · Elite Four',
    trainerSprite: 'shauntal',
    specialty: 'ghost',
    after: 'unova-victory-road-2',
    team: [
      mon('cofagrigus', 563, 56),
      mon('drifblim', 426, 56),
      mon('golurk', 623, 56),
      mon('chandelure', 609, 58),
    ],
  }),
  cap({
    id: 'grimsley',
    label: 'Elite Four',
    name: 'Grimsley',
    place: 'Pokémon League · Elite Four',
    trainerSprite: 'grimsley',
    specialty: 'dark',
    after: 'unova-victory-road-2',
    team: [
      mon('liepard', 510, 56),
      mon('scrafty', 560, 56),
      mon('krookodile', 553, 56),
      mon('bisharp', 625, 58),
    ],
  }),
  cap({
    id: 'caitlin',
    label: 'Elite Four',
    name: 'Caitlin',
    place: 'Pokémon League · Elite Four',
    trainerSprite: 'caitlin',
    specialty: 'psychic',
    after: 'unova-victory-road-2',
    team: [
      mon('musharna', 518, 56),
      mon('sigilyph', 561, 56),
      mon('reuniclus', 579, 56),
      mon('gothitelle', 576, 58),
    ],
  }),
  cap({
    id: 'marshal',
    label: 'Elite Four',
    name: 'Marshal',
    place: 'Pokémon League · Elite Four',
    trainerSprite: 'marshal',
    specialty: 'fighting',
    after: 'unova-victory-road-2',
    team: [
      mon('throh', 538, 56),
      mon('sawk', 539, 56),
      mon('mienshao', 620, 56),
      mon('conkeldurr', 534, 58),
    ],
  }),
  cap({
    id: 'iris',
    label: 'Champion',
    name: 'Iris',
    place: 'Pokémon League · Champion',
    trainerSprite: 'iris-gen5bw2',
    specialty: 'dragon',
    after: 'unova-victory-road-2',
    team: [
      mon('hydreigon', 635, 57),
      mon('druddigon', 621, 57),
      mon('aggron', 306, 57),
      mon('archeops', 567, 57),
      mon('lapras', 131, 57),
      mon('haxorus', 612, 59),
    ],
  }),
]
