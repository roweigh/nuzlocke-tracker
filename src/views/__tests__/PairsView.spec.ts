import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import App from '@/App.vue'
import { routes } from '@/router'
import CoverageDialog from '@/components/party/CoverageDialog.vue'
import CurrentParty from '@/components/party/CurrentParty.vue'
import { useAttemptsStore } from '@/stores/attempts'
import { useEncountersStore, type Encounter } from '@/stores/encounters'
import { useSettingsStore } from '@/stores/settings'
import { useShareStore } from '@/stores/share'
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

  it('selects pairs and adds them to the party, in the order picked', async () => {
    const store = useEncountersStore()
    store.save('unova-route-1', { ...pair('caught', 'One'), placement: 'box' })
    store.save('unova-route-2', { ...pair('caught', 'Two'), placement: 'box' })
    store.save('unova-route-3', { ...pair('caught', 'Three'), placement: 'box' })

    const { wrapper } = await mountRunPage('/box', { pinia })
    const add = () => wrapper.get('button.add')
    const pairButtons = () => wrapper.findAll('button.pair')
    expect(add().text()).toBe('Add to party')
    expect(add().attributes('disabled')).toBeDefined()

    await pairButtons()[2]!.trigger('click')
    await pairButtons()[0]!.trigger('click')
    expect(pairButtons().map((b) => b.attributes('aria-pressed'))).toEqual([
      'true',
      'false',
      'true',
    ])
    expect(wrapper.get('.pairs-page .summary').text()).toBe('2 selected · 6 free slots')
    expect(add().text()).toBe('Add 2 to party')

    await add().trigger('click')
    expect(store.partyMembers.map((m) => m.encounter.nickname)).toEqual(['Three', 'One'])
    // The party strip shows them; the box keeps the rest, with nothing selected.
    expect(wrapper.findAll('.party-strip')[0]!.text()).toContain('Three')
    expect(wrapper.findAll('.pair').map((p) => p.get('.name').text())).toEqual(['Two'])
    expect(wrapper.get('.pairs-page .summary').text()).toBe('1 in the box')
    expect(add().attributes('disabled')).toBeDefined()
    wrapper.unmount()
  })

  it("can't select more than the free party slots, and clears on another attempt", async () => {
    const store = useEncountersStore()
    for (let i = 1; i <= 5; i++)
      store.save(`unova-route-${i}`, { ...pair('caught', `P${i}`), placement: 'party' })
    store.save('unova-route-6', { ...pair('caught', 'Six'), placement: 'box' })
    store.save('unova-route-7', { ...pair('caught', 'Seven'), placement: 'box' })

    const { wrapper } = await mountRunPage('/box', { pinia })
    await wrapper.findAll('button.pair')[0]!.trigger('click')
    const other = wrapper.findAll('button.pair')[1]!
    expect(other.attributes('disabled')).toBeDefined()
    expect(other.attributes('title')).toBe('Party is full')
    expect(wrapper.get('.pairs-page .summary').text()).toBe('1 selected · 1 free slot')

    const attempts = useAttemptsStore()
    attempts.add()
    await flushPromises()
    attempts.select(attempts.attempts[0]!.id)
    await flushPromises()
    expect(wrapper.findAll('button.pair').map((b) => b.attributes('aria-pressed'))).toEqual([
      'false',
      'false',
    ])
    wrapper.unmount()
  })

  it('says when the party is full, and is just a view for guests', async () => {
    const store = useEncountersStore()
    for (let i = 1; i <= 6; i++)
      store.save(`unova-route-${i}`, { ...pair('caught'), placement: 'party' })
    store.save('unova-route-7', { ...pair('caught', 'Boxy'), placement: 'box' })

    const { wrapper } = await mountRunPage('/box', { pinia })
    expect(wrapper.get('.pairs-page .summary').text()).toBe('1 in the box · party is full')

    const share = useShareStore()
    share.shareId = 'A'.repeat(20)
    share.status = 'live'
    await flushPromises()
    expect(wrapper.find('button.add').exists()).toBe(false)
    expect(wrapper.find('button.pair').exists()).toBe(false)
    expect(wrapper.get('.pairs-page .summary').text()).toBe('1 in the box')
    wrapper.unmount()
  })

  it('opens the defensive coverage from the box only', async () => {
    const { wrapper } = await mountRunPage('/box', { pinia })
    expect(wrapper.findComponent(CoverageDialog).exists()).toBe(false)
    await wrapper.get('button.coverage').trigger('click')
    const dialog = wrapper.getComponent(CoverageDialog)
    expect(dialog.get('h3').text()).toBe('Defensive coverage')
    await dialog.get('button.close').trigger('click')
    expect(wrapper.findComponent(CoverageDialog).exists()).toBe(false)
    wrapper.unmount()

    const grave = await mountRunPage('/graveyard', { pinia })
    expect(grave.wrapper.find('button.coverage').exists()).toBe(false)
    grave.wrapper.unmount()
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
      { text: 'Encounters', href: '/', current: null },
      { text: 'Box', href: '/box', current: 'page' },
      { text: 'Grave', href: '/graveyard', current: null },
    ])

    await wrapper.get('nav.pages a:last-child').trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.path).toBe('/graveyard')
    expect(links().map((l) => l.current)).toEqual([null, null, 'page'])
    wrapper.unmount()
  })
})
