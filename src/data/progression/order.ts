import type { NamedResource } from '@/api/pokeapi'

/**
 * Returns the locations that appear in `order`, sorted by their position in it.
 * Locations not in `order` are dropped; slugs in `order` missing from `locations` are skipped.
 */
export function orderLocations(locations: NamedResource[], order: string[]): NamedResource[] {
  const bySlug = new Map(locations.map((l) => [l.name, l]))
  return order.flatMap((slug) => {
    const loc = bySlug.get(slug)
    return loc ? [loc] : []
  })
}
