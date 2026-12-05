export const BASE_URL = 'https://pokeapi.co/api/v2'

export interface NamedResource {
  name: string
  url: string
}

export interface PagedResponse<T> {
  count: number
  next: string | null
  previous: string | null
  results: T[]
}

export interface Name {
  name: string
  language: NamedResource
}

export interface Region {
  id: number
  name: string
  names: Name[]
  locations: NamedResource[]
  main_generation: NamedResource
  pokedexes: NamedResource[]
  version_groups: NamedResource[]
}

export interface Location {
  id: number
  name: string
  areas: NamedResource[]
}

export interface LocationArea {
  pokemon_encounters: {
    pokemon: NamedResource
    version_details: { version: NamedResource }[]
  }[]
}

async function getJsonUrl<T>(url: string): Promise<T> {
  const res = await fetch(url)
  if (!res.ok) {
    throw new Error(`PokéAPI request failed: ${res.status} ${res.statusText}`)
  }
  return res.json() as Promise<T>
}

function getJson<T>(path: string): Promise<T> {
  return getJsonUrl<T>(`${BASE_URL}${path}`)
}

export function getRegion(id: number): Promise<Region> {
  return getJson<Region>(`/region/${id}`)
}

const locationSpeciesCache = new Map<string, Promise<NamedResource[]>>()

/**
 * Pokémon that can be encountered at a location in any of the given game versions
 * (e.g. `['black-2', 'white-2']`), across all of the location's areas. De-duplicated, sorted by id.
 * Cached in memory per location for the session; a failed request is not cached.
 */
export function getLocationSpecies(
  slug: string,
  versions: readonly string[],
): Promise<NamedResource[]> {
  const key = `${slug}|${versions.join(',')}`
  let cached = locationSpeciesCache.get(key)
  if (!cached) {
    cached = fetchLocationSpecies(slug, versions).catch((e: unknown) => {
      locationSpeciesCache.delete(key) // allow a retry after a failure
      throw e
    })
    locationSpeciesCache.set(key, cached)
  }
  return cached
}

async function fetchLocationSpecies(
  slug: string,
  versions: readonly string[],
): Promise<NamedResource[]> {
  const location = await getJson<Location>(`/location/${slug}`)
  const areas = await Promise.all(location.areas.map((a) => getJsonUrl<LocationArea>(a.url)))

  const byName = new Map<string, NamedResource>()
  for (const area of areas) {
    for (const enc of area.pokemon_encounters) {
      if (enc.version_details.some((v) => versions.includes(v.version.name))) {
        byName.set(enc.pokemon.name, enc.pokemon)
      }
    }
  }
  return [...byName.values()].sort((a, b) => idFromUrl(a.url) - idFromUrl(b.url))
}

let speciesCache: Promise<NamedResource[]> | null = null

/** All species up to `maxId` (649 = end of Gen V, the B2W2 National Dex). Fetched once per session. */
export function listSpecies(maxId = 649): Promise<NamedResource[]> {
  speciesCache ??= getJson<PagedResponse<NamedResource>>('/pokemon-species?limit=1025')
    .catch((e: unknown) => {
      speciesCache = null // allow a retry after a failure
      throw e
    })
    .then((page) => page.results)
  return speciesCache.then((all) => all.filter((s) => idFromUrl(s.url) <= maxId))
}

interface PokemonTypeSlot {
  slot: number
  type: NamedResource
}

interface Pokemon {
  types: PokemonTypeSlot[]
  /** Types this Pokémon had up to and including `generation` (e.g. pre-Fairy types). */
  past_types: { generation: NamedResource; types: PokemonTypeSlot[] }[]
}

const ROMAN: Record<string, number> = { i: 1, v: 5, x: 10 }

/** `generation-iv` → 4. */
export function generationNumber(name: string): number {
  const roman = name.replace(/^generation-/, '')
  let total = 0
  for (let i = 0; i < roman.length; i++) {
    const value = ROMAN[roman[i]!] ?? 0
    const next = ROMAN[roman[i + 1] ?? ''] ?? 0
    total += value < next ? -value : value
  }
  return total
}

export interface PokemonType {
  /** e.g. `psychic` */
  name: string
  /** PokéAPI type id, e.g. 14 for psychic. */
  id: number
}

const toTypes = (slots: PokemonTypeSlot[]): PokemonType[] =>
  [...slots]
    .sort((a, b) => a.slot - b.slot)
    .map((s) => ({ name: s.type.name, id: idFromUrl(s.type.url) }))

const typesCache = new Map<string, Promise<PokemonType[]>>()

/**
 * A Pokémon's types as they were in `generation` (default 5, Black 2 / White 2) — e.g. Clefairy is
 * Normal, not Fairy. Cached per Pokémon for the session; a failed request is not cached.
 */
export function getPokemonTypes(id: number, generation = 5): Promise<PokemonType[]> {
  const key = `${id}:${generation}`
  let cached = typesCache.get(key)
  if (!cached) {
    cached = getJson<Pokemon>(`/pokemon/${id}`)
      .then((p) => {
        // past_types entries apply up to and including their generation; the closest one at or
        // after the target generation wins. If none applies, the current types are correct.
        const past = (p.past_types ?? [])
          .map((pt) => ({ gen: generationNumber(pt.generation.name), types: pt.types }))
          .filter((pt) => pt.gen >= generation)
          .sort((a, b) => a.gen - b.gen)[0]
        return toTypes(past ? past.types : p.types)
      })
      .catch((e: unknown) => {
        typesCache.delete(key) // allow a retry after a failure
        throw e
      })
    typesCache.set(key, cached)
  }
  return cached
}

interface ChainLink {
  species: NamedResource
  evolves_to: ChainLink[]
}

interface EvolutionChain {
  chain: ChainLink
}

interface PokemonSpecies {
  evolution_chain: { url: string } | null
  is_legendary: boolean
  is_mythical: boolean
}

const chainCache = new Map<string, Promise<EvolutionChain>>()
const evolutionsCache = new Map<string, Promise<NamedResource[]>>()
const speciesFlagsCache = new Map<string, Promise<SpeciesFlags>>()

export interface SpeciesFlags {
  legendary: boolean
  mythical: boolean
}

/** Fetches through `cache`, forgetting the entry if the request fails (so it can be retried). */
function cachedFetch<T>(cache: Map<string, Promise<T>>, key: string, fetcher: () => Promise<T>) {
  let cached = cache.get(key)
  if (!cached) {
    cached = fetcher().catch((e: unknown) => {
      cache.delete(key)
      throw e
    })
    cache.set(key, cached)
  }
  return cached
}

function findLink(link: ChainLink, speciesId: number): ChainLink | undefined {
  if (idFromUrl(link.species.url) === speciesId) return link
  for (const next of link.evolves_to) {
    const found = findLink(next, speciesId)
    if (found) return found
  }
  return undefined
}

/**
 * The species a species evolves into next (e.g. Purrloin → Liepard; Eevee → its eeveelutions),
 * limited to ids up to `maxId` (649 = Gen V). Empty for fully evolved species. Cached per species.
 */
export function getNextEvolutions(speciesId: number, maxId = 649): Promise<NamedResource[]> {
  return cachedFetch(evolutionsCache, `${speciesId}:${maxId}`, async () => {
    const species = await getJson<PokemonSpecies>(`/pokemon-species/${speciesId}`)
    const chainUrl = species.evolution_chain?.url
    if (!chainUrl) return []
    const { chain } = await cachedFetch(chainCache, chainUrl, () =>
      getJsonUrl<EvolutionChain>(chainUrl),
    )
    const link = findLink(chain, speciesId)
    return (link?.evolves_to ?? []).map((l) => l.species).filter((s) => idFromUrl(s.url) <= maxId)
  })
}

/** Whether a species is legendary or mythical (PokéAPI species flags). Cached per species. */
export function getSpeciesFlags(speciesId: number): Promise<SpeciesFlags> {
  return cachedFetch(speciesFlagsCache, String(speciesId), async () => {
    const species = await getJson<PokemonSpecies>(`/pokemon-species/${speciesId}`)
    return { legendary: !!species.is_legendary, mythical: !!species.is_mythical }
  })
}

/** Test helper: forget cached API responses. */
export function clearCache(): void {
  speciesCache = null
  locationSpeciesCache.clear()
  typesCache.clear()
  chainCache.clear()
  evolutionsCache.clear()
  speciesFlagsCache.clear()
}

const SPRITE_BASE = 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon'

/** Front sprite; the shiny one when `shiny` (which may not exist for every Pokémon). */
export function spriteUrl(id: number, shiny = false): string {
  return shiny ? `${SPRITE_BASE}/shiny/${id}.png` : `${SPRITE_BASE}/${id}.png`
}

/** Small menu (party/box) icon for a Pokémon, from PokéAPI's sprite repo (Gen VII icons). */
export function iconUrl(id: number): string {
  return `${SPRITE_BASE}/versions/generation-vii/icons/${id}.png`
}

/** Extracts the numeric id from a resource URL like `.../location/346/`. */
export function idFromUrl(url: string): number {
  const match = url.match(/\/(\d+)\/?$/)
  if (!match) throw new Error(`No id in URL: ${url}`)
  return Number(match[1])
}

/** Picks the English entry from a localized `names` array. */
export function englishName(names: Name[], fallback: string): string {
  return names.find((n) => n.language.name === 'en')?.name ?? fallback
}

/** Turns an API slug into a display name: `route-1` → `Route 1`. */
export function formatSlug(slug: string): string {
  return slug
    .split('-')
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ')
}
