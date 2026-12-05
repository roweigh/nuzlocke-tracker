import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  BASE_URL,
  clearCache,
  englishName,
  formatSlug,
  getLocationSpecies,
  generationNumber,
  getNextEvolutions,
  getSpeciesFlags,
  getPokemonTypes,
  getRegion,
  idFromUrl,
  listSpecies,
  spriteUrl,
  iconUrl,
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

describe('generationNumber', () => {
  it('parses roman numerals', () => {
    expect(generationNumber('generation-i')).toBe(1)
    expect(generationNumber('generation-iv')).toBe(4)
    expect(generationNumber('generation-v')).toBe(5)
    expect(generationNumber('generation-ix')).toBe(9)
  })
})

describe('getPokemonTypes', () => {
  const TYPE_IDS: Record<string, number> = { normal: 1, steel: 9, electric: 13, fairy: 18 }
  const slot = (n: number, name: string) => ({
    slot: n,
    type: { name, url: `${BASE_URL}/type/${TYPE_IDS[name]}/` },
  })
  const pokemonData: Record<string, unknown> = {
    // Clefairy: Fairy now, Normal up to Gen V.
    [`${BASE_URL}/pokemon/35`]: {
      types: [slot(1, 'fairy')],
      past_types: [{ generation: { name: 'generation-v', url: '' }, types: [slot(1, 'normal')] }],
    },
    // Magneton: the Gen I entry doesn't apply to Gen V, so current types are used.
    [`${BASE_URL}/pokemon/82`]: {
      types: [slot(2, 'steel'), slot(1, 'electric')],
      past_types: [{ generation: { name: 'generation-i', url: '' }, types: [slot(1, 'electric')] }],
    },
    [`${BASE_URL}/pokemon/504`]: { types: [slot(1, 'normal')], past_types: [] },
  }

  function stubPokemon() {
    const fetchMock = vi
      .fn<FetchStub>()
      .mockImplementation((url) =>
        Promise.resolve({ ok: true, json: () => Promise.resolve(pokemonData[url]) }),
      )
    vi.stubGlobal('fetch', fetchMock)
    return fetchMock
  }

  it('uses Gen V types from past_types', async () => {
    stubPokemon()
    expect(await getPokemonTypes(35)).toEqual([{ name: 'normal', id: 1 }])
  })

  it('ignores past types from before Gen V and orders by slot', async () => {
    stubPokemon()
    expect(await getPokemonTypes(82)).toEqual([
      { name: 'electric', id: 13 },
      { name: 'steel', id: 9 },
    ])
  })

  it('falls back to current types', async () => {
    stubPokemon()
    expect(await getPokemonTypes(504)).toEqual([{ name: 'normal', id: 1 }])
  })

  it('caches per Pokémon', async () => {
    const fetchMock = stubPokemon()
    await getPokemonTypes(504)
    await getPokemonTypes(504)
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })
})

describe('iconUrl', () => {
  it('gives the Gen VII menu icon', () => {
    expect(iconUrl(504)).toMatch(/\/sprites\/pokemon\/versions\/generation-vii\/icons\/504\.png$/)
  })
})

describe('spriteUrl', () => {
  it('gives the normal or shiny front sprite', () => {
    expect(spriteUrl(504)).toMatch(/\/sprites\/pokemon\/504\.png$/)
    expect(spriteUrl(504, true)).toMatch(/\/sprites\/pokemon\/shiny\/504\.png$/)
  })
})

describe('getNextEvolutions', () => {
  const sp = (name: string, id: number) => ({
    name,
    url: `${BASE_URL}/pokemon-species/${id}/`,
  })
  const link = (s: { name: string; url: string }, ...evolves_to: unknown[]) => ({
    species: s,
    evolves_to,
  })
  const data: Record<string, unknown> = {
    [`${BASE_URL}/pokemon-species/509`]: {
      evolution_chain: { url: `${BASE_URL}/evolution-chain/262/` },
    },
    [`${BASE_URL}/pokemon-species/510`]: {
      evolution_chain: { url: `${BASE_URL}/evolution-chain/262/` },
    },
    [`${BASE_URL}/evolution-chain/262/`]: {
      chain: link(sp('purrloin', 509), link(sp('liepard', 510))),
    },
    [`${BASE_URL}/pokemon-species/133`]: {
      evolution_chain: { url: `${BASE_URL}/evolution-chain/67/` },
    },
    [`${BASE_URL}/evolution-chain/67/`]: {
      chain: link(
        sp('eevee', 133),
        link(sp('vaporeon', 134)),
        link(sp('espeon', 196)),
        link(sp('leafeon', 470)),
        link(sp('sylveon', 700)),
      ),
    },
    [`${BASE_URL}/pokemon-species/2`]: {
      evolution_chain: { url: `${BASE_URL}/evolution-chain/1/` },
    },
    [`${BASE_URL}/evolution-chain/1/`]: {
      chain: link(sp('bulbasaur', 1), link(sp('ivysaur', 2), link(sp('venusaur', 3)))),
    },
  }

  function stub() {
    const fetchMock = vi
      .fn<FetchStub>()
      .mockImplementation((url) =>
        Promise.resolve({ ok: true, json: () => Promise.resolve(data[url]) }),
      )
    vi.stubGlobal('fetch', fetchMock)
    return fetchMock
  }

  const names = (list: { name: string }[]) => list.map((s) => s.name)

  it('finds the next stage anywhere in the chain', async () => {
    stub()
    expect(names(await getNextEvolutions(509))).toEqual(['liepard'])
    expect(names(await getNextEvolutions(2))).toEqual(['venusaur'])
  })

  it('returns every branch, limited to Gen V', async () => {
    stub()
    expect(names(await getNextEvolutions(133))).toEqual(['vaporeon', 'espeon', 'leafeon'])
  })

  it('is empty for a fully evolved species', async () => {
    stub()
    expect(await getNextEvolutions(510)).toEqual([])
  })

  it('caches per species and shares the chain', async () => {
    const fetchMock = stub()
    await getNextEvolutions(509)
    await getNextEvolutions(509)
    expect(fetchMock).toHaveBeenCalledTimes(2) // species + chain
    await getNextEvolutions(510)
    expect(fetchMock).toHaveBeenCalledTimes(3) // species only; chain reused
  })
})

describe('getSpeciesFlags', () => {
  it('reads the legendary and mythical flags, cached per species', async () => {
    const data: Record<string, unknown> = {
      [`${BASE_URL}/pokemon-species/243`]: { is_legendary: true, is_mythical: false },
      [`${BASE_URL}/pokemon-species/494`]: { is_legendary: false, is_mythical: true },
    }
    const fetchMock = vi
      .fn<FetchStub>()
      .mockImplementation((url) =>
        Promise.resolve({ ok: true, json: () => Promise.resolve(data[url]) }),
      )
    vi.stubGlobal('fetch', fetchMock)

    expect(await getSpeciesFlags(243)).toEqual({ legendary: true, mythical: false })
    expect(await getSpeciesFlags(494)).toEqual({ legendary: false, mythical: true })
    await getSpeciesFlags(243)
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })
})
