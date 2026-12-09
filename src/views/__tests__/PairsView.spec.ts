import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import App from '@/App.vue'
import { routes } from '@/router'
import CurrentParty from '@/components/party/CurrentParty.vue'
import { useAttemptsStore } from '@/stores/attempts'
import { useEncountersStore, type Encounter } from '@/stores/encounters'
import { useSettingsStore } from '@/stores/settings'
import { mountRunPage } from './mountRunPage'

vi.mock('@/sync/auth', () => ({
  getAuthApi: () =>
    Promise.resolve({
      onUser: (cb: (u: null) => void) => {
        cb(null)
        return () => {}
      },
      signIn: () => Promise.resolve(),
      signOut: () => Promise.resolve(),
    }),
}))
vi.mock('@/sync/config', () => ({ syncConfigured: true, firebaseConfig: {} }))

const mon = (species: string, speciesId: number) => ({ species, speciesId })
const pair = (status: Encounter['status'], nickname?: string): Encounter => ({
  status,
  nickname,
  players: [mon('patrat', 504), mon('lillipup', 506)],
})

let pinia: ReturnType<typeof createPinia>

beforeEach(() => {
  pinia = createPinia()
  setActivePinia(pinia)
})

afterEach(() => {
  localStorage.clear()
  sessionStorage.clear()
})

const mountGraveyard = async () => (await mountRunPage('/graveyard', { pinia })).wrapper

describe('PairsView: graveyard', () => {
  it("shows the selected attempt's fallen pairs, greyed out", async () => {
    const store = useEncountersStore()
    store.save('unova-route-1', pair('fainted', 'Rip'))
    store.save('unova-route-2', pair('caught'))
    store.save('unova-route-3', pair('missed'))
    store.save('unova-route-4', pair('fainted'))

    const wrapper = await mountGraveyard()
    expect(wrapper.get('.pairs-page .summary').text()).toBe('2 fallen')
    expect(wrapper.get('ul.box').classes()).toContain('dead')
    expect(wrapper.get('ul.box').classes()).toContain('free')
    const pairs = wrapper.findAll('.pair')
    expect(pairs.map((p) => p.get('.name').text())).toEqual(['Rip', 'Patrat'])
    expect(pairs[0]!.element.tagName).toBe('DIV')
    expect(pairs[0]!.attributes('title')).toBe('Rip (Patrat / Lillipup) · Unova Route 1')
    expect(pairs[0]!.findAll('img')).toHaveLength(2)
  })

  it('says so when nothing has fallen, and follows the selected attempt', async () => {
    useEncountersStore().save('unova-route-1', pair('fainted'))
    const attempts = useAttemptsStore()
    attempts.add()

    const wrapper = await mountGraveyard()
    expect(wrapper.get('.pairs-page .summary').text()).toBe('0 fallen')
    expect(wrapper.get('.no-pairs').text()).toBe('No fallen Pokémon yet.')

    attempts.select(attempts.attempts[0]!.id)
    await flushPromises()
    expect(wrapper.findAll('.pair')).toHaveLength(1)
  })

  it("shows the party: both players' strips in a soul link, one otherwise", async () => {
    useEncountersStore().save('unova-route-1', { ...pair('caught', 'Pal'), placement: 'party' })
    const settings = useSettingsStore()

    const wrapper = await mountGraveyard()
    const strips = wrapper.findAllComponents(CurrentParty)
    expect(strips).toHaveLength(2)
    expect(strips[0]!.findAll('li')[0]!.get('.name').text()).toBe('Pal')
    expect(document.body.classList.contains('solo')).toBe(false)

    settings.soulLink = false
    await flushPromises()
    expect(wrapper.findAllComponents(CurrentParty)).toHaveLength(1)
    expect(document.body.classList.contains('solo')).toBe(true)

    wrapper.unmount()
    expect(document.body.classList.contains('solo')).toBe(false)
  })

  it('shows the run header and attempt tabs', async () => {
    const wrapper = await mountGraveyard()
    expect(wrapper.get('.run-name').text()).toBe('Unova — Black 2 / White 2')
    expect(wrapper.find('[role="tablist"]').exists()).toBe(true)
    expect(wrapper.get('[role="tabpanel"]').attributes('aria-labelledby')).toBe('attempt-tab-run-1')
    wrapper.unmount()
  })
})

describe('PairsView: box', () => {
  it("shows the selected attempt's boxed pairs, in colour, as many per row as fit", async () => {
    const store = useEncountersStore()
    store.save('unova-route-1', { ...pair('caught', 'Boxy'), placement: 'box' })
    store.save('unova-route-2', { ...pair('caught'), placement: 'party' })
    store.save('unova-route-3', pair('fainted'))

    const { wrapper } = await mountRunPage('/box', { pinia })
    expect(wrapper.get('.pairs-page h3').text()).toBe('Box')
    expect(wrapper.get('.pairs-page .summary').text()).toBe('1 in the box')
    const grid = wrapper.get('ul.box')
    expect(grid.classes()).toContain('free')
    expect(grid.classes()).not.toContain('dead')
    expect(grid.attributes('aria-label')).toBe('Boxed Pokémon')
    expect(wrapper.findAll('.pair').map((p) => p.get('.name').text())).toEqual(['Boxy'])
    wrapper.unmount()
  })

  it('says so when the box is empty', async () => {
    const { wrapper } = await mountRunPage('/box', { pinia })
    expect(wrapper.get('.no-pairs').text()).toBe('No Pokémon in the box.')
    wrapper.unmount()
  })
})

describe('page links', () => {
  it('links to each page in the same run, marking the one shown', async () => {
    const router = createRouter({ history: createMemoryHistory(), routes })
    await router.push('/box')
    const wrapper = mount(App, { global: { plugins: [pinia, router] } })
    await flushPromises()

    const links = () =>
      wrapper.findAll('nav.pages a').map((a) => ({
        text: a.text(),
        href: a.attributes('href'),
        current: a.attributes('aria-current') ?? null,
      }))
    expect(links()).toEqual([
      { text: 'Tracker', href: '/', current: null },
      { text: 'Box', href: '/box', current: 'page' },
      { text: 'Graveyard', href: '/graveyard', current: null },
    ])

    await wrapper.get('nav.pages a:last-child').trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.path).toBe('/graveyard')
    expect(links().map((l) => l.current)).toEqual([null, null, 'page'])
    wrapper.unmount()
  })
})
