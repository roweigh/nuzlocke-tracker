import { afterEach, describe, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import RunSettingsDialog from '@/components/config/dialog/RunSettingsDialog.vue'
import RunStatsDialog from '@/components/config/dialog/RunStatsDialog.vue'
import ShareDialog from '@/components/config/dialog/ShareDialog.vue'
import SignInDialog from '@/components/config/dialog/SignInDialog.vue'
import TeamSuggestDialog from '@/components/config/dialog/TeamSuggestDialog.vue'
import { BASE_URL, clearCache } from '@/api/pokeapi'
import { useSettingsStore } from '@/stores/settings'
import { useShareStore } from '@/stores/share'
import { useAuthStore } from '@/stores/auth'
import { B2W2_LEVEL_CAPS } from '@/data/progression/b2w2LevelCaps'
import { useProgressStore } from '@/stores/progress'
import { useEncountersStore } from '@/stores/encounters'
import { mountRunPage } from './mountRunPage'

type FetchStub = (url: string) => Promise<unknown>

// Sign-in: nobody signed in (the real Firebase SDK isn't loaded in tests).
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
    loc('floccesy-ranch', 5),
  ],
  main_generation: { name: 'generation-v', url: '' },
  pokedexes: [],
  version_groups: [],
}

afterEach(() => {
  vi.unstubAllGlobals()
  clearCache()
  sessionStorage.clear()
  localStorage.clear() // player names / encounters persist; don't leak between tests
})

describe('HomeView', () => {
  it('lists locations in Black 2 / White 2 story order', async () => {
    const fetchMock = vi
      .fn<FetchStub>()
      .mockResolvedValue({ ok: true, json: () => Promise.resolve(fakeRegion) })
    vi.stubGlobal('fetch', fetchMock)
    const { wrapper } = await mountRunPage()

    expect(fetchMock).toHaveBeenCalledWith(`${BASE_URL}/region/5`)
    // Species list is prefetched in the background for the encounter dialog.
    expect(fetchMock).toHaveBeenCalledWith(`${BASE_URL}/pokemon-species?limit=1025`)

    expect(wrapper.text()).toContain('Unova — Black 2 / White 2')

    // One list, story then post-game, with no section headings.
    const names = wrapper.findAll('.rows .row .name').map((n) => n.text())
    expect(names).toEqual(['Starter', 'Aspertia City', 'Route 19', 'Floccesy Ranch', 'Route 1'])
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
    const { wrapper } = await mountRunPage()

    // Aspertia City, then Cheren's milestone, then the rest.
    const list = wrapper.get('.rows')
    const order = [...list.element.children].map((el) =>
      el.classList.contains('cap-row')
        ? `cap:${(el as HTMLElement).dataset.cap}`
        : el.querySelector('.name')?.textContent?.trim(),
    )
    expect(order).toEqual([
      'Starter',
      'Aspertia City',
      'Route 19',
      'Floccesy Ranch',
      'cap:cheren',
      'Route 1',
    ])

    expect(wrapper.get('.next-cap').text()).toBe('Next cap · Lv 13 · Cheren')
    expect(wrapper.get('.next-cap').attributes('title')).toContain('(Normal)')
    expect(wrapper.get('.next-cap').classes()).not.toContain('no-type')
    await wrapper.get('.cap-row[data-cap="cheren"]').trigger('click')
    expect(wrapper.get('.next-cap').text()).toBe('Next cap · Lv 18 · Roxie')
  })

  const mountHome = async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn<FetchStub>().mockResolvedValue({ ok: true, json: () => Promise.resolve(fakeRegion) }),
    )
    return mountRunPage('/', { attach: true })
  }

  it('goes to the tracker and scrolls to the next boss from another page', async () => {
    const scroll = vi.spyOn(Element.prototype, 'scrollIntoView').mockImplementation(() => {})
    vi.stubGlobal(
      'fetch',
      vi.fn<FetchStub>().mockResolvedValue({ ok: true, json: () => Promise.resolve(fakeRegion) }),
    )
    const { wrapper, router } = await mountRunPage('/graveyard', { attach: true })
    expect(wrapper.find('.rows').exists()).toBe(false)

    await wrapper.get('button.next-cap').trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.path).toBe('/')
    expect(scroll.mock.contexts).toEqual([wrapper.get('[data-cap="cheren"]').element])

    // Only once: going back and forth doesn't scroll again.
    await router.push('/graveyard')
    await router.push('/')
    await flushPromises()
    expect(scroll).toHaveBeenCalledTimes(1)
    wrapper.unmount()
    scroll.mockRestore()
  })

  it('keeps the party strips and header mounted when switching pages', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn<FetchStub>().mockResolvedValue({ ok: true, json: () => Promise.resolve(fakeRegion) }),
    )
    const { wrapper, pinia, router } = await mountRunPage('/', { attach: true })
    useSettingsStore(pinia).soulLink = false
    await flushPromises()
    const strip = wrapper.get('.party-strips').element
    await router.push('/graveyard')
    await flushPromises()
    expect(wrapper.get('.party-strips').element).toBe(strip)
    expect(document.body.classList.contains('solo')).toBe(true)
    wrapper.unmount()
  })

  it('scrolls to the next boss when the next cap is clicked, not on load', async () => {
    const scroll = vi.spyOn(Element.prototype, 'scrollIntoView').mockImplementation(() => {})
    const { wrapper, pinia } = await mountHome()
    expect(scroll).not.toHaveBeenCalled()

    await wrapper.get('button.next-cap').trigger('click')
    expect(scroll.mock.contexts).toEqual([wrapper.get('[data-cap="cheren"]').element])
    const progress = useProgressStore(pinia)
    expect(progress.isBeaten('cheren')).toBe(false)

    // Nobody left: nowhere to scroll to.
    B2W2_LEVEL_CAPS.forEach((c) => progress.toggle(c.id))
    await flushPromises()
    expect(wrapper.get('.next-cap').text()).toBe('All caps cleared')
    expect(wrapper.find('button.next-cap').exists()).toBe(false)
    scroll.mockRestore()
    wrapper.unmount()
  })

  it("leaves the next boss's type out of a randomized run", async () => {
    const { wrapper, pinia } = await mountHome()
    useSettingsStore(pinia).randomized = true
    await flushPromises()

    const pill = wrapper.get('.next-cap')
    expect(pill.classes()).toContain('no-type')
    expect(pill.attributes('title')).not.toMatch(/\(/)
    wrapper.unmount()
  })

  it('shows a party strip for each soul-link player', async () => {
    const { wrapper } = await mountHome()

    const strips = wrapper.findAll('aside.party-strip')
    expect(strips.map((s) => s.get('.strip-name').text())).toEqual(['Player 1', 'Player 2'])
    expect(document.body.classList.contains('solo')).toBe(false)
    wrapper.unmount()
  })

  it('titles the page with the run name, with a settings gear at the end of the row', async () => {
    const { wrapper } = await mountHome()

    expect(wrapper.get('.title-row h2').text()).toBe('Unova — Black 2 / White 2')
    // [ … ] [stats] [settings] at the end of the row.
    const actions = wrapper.get('.title-row').element.lastElementChild!
    expect(actions.classList.contains('title-actions')).toBe(true)
    expect([...actions.children].map((b) => b.classList[1])).toEqual([
      'share-run',
      'suggest-team',
      'run-stats',
      'run-settings',
    ])
    expect(wrapper.findComponent(RunSettingsDialog).exists()).toBe(false)

    await wrapper.get('button.run-settings').trigger('click')
    expect(wrapper.findComponent(RunSettingsDialog).exists()).toBe(true)
    wrapper.unmount()
  })

  it('opens the share dialog', async () => {
    const { wrapper, pinia } = await mountHome()
    await useAuthStore(pinia).init()
    useAuthStore(pinia).user = { uid: 'me', name: 'Roy', email: 'roy@example.com', photo: null }

    await wrapper.get('button.share-run').trigger('click')
    expect(wrapper.findComponent(ShareDialog).exists()).toBe(true)
    wrapper.unmount()
  })

  it('asks to sign in when opening a shared-run link signed out', async () => {
    window.history.replaceState(null, '', `/run/${'B'.repeat(20)}`)
    const { wrapper } = await mountHome()
    await flushPromises()

    expect(wrapper.findComponent(SignInDialog).exists()).toBe(true)
    expect(wrapper.findComponent(ShareDialog).exists()).toBe(false)

    // Viewing as a guest closes the dialog to show the run.
    await wrapper.get('dialog button.close').trigger('click')
    expect(wrapper.findComponent(SignInDialog).exists()).toBe(false)
    wrapper.unmount()
    window.history.replaceState(null, '', '/')
  })

  it('gives guests the same sign-in prompt everywhere, which closes once signed in', async () => {
    const { wrapper, pinia } = await mountHome()
    const share = useShareStore(pinia)
    share.shareId = 'A'.repeat(20)
    share.status = 'live'
    await flushPromises()

    for (const button of ['.guest-notice .sign-in', 'button.share-run']) {
      await wrapper.get(button).trigger('click')
      expect(wrapper.findComponent(SignInDialog).exists()).toBe(true)
      expect(wrapper.findComponent(ShareDialog).exists()).toBe(false)
      await wrapper.get('dialog button.close').trigger('click')
      expect(wrapper.findComponent(SignInDialog).exists()).toBe(false)
    }

    await wrapper.get('button.share-run').trigger('click')
    await flushPromises()
    useAuthStore(pinia).user = { uid: 'me', name: 'Roy', email: 'roy@example.com', photo: null }
    await flushPromises()
    expect(wrapper.findComponent(SignInDialog).exists()).toBe(false)
    expect(wrapper.findComponent(ShareDialog).exists()).toBe(false)
    wrapper.unmount()
  })

  it('is read-only for a guest viewing a shared run', async () => {
    const { wrapper, pinia } = await mountHome()
    const share = useShareStore(pinia)
    share.shareId = 'A'.repeat(20)
    share.status = 'live'
    await flushPromises()

    expect(wrapper.find('.sync-problem').exists()).toBe(false)
    expect(wrapper.get('.guest-notice').text()).toContain('Sign in to edit')
    expect(wrapper.find('button.run-settings').exists()).toBe(false)
    expect(wrapper.find('button.add-attempt').exists()).toBe(false)
    expect(wrapper.findAll('.rows .row button.add')).toHaveLength(0)
    expect(wrapper.get('.cap-row').attributes('role')).toBeUndefined()

    useAuthStore(pinia).user = { uid: 'me', name: 'Roy', email: 'roy@example.com', photo: null }
    await flushPromises()
    expect(wrapper.find('.guest-notice').exists()).toBe(false)
    expect(wrapper.find('button.run-settings').exists()).toBe(true)
    expect(wrapper.findAll('.rows .row button.add').length).toBeGreaterThan(0)
    wrapper.unmount()
  })

  it("tells someone signed in but not invited that they're watching as a guest", async () => {
    const { wrapper, pinia } = await mountHome()
    const share = useShareStore(pinia)
    useAuthStore(pinia).user = { uid: 'me', name: 'Roy', email: 'roy@example.com', photo: null }
    share.shareId = 'A'.repeat(20)
    share.status = 'live'
    share.loaded = true
    share.members = [{ uid: 'sam', name: 'Sam', email: 'sam@example.com' }]
    await flushPromises()

    const notice = wrapper.get('.not-invited-notice')
    expect(notice.text()).toContain("You're not a player in this run.")
    expect(notice.text()).toContain("ask the run's owner to invite roy@example.com")
    expect(wrapper.find('button.run-settings').exists()).toBe(false)

    await notice.get('button.dismiss').trigger('click')
    expect(wrapper.find('.not-invited-notice').exists()).toBe(false)
    expect(wrapper.get('.guest-notice').text()).toBe(
      'Watching as a guest. Only invited players can edit.',
    )

    // Invited and joined: editing unlocks.
    share.members = [...share.members, { uid: 'me', name: 'Roy', email: 'roy@example.com' }]
    await flushPromises()
    expect(wrapper.find('.guest-notice').exists()).toBe(false)
    expect(wrapper.find('button.run-settings').exists()).toBe(true)
    wrapper.unmount()
  })

  it('shows when a shared run is not saving, and refused-edit notices', async () => {
    const { wrapper, pinia } = await mountHome()
    const share = useShareStore(pinia)
    useAuthStore(pinia).user = { uid: 'me', name: 'Roy', email: 'roy@example.com', photo: null }

    share.shareId = 'A'.repeat(20)
    share.unsaved = 2
    for (const status of ['connecting', 'live'] as const) {
      share.status = status
      await flushPromises()
      expect(wrapper.find('.sync-problem').exists()).toBe(false)
    }
    share.status = 'offline'
    await flushPromises()
    expect(wrapper.get('.sync-problem').text()).toBe('Offline · 2 unsaved')
    share.status = 'error'
    share.error = 'Lost connection'
    await flushPromises()
    expect(wrapper.get('.sync-problem').text()).toBe('Not connected')
    expect(wrapper.get('.sync-problem').attributes('title')).toBe('Lost connection')
    await wrapper.get('.sync-problem').trigger('click')
    expect(wrapper.findComponent(ShareDialog).exists()).toBe(true)

    share.conflicts = ['Route 4 (Run 1)']
    await flushPromises()
    expect(wrapper.get('.conflict-notice').text()).toContain('Route 4 (Run 1)')
    await wrapper.get('.conflict-notice .dismiss').trigger('click')
    expect(wrapper.find('.conflict-notice').exists()).toBe(false)
    wrapper.unmount()
  })

  it('opens team suggestions from the people button', async () => {
    const { wrapper } = await mountHome()
    expect(wrapper.findComponent(TeamSuggestDialog).exists()).toBe(false)

    await wrapper.get('button.suggest-team').trigger('click')
    expect(wrapper.findComponent(TeamSuggestDialog).exists()).toBe(true)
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
    expect(wrapper.findAll('aside.party-strip').map((s) => s.get('.strip-name').text())).toEqual([
      'Roy',
      'Sam',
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

    const partySize = () => wrapper.findAll('aside.party-strip.left .slot.filled').length
    const tabs = () =>
      wrapper.findAll('[role="tab"]').map((t) => [t.text(), t.attributes('aria-selected')])
    expect(tabs()).toEqual([['Run 1', 'true']])
    expect(wrapper.get('[role="tabpanel"]').attributes('aria-labelledby')).toBe('attempt-tab-run-1')
    expect(partySize()).toBe(1)

    await wrapper.get('button.add-attempt').trigger('click')
    expect(tabs()).toEqual([
      ['Run 1', 'false'],
      ['Run 2', 'true'],
    ])
    // Fresh attempt: nothing logged, empty party.
    expect(wrapper.findAll('.rows .row button.add').length).toBe(5)
    expect(partySize()).toBe(0)

    // Back to Run 1: its encounter is still there.
    await wrapper.findAll('[role="tab"]')[0]!.trigger('click')
    expect(partySize()).toBe(1)
    expect(wrapper.findAll('.rows .row button.add').length).toBe(4)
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
    const { wrapper } = await mountRunPage()

    expect(wrapper.text()).toContain('network down')
    expect(wrapper.findAll('button').some((b) => b.text() === 'Retry')).toBe(true)
  })
})
