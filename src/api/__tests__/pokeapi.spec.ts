import { afterEach, describe, expect, it, vi } from 'vitest'
import { BASE_URL, englishName, formatSlug, getRegion, idFromUrl } from '../pokeapi'

type FetchStub = (url: string) => Promise<unknown>

afterEach(() => {
  vi.unstubAllGlobals()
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
