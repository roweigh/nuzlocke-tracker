import { afterEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia } from 'pinia'
import HomeView from '../HomeView.vue'
import RunSettingsDialog from '@/components/RunSettingsDialog.vue'
import RunStatsDialog from '@/components/RunStatsDialog.vue'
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

    // One list, story then post-game, with no section headings.
    const names = wrapper.findAll('.rows .row .name').map((n) => n.text())
    expect(names).toEqual(['Aspertia City', 'Route 19', 'Route 1'])
    expect(wrapper.find('[data-section]').exists()).toBe(false)
    expect(wrapper.text()).not.toContain('Story')
    expect(wrapper.text()).not.toContain('Post-game')

    expect(wrapper.text()).not.toContain('Accumula Gate')
  })

  it('shows level-cap milestones after their location, and the next cap', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn<FetchStub>().mockResolvedValue({ ok: true, json: () => Promise.resolve(fakeRegion) }),
    )
    const wrapper = mount(HomeView, { global: { plugins: [createPinia()] } })
    await flushPromises()

    // Aspertia City, then Cheren's milestone, then the rest.
    const list = wrapper.get('.rows')
    const order = [...list.element.children].map((el) =>
      el.classList.contains('cap-row')
        ? `cap:${(el as HTMLElement).dataset.cap}`
        : el.querySelector('.name')?.textContent?.trim(),
    )
    expect(order).toEqual(['Aspertia City', 'cap:cheren', 'Route 19', 'Route 1'])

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

  const mountHome = async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn<FetchStub>().mockResolvedValue({ ok: true, json: () => Promise.resolve(fakeRegion) }),
    )
    const pinia = createPinia()
    const wrapper = mount(HomeView, { global: { plugins: [pinia] }, attachTo: document.body })
    await flushPromises()
    return { wrapper, pinia }
  }

  it('shows a party strip for each soul-link player', async () => {
    const { wrapper } = await mountHome()

    const strips = wrapper.findAll('aside.party-strip')
    expect(strips.map((s) => s.attributes('aria-label'))).toEqual([
      "Player 1's party",
      "Player 2's party",
    ])
    expect(document.body.classList.contains('solo')).toBe(false)
    wrapper.unmount()
  })

  it('titles the page with the run name, with a settings gear at the end of the row', async () => {
    const { wrapper } = await mountHome()

    expect(wrapper.get('.title-row h2').text()).toBe('Unova — Black 2 / White 2')
    // [ … ] [stats] [settings] at the end of the row.
    const actions = wrapper.get('.title-row').element.lastElementChild!
    expect(actions.classList.contains('title-actions')).toBe(true)
    expect([...actions.children].map((b) => b.classList[1])).toEqual(['run-stats', 'run-settings'])
    expect(wrapper.findComponent(RunSettingsDialog).exists()).toBe(false)

    await wrapper.get('button.run-settings').trigger('click')
    expect(wrapper.findComponent(RunSettingsDialog).exists()).toBe(true)
    wrapper.unmount()
  })

  it('opens the run stats from the chart button', async () => {
    const { wrapper } = await mountHome()
    expect(wrapper.findComponent(RunStatsDialog).exists()).toBe(false)

    await wrapper.get('button.run-stats').trigger('click')
    expect(wrapper.findComponent(RunStatsDialog).exists()).toBe(true)
    wrapper.unmount()
  })

  it('renames the run and players through the settings dialog', async () => {
    const { wrapper, pinia } = await mountHome()
    await wrapper.get('button.run-settings').trigger('click')
    const dialog = wrapper.getComponent(RunSettingsDialog)

    await dialog.get('input[name="run-name"]').setValue('Roy & Sam')
    await dialog.get('input[name="player-0"]').setValue('Roy')
    await dialog.get('input[name="player-1"]').setValue('Sam')
    await dialog.get('form').trigger('submit')

    expect(useSettingsStore(pinia).playerNames).toEqual(['Roy', 'Sam'])
    expect(wrapper.get('.title-row h2').text()).toBe('Roy & Sam')
    expect(wrapper.findAll('aside.party-strip').map((s) => s.attributes('aria-label'))).toEqual([
      "Roy's party",
      "Sam's party",
    ])
    expect(wrapper.findComponent(RunSettingsDialog).exists()).toBe(false)
    wrapper.unmount()
  })

  it('has a tab per attempt, and + starts a new, empty one', async () => {
    const { wrapper, pinia } = await mountHome()
    useEncountersStore(pinia).save('unova-route-19', {
      nickname: 'Twin',
      status: 'caught',
      placement: 'party',
      players: [
        { species: 'patrat', speciesId: 504 },
        { species: 'purrloin', speciesId: 509 },
      ],
    })
    await wrapper.vm.$nextTick()

    const tabs = () =>
      wrapper.findAll('[role="tab"]').map((t) => [t.text(), t.attributes('aria-selected')])
    expect(tabs()).toEqual([['Run 1', 'true']])
    expect(wrapper.get('[role="tabpanel"]').attributes('aria-labelledby')).toBe('attempt-tab-run-1')
    expect(wrapper.get('.party-count').text()).toBe('Party 1/6')

    await wrapper.get('button.add-attempt').trigger('click')
    expect(tabs()).toEqual([
      ['Run 1', 'false'],
      ['Run 2', 'true'],
    ])
    // Fresh attempt: nothing logged, empty party.
    expect(wrapper.findAll('.rows .row button.add').length).toBe(3)
    expect(wrapper.get('.party-count').text()).toBe('Party 0/6')

    // Back to Run 1: its encounter is still there.
    await wrapper.findAll('[role="tab"]')[0]!.trigger('click')
    expect(wrapper.get('.party-count').text()).toBe('Party 1/6')
    expect(wrapper.findAll('.rows .row button.add').length).toBe(2)
    wrapper.unmount()
  })

  it('shows only player 1 when soul link is off', async () => {
    const { wrapper, pinia } = await mountHome()
    useSettingsStore(pinia).soulLink = false
    await wrapper.vm.$nextTick()

    expect(wrapper.findAll('aside.party-strip')).toHaveLength(1)
    expect(document.body.classList.contains('solo')).toBe(true)

    wrapper.unmount()
    expect(document.body.classList.contains('solo')).toBe(false)
  })

  it('shows an error when the request fails', async () => {
    vi.stubGlobal('fetch', vi.fn<FetchStub>().mockRejectedValue(new Error('network down')))
    const wrapper = mount(HomeView, { global: { plugins: [createPinia()] } })
    await flushPromises()

    expect(wrapper.text()).toContain('network down')
    expect(wrapper.findAll('button').some((b) => b.text() === 'Retry')).toBe(true)
  })
})
