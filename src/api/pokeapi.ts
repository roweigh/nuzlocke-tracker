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

async function getJson<T>(path: string): Promise<T> {
  const res = await fetch(`${BASE_URL}${path}`)
  if (!res.ok) {
    throw new Error(`PokéAPI request failed: ${res.status} ${res.statusText}`)
  }
  return res.json() as Promise<T>
}

export function getRegion(id: number): Promise<Region> {
  return getJson<Region>(`/region/${id}`)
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
