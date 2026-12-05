import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  BASE_URL,
  clearCache,
  englishName,
  formatSlug,
  getLocationSpecies,
  getRegion,
  idFromUrl,
  listSpecies,
} from '../pokeapi'

type FetchStub = (url: string) => Promise<unknown>

afterEach(() => {
  vi.unstubAllGlobals()
  clearCache()
})

describe('idFromUrl', () => {
  it('parses ids with and without trailing slash', () => {
    expect(idFromUrl('https://pokeapi.co/api/v2/location/346/')).toBe(346)
    expect(idFromUrl('https://pokeapi.co/api/v2/location/10001')).toBe(10001)
  })

  it('throws when there is no id', () => {
    expect(() => idFromUrl('https://pokeapi.co/api/v2/location/')).toThrow('No id in URL')
  })
})

describe('formatSlug', () => {
  it('title-cases hyphenated slugs', () => {
    expect(formatSlug('route-1')).toBe('Route 1')
    expect(formatSlug('nuvema-town')).toBe('Nuvema Town')
    expect(formatSlug('unova')).toBe('Unova')
  })
})

describe('englishName', () => {
  const lang = (name: string) => ({ name, url: '' })

  it('picks the English name', () => {
    const names = [
      { name: 'イッシュ', language: lang('ja') },
      { name: 'Unova', language: lang('en') },
    ]
    expect(englishName(names, 'fallback')).toBe('Unova')
  })

  it('falls back when there is no English name', () => {
    expect(englishName([{ name: 'Einall', language: lang('de') }], 'Unova')).toBe('Unova')
  })
})

describe('getRegion', () => {
  it('requests the region by id', async () => {
    const fetchMock = vi
      .fn<FetchStub>()
      .mockResolvedValue({ ok: true, json: () => Promise.resolve({}) })
    vi.stubGlobal('fetch', fetchMock)

    await getRegion(5)

    expect(fetchMock).toHaveBeenCalledWith(`${BASE_URL}/region/5`)
  })

  it('throws on a non-OK response', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn<FetchStub>().mockResolvedValue({ ok: false, status: 404, statusText: 'Not Found' }),
    )
    await expect(getRegion(999)).rejects.toThrow('404')
  })
})

describe('getLocationSpecies', () => {
  const area = (encounters: [string, number, string[]][]) => ({
    pokemon_encounters: encounters.map(([name, id, versions]) => ({
      pokemon: { name, url: `${BASE_URL}/pokemon/${id}/` },
      version_details: versions.map((v) => ({ version: { name: v, url: '' } })),
    })),
  })

  const responses: Record<string, unknown> = {
    [`${BASE_URL}/location/unova-route-19`]: {
      id: 1,
      name: 'unova-route-19',
      areas: [
        { name: 'a', url: `${BASE_URL}/location-area/1/` },
        { name: 'b', url: `${BASE_URL}/location-area/2/` },
      ],
    },
    [`${BASE_URL}/location/unova-route-20`]: { id: 2, name: 'unova-route-20', areas: [] },
    [`${BASE_URL}/location-area/1/`]: area([
      ['purrloin', 509, ['black-2']],
      ['patrat', 504, ['white-2']],
      ['pidove', 519, ['black']],
    ]),
    [`${BASE_URL}/location-area/2/`]: area([['patrat', 504, ['black-2']]]),
  }
  const versions = ['black-2', 'white-2']

  function stubFetch() {
    const fetchMock = vi
      .fn<FetchStub>()
      .mockImplementation((url) =>
        Promise.resolve({ ok: true, json: () => Promise.resolve(responses[url]) }),
      )
    vi.stubGlobal('fetch', fetchMock)
    return fetchMock
  }

  it('collects species across areas, filtered by version and de-duplicated', async () => {
    stubFetch()

    const result = await getLocationSpecies('unova-route-19', versions)

    expect(result.map((p) => p.name)).toEqual(['patrat', 'purrloin'])
  })

  it('caches per location', async () => {
    const fetchMock = stubFetch()

    await getLocationSpecies('unova-route-19', versions)
    expect(fetchMock).toHaveBeenCalledTimes(3) // location + 2 areas

    await getLocationSpecies('unova-route-19', versions)
    expect(fetchMock).toHaveBeenCalledTimes(3)

    await getLocationSpecies('unova-route-20', versions)
    expect(fetchMock).toHaveBeenCalledTimes(4)
  })

  it('does not cache a failed request', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn<FetchStub>().mockResolvedValue({ ok: false, status: 503, statusText: 'Unavailable' }),
    )
    await expect(getLocationSpecies('unova-route-19', versions)).rejects.toThrow('503')

    stubFetch()
    expect((await getLocationSpecies('unova-route-19', versions)).map((p) => p.name)).toEqual([
      'patrat',
      'purrloin',
    ])
  })
})

describe('listSpecies', () => {
  it('fetches once and reuses the result', async () => {
    const fetchMock = vi.fn<FetchStub>().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ count: 0, next: null, previous: null, results: [] }),
    })
    vi.stubGlobal('fetch', fetchMock)

    await listSpecies()
    await listSpecies()

    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('returns species up to the max id', async () => {
    const page = {
      count: 3,
      next: null,
      previous: null,
      results: [
        { name: 'bulbasaur', url: `${BASE_URL}/pokemon-species/1/` },
        { name: 'genesect', url: `${BASE_URL}/pokemon-species/649/` },
        { name: 'chespin', url: `${BASE_URL}/pokemon-species/650/` },
      ],
    }
    vi.stubGlobal(
      'fetch',
      vi.fn<FetchStub>().mockResolvedValue({ ok: true, json: () => Promise.resolve(page) }),
    )

    expect((await listSpecies()).map((s) => s.name)).toEqual(['bulbasaur', 'genesect'])
  })
})
