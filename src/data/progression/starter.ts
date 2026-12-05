import type { NamedResource } from '@/api/pokeapi'

/**
 * The starter gets its own encounter row ("Starter"), separate from Aspertia City. PokéAPI lists
 * the starters as gift encounters at Aspertia City, so they're taken out of its suggestions.
 */
export const STARTER_SLUG = 'starter'
export const STARTER_NAME = 'Starter'

/** Where PokéAPI lists the starters (they're excluded from its suggestions). */
export const STARTER_LOCATION_SLUG = 'aspertia-city'

const species = (name: string, id: number): NamedResource => ({
  name,
  url: `https://pokeapi.co/api/v2/pokemon/${id}/`,
})

/** Black 2 / White 2 starters, offered by Bianca in Aspertia City. */
export const B2W2_STARTERS: NamedResource[] = [
  species('snivy', 495),
  species('tepig', 498),
  species('oshawott', 501),
]
