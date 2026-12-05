import { afterEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia } from 'pinia'
import HomeView from '../HomeView.vue'
import { BASE_URL, clearCache } from '@/api/pokeapi'
import { useSettingsStore } from '@/stores/settings'
import { useEncountersStore } from '@/stores/encounters'

type FetchStub = (url: string) => Promise<unknown>

const loc = (name: string, id: number) => ({
  name,
  url: `https://pokeapi.co/api/v2/location/${id}/`,
})

const fakeRegion = {
  id: 5,
  name: 'unova',
  names: [{ name: 'Unova', language: { name: 'en', url: '' } }],
  // Deliberately out of story order, plus one location not in the progression list.
  locations: [
    loc('unova-route-1', 1),
    loc('unova-route-19', 2),
    loc('aspertia-city', 3),
    loc('accumula-gate', 4),
  ],
  main_generation: { name: 'generation-v', url: '' },
  pokedexes: [],
  version_groups: [],
}

afterEach(() => {
  vi.unstubAllGlobals()
  clearCache()
  localStorage.clear() // player names / encounters persist; don't leak between tests
})

describe('HomeView', () => {
  it('lists locations in Black 2 / White 2 story order', async () => {
    const fetchMock = vi
      .fn<FetchStub>()
      .mockResolvedValue({ ok: true, json: () => Promise.resolve(fakeRegion) })
    vi.stubGlobal('fetch', fetchMock)
    const wrapper = mount(HomeView, { global: { plugins: [createPinia()] } })
    await flushPromises()

    expect(fetchMock).toHaveBeenCalledWith(`${BASE_URL}/region/5`)
    // Species list is prefetched in the background for the encounter dialog.
    expect(fetchMock).toHaveBeenCalledWith(`${BASE_URL}/pokemon-species?limit=1025`)

    expect(wrapper.text()).toContain('Unova — Black 2 / White 2')

    const story = wrapper
      .find('[data-section="Story"]')
      .findAll('.row .name')
      .map((n) => n.text())
    expect(story).toEqual(['Aspertia City', 'Route 19'])

    const postGame = wrapper
      .find('[data-section="Post-game"]')
      .findAll('.row .name')
      .map((n) => n.text())
    expect(postGame).toEqual(['Route 1'])

    expect(wrapper.text()).not.toContain('Accumula Gate')
  })

  it('shows level-cap milestones after their location, and the next cap', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn<FetchStub>().mockResolvedValue({ ok: true, json: () => Promise.resolve(fakeRegion) }),
    )
    const wrapper = mount(HomeView, { global: { plugins: [createPinia()] } })
    await flushPromises()

    // Story rows in order: Aspertia City, then Cheren's milestone, then Route 19.
    const story = wrapper.get('[data-section="Story"] .rows')
    const order = [...story.element.children].map((el) =>
      el.classList.contains('cap-row')
        ? `cap:${(el as HTMLElement).dataset.cap}`
        : el.querySelector('.name')?.textContent?.trim(),
    )
    expect(order).toEqual(['Aspertia City', 'cap:cheren', 'Route 19'])
    // Milestones only belong to the story.
    expect(wrapper.find('[data-section="Post-game"] .cap-row').exists()).toBe(false)

    expect(wrapper.get('.next-cap').text()).toBe('Next cap · Lv 13 · Cheren')
    await wrapper.get('.cap-row[data-cap="cheren"]').trigger('click')
    expect(wrapper.get('.next-cap').text()).toBe('Next cap · Lv 18 · Roxie')
  })

  it('shows the party counter', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn<FetchStub>().mockResolvedValue({ ok: true, json: () => Promise.resolve(fakeRegion) }),
    )
    const pinia = createPinia()
    const wrapper = mount(HomeView, { global: { plugins: [pinia] } })
    await flushPromises()

    expect(wrapper.get('.party-count').text()).toBe('Party 0/6')

    useEncountersStore(pinia).save('unova-route-19', {
      status: 'caught',
      placement: 'party',
      players: [
        { species: 'patrat', speciesId: 504 },
        { species: 'purrloin', speciesId: 509 },
      ],
    })
    await wrapper.vm.$nextTick()

    expect(wrapper.get('.party-count').text()).toBe('Party 1/6')
  })

  it('shows a party strip for each player', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn<FetchStub>().mockResolvedValue({ ok: true, json: () => Promise.resolve(fakeRegion) }),
    )
    const pinia = createPinia()
    const wrapper = mount(HomeView, { global: { plugins: [pinia] } })
    await flushPromises()

    const strips = wrapper.findAll('aside.party-strip')
    expect(strips.map((s) => s.attributes('aria-label'))).toEqual([
      "Player 1's party",
      "Player 2's party",
    ])

    await wrapper.get('input[name="player-0"]').setValue('Roy')
    expect(strips[0]!.attributes('aria-label')).toBe("Roy's party")
  })

  it('lets you rename the soul-link players', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn<FetchStub>().mockResolvedValue({ ok: true, json: () => Promise.resolve(fakeRegion) }),
    )
    const pinia = createPinia()
    const wrapper = mount(HomeView, { global: { plugins: [pinia] } })
    await flushPromises()

    await wrapper.get('input[name="player-1"]').setValue('Sam')

    expect(useSettingsStore(pinia).playerNames).toEqual(['Player 1', 'Sam'])
  })

  it('shows an error when the request fails', async () => {
    vi.stubGlobal('fetch', vi.fn<FetchStub>().mockRejectedValue(new Error('network down')))
    const wrapper = mount(HomeView, { global: { plugins: [createPinia()] } })
    await flushPromises()

    expect(wrapper.text()).toContain('network down')
    expect(wrapper.findAll('button').some((b) => b.text() === 'Retry')).toBe(true)
  })
})
