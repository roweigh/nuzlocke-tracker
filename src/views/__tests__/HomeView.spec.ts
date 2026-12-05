import { afterEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import HomeView from '../HomeView.vue'

type FetchStub = (url: string) => Promise<unknown>

const fakeRegion = {
  id: 5,
  name: 'unova',
  names: [{ name: 'Unova', language: { name: 'en', url: '' } }],
  locations: [
    { name: 'nuvema-town', url: 'https://pokeapi.co/api/v2/location/346/' },
    { name: 'route-1', url: 'https://pokeapi.co/api/v2/location/350/' },
  ],
  main_generation: { name: 'generation-v', url: '' },
  pokedexes: [],
  version_groups: [],
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('HomeView', () => {
  it('lists the region locations', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn<FetchStub>().mockResolvedValue({ ok: true, json: () => Promise.resolve(fakeRegion) }),
    )
    const wrapper = mount(HomeView)
    await flushPromises()

    expect(wrapper.text()).toContain('Unova — 2 locations')
    expect(wrapper.text()).toContain('Nuvema Town')
    expect(wrapper.text()).toContain('Route 1')
  })

  it('shows an error when the request fails', async () => {
    vi.stubGlobal('fetch', vi.fn<FetchStub>().mockRejectedValue(new Error('network down')))
    const wrapper = mount(HomeView)
    await flushPromises()

    expect(wrapper.text()).toContain('network down')
    expect(wrapper.findAll('button').some((b) => b.text() === 'Retry')).toBe(true)
  })
})
