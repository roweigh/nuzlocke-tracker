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

/** Test helper: forget cached API responses. */
export function clearCache(): void {
  speciesCache = null
  locationSpeciesCache.clear()
}

export function spriteUrl(id: number): string {
  return `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${id}.png`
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
