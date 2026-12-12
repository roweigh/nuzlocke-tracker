import { formatSlug } from '@/api/pokeapi'
import { STARTER_NAME, STARTER_SLUG } from '@/data/progression/starter'

/** What to call a Pokémon: its nickname, or else its species. */
export const pokemonName = (species: string, nickname?: string) => nickname || formatSlug(species)

/** "Nickname (Species)", or just the species without a nickname. `species` is the display text. */
export const fullName = (species: string, nickname?: string) =>
  nickname ? `${nickname} (${species})` : species

/** A location's display name: `unova-route-4` → "Route 4". */
export const locationName = (slug: string) =>
  slug === STARTER_SLUG ? STARTER_NAME : formatSlug(slug).replace(/^Unova /, '')
