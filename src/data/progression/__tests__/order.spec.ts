import { describe, expect, it } from 'vitest'
import { orderLocations } from '../order'

const loc = (name: string) => ({ name, url: `https://pokeapi.co/api/v2/location/${name}/` })

describe('orderLocations', () => {
  const locations = [loc('c'), loc('a'), loc('unlisted'), loc('b')]

  it('sorts by the order list', () => {
    expect(orderLocations(locations, ['a', 'b', 'c']).map((l) => l.name)).toEqual(['a', 'b', 'c'])
  })

  it('drops locations not in the list', () => {
    expect(orderLocations(locations, ['b', 'a']).map((l) => l.name)).toEqual(['b', 'a'])
  })

  it('skips listed slugs missing from the API', () => {
    expect(orderLocations(locations, ['a', 'missing', 'c']).map((l) => l.name)).toEqual(['a', 'c'])
  })
})
