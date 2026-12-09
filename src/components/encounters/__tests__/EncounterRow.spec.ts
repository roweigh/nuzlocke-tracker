import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia, type Pinia } from 'pinia'
import EncounterRow from '../EncounterRow.vue'
import EncounterDialog from '../dialog/EncounterDialog.vue'
import PokemonDialog from '../dialog/PokemonDialog.vue'
import FaintedByDialog from '../dialog/FaintedByDialog.vue'
import CulpritGifDialog from '../dialog/CulpritGifDialog.vue'
import { PARTY_LIMIT, useEncountersStore } from '@/stores/encounters'
import { useSettingsStore } from '@/stores/settings'
import { useShareStore } from '@/stores/share'
import { mdiPackageVariant, mdiSkull } from '@mdi/js'

const TYPES: Record<number, { name: string; id: number }[]> = {
  504: [{ name: 'normal', id: 1 }],
  509: [{ name: 'dark', id: 17 }],
}

vi.mock('@/api/pokeapi', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/api/pokeapi')>()
  return {
    ...actual,
    listSpecies: vi.fn<typeof actual.listSpecies>().mockResolvedValue([]),
    getLocationSpecies: vi.fn<typeof actual.getLocationSpecies>().mockResolvedValue([]),
    getPokemonTypes: vi
      .fn<typeof actual.getPokemonTypes>()
      .mockImplementation((id) => Promise.resolve(TYPES[id] ?? [])),
  }
})

let pinia: Pinia

/** Clicks Kill and answers "Who fainted?" (soul link). */
async function kill(w: ReturnType<typeof mount>, who: 0 | 1 | 'shared' = 'shared') {
  await w.get('.qa.fainted').trigger('click')
  w.getComponent(FaintedByDialog).vm.$emit('pick', who)
  await w.vm.$nextTick()
  // Dismiss the joke GIF that follows (none for a shared responsibility).
  const gif = w.findComponent(CulpritGifDialog)
  if (gif.exists()) {
    gif.vm.$emit('close')
    await w.vm.$nextTick()
  }
}

beforeEach(() => {
  localStorage.clear()
  pinia = createPinia()
  setActivePinia(pinia)
})

const mountRow = () =>
  mount(EncounterRow, {
    props: { index: 2, name: 'Route 19', slug: 'unova-route-19' },
    global: { plugins: [pinia] },
  })

describe('EncounterRow without an encounter', () => {
  it('shows an add button instead of being expandable', () => {
    const wrapper = mountRow()

    expect(wrapper.text()).toContain('Route 19')
    expect(wrapper.find('[aria-expanded]').exists()).toBe(false)
    expect(wrapper.find('.panel').exists()).toBe(false)
    expect(wrapper.get('button.add').attributes('aria-label')).toBe('Add encounter at Route 19')
  })

  it('centres the name in a soul link, starts the row with it when solo', async () => {
    const wrapper = mountRow()
    expect(wrapper.get('.header').classes()).not.toContain('start')

    useSettingsStore().soulLink = false
    await flushPromises()
    expect(wrapper.get('.header').classes()).toContain('start')
  })

  it('opens the encounter dialog from the plus button', async () => {
    const wrapper = mountRow()
    expect(wrapper.findComponent(EncounterDialog).exists()).toBe(false)

    await wrapper.get('button.add').trigger('click')

    expect(wrapper.findComponent(EncounterDialog).props('locationSlug')).toBe('unova-route-19')
  })

  it('saves the encounter the dialog emits', async () => {
    const wrapper = mountRow()
    await wrapper.get('button.add').trigger('click')

    wrapper.findComponent(EncounterDialog).vm.$emit('save', {
      status: 'caught',
      players: [
        { species: 'patrat', speciesId: 504 },
        { species: 'purrloin', speciesId: 509 },
      ],
    })
    await wrapper.vm.$nextTick()

    expect(useEncountersStore().get('unova-route-19')?.players[1]?.species).toBe('purrloin')
    expect(wrapper.findComponent(EncounterDialog).exists()).toBe(false)
    // Caught with no placement counts as boxed: only "Add to party" is offered.
    expect(wrapper.find('.qa.box').exists()).toBe(false)
    expect(wrapper.find('.qa.party').exists()).toBe(true)
  })
})

describe('EncounterRow quick actions', () => {
  const caughtPair = (placement: 'party' | 'box') => ({
    status: 'caught' as const,
    placement,
    players: [
      { species: 'patrat', speciesId: 504 },
      { species: 'purrloin', speciesId: 509 },
    ] as [{ species: string; speciesId: number }, { species: string; speciesId: number }],
  })
  const pressed = (w: ReturnType<typeof mountRow>) =>
    w.findAll('.qa[aria-pressed="true"]').map((b) => b.attributes('aria-label'))
  const labels = (w: ReturnType<typeof mountRow>) =>
    w.findAll('.quick-actions button').map((b) => b.attributes('aria-label'))

  it('puts [kill][party][box][clear] between the pair, not in the header', async () => {
    useEncountersStore().save('unova-route-19', caughtPair('box'))
    const wrapper = mountRow()
    const header = wrapper.get('.header')

    // Header: [ · ] [name, centred] [sprites · toggle]
    expect([...header.element.children].map((el) => el.className.split(' ')[0])).toEqual([
      'side-left',
      'name',
      'side-right',
    ])
    expect(header.get('.name').text()).toBe('Route 19')
    const right = header.get('.side-right')
    expect([...right.element.children].map((el) => el.className.split(' ')[0])).toEqual([
      'sprites',
      'spacer',
      'toggle',
    ])
    expect(header.findAll('.sprites img')).toHaveLength(2)
    expect(header.find('.quick-actions').exists()).toBe(false)
    expect(header.findAll('button').map((b) => b.classes()[0])).toEqual(['toggle'])

    const panel = wrapper.get('.panel')
    // Boxed: Box and Party are mutually exclusive, so only "Add to party" is shown.
    const buttons = panel.findAll('.pair-layout > .quick-actions button')
    expect(buttons.map((b) => b.attributes('aria-label'))).toEqual([
      'Kill',
      'Add to party',
      'Clear encounter',
    ])
    expect(buttons.map((b) => b.attributes('title'))).toEqual([
      'Kill',
      'Add to party',
      'Clear encounter',
    ])
    expect(buttons.every((b) => b.find('svg path').exists())).toBe(true)
    expect(header.get('button.toggle').attributes('aria-expanded')).toBe('true')
    // No more status / placement badges or summary text in the header.
    expect(header.find('.badge').exists()).toBe(false)
    expect(pressed(wrapper)).toEqual([])

    // Collapsing the row hides them.
    await header.get('button.toggle').trigger('click')
    expect(wrapper.find('.quick-actions').exists()).toBe(false)
  })

  it('kills, boxes and parties the pair', async () => {
    const store = useEncountersStore()
    store.save('unova-route-19', caughtPair('box'))
    const wrapper = mountRow()

    expect(labels(wrapper)).toEqual(['Kill', 'Add to party', 'Clear encounter'])
    await wrapper.get('.qa.party').trigger('click')
    expect(store.get('unova-route-19')).toMatchObject({ status: 'caught', placement: 'party' })
    expect(store.get('unova-route-19')?.partySince).toBeDefined()
    // In the party: only "Add to box" is offered.
    expect(labels(wrapper)).toEqual(['Kill', 'Add to box', 'Clear encounter'])

    await kill(wrapper)
    expect(store.get('unova-route-19')?.status).toBe('fainted')
    expect(store.get('unova-route-19')?.placement).toBeUndefined()
    expect(store.partyCount).toBe(0)
    // Dead: both revive options, with Kill pressed.
    expect(labels(wrapper)).toEqual(['Kill', 'Add to party', 'Add to box', 'Clear encounter'])
    expect(pressed(wrapper)).toEqual(['Kill'])

    // Revive into the box.
    await wrapper.get('.qa.box').trigger('click')
    expect(store.get('unova-route-19')).toMatchObject({ status: 'caught', placement: 'box' })
    expect(labels(wrapper)).toEqual(['Kill', 'Add to party', 'Clear encounter'])
    expect(pressed(wrapper)).toEqual([])
  })

  it('grays out both sprites, everywhere in the row, while the pair is dead', async () => {
    useEncountersStore().save('unova-route-19', caughtPair('box'))
    const wrapper = mountRow()
    const deadFlags = () =>
      wrapper.findAll('.pokemon-sprite').map((s) => s.classes().includes('dead'))

    expect(deadFlags()).toEqual([false, false, false, false]) // 2 header + 2 panel

    await kill(wrapper)
    expect(deadFlags()).toEqual([true, true, true, true])

    // Reviving restores the colour.
    await wrapper.get('.qa.box').trigger('click')
    expect(deadFlags()).toEqual([false, false, false, false])
    await kill(wrapper)
    await wrapper.get('.qa.party').trigger('click')
    expect(deadFlags()).toEqual([false, false, false, false])
  })

  it('lets Kill re-pick the culprit on a dead pair', async () => {
    useEncountersStore().save('unova-route-19', caughtPair('box'))
    const wrapper = mountRow()
    const overlays = () =>
      wrapper.findAll('button.mon-sprite').map((b) => b.find('.culprit-overlay').exists())
    await kill(wrapper, 0)

    expect(labels(wrapper)).toEqual(['Kill', 'Add to party', 'Add to box', 'Clear encounter'])
    const killBtn = wrapper.get('.qa.fainted')
    expect(killBtn.attributes('disabled')).toBeUndefined()
    expect(killBtn.attributes('aria-pressed')).toBe('true')
    expect(overlays()).toEqual([true, false])

    // Changed our minds: it was player 2.
    await kill(wrapper, 1)
    const saved = useEncountersStore().get('unova-route-19')
    expect(saved?.status).toBe('fainted')
    expect(saved?.faintedBy).toBe(1)
    expect(overlays()).toEqual([false, true])
  })

  it('grays the panel sprites of a missed pair and hides the header sprites', () => {
    useEncountersStore().save('unova-route-19', { ...caughtPair('box'), status: 'missed' })
    const wrapper = mountRow()

    expect(wrapper.find('.header .sprites').exists()).toBe(false)
    const panelSprites = wrapper.findAll('.panel .pokemon-sprite')
    expect(panelSprites).toHaveLength(2)
    expect(panelSprites.every((s) => s.classes().includes('dead'))).toBe(true)
    expect(wrapper.find('.culprit-overlay').exists()).toBe(false)
  })

  it('disables Add to party when the party is full', () => {
    const store = useEncountersStore()
    for (let i = 0; i < PARTY_LIMIT; i++) store.save(`slot-${i}`, caughtPair('party'))
    store.save('unova-route-19', caughtPair('box'))
    const wrapper = mountRow()

    const party = wrapper.get('.qa.party')
    expect(party.attributes('disabled')).toBeDefined()
    expect(party.attributes('title')).toBe('Party is full (6/6)')
  })

  it('offers only Add to box for a pair already in a full party', () => {
    const store = useEncountersStore()
    for (let i = 0; i < PARTY_LIMIT - 1; i++) store.save(`slot-${i}`, caughtPair('party'))
    store.save('unova-route-19', caughtPair('party'))
    const wrapper = mountRow()

    expect(wrapper.find('.qa.party').exists()).toBe(false)
    expect(wrapper.get('.qa.box').attributes('disabled')).toBeUndefined()
  })

  it('uses the package-variant icon for Add to box', () => {
    useEncountersStore().save('unova-route-19', caughtPair('party'))
    const wrapper = mountRow()

    expect(wrapper.get('.qa.box svg path').attributes('d')).toBe(mdiPackageVariant)
  })

  it('disables the state buttons for a pair with a blank side', () => {
    useEncountersStore().save('unova-route-19', {
      status: 'missed',
      players: [{ species: 'patrat', speciesId: 504 }, null],
    })
    const wrapper = mountRow()

    for (const cls of ['fainted', 'box', 'party']) {
      expect(wrapper.get(`.qa.${cls}`).attributes('disabled')).toBeDefined()
    }
    expect(pressed(wrapper)).toEqual([])
    expect(wrapper.get('.qa.clear').attributes('disabled')).toBeUndefined()
  })

  it('clears the encounter, back to the add button', async () => {
    useEncountersStore().save('unova-route-19', caughtPair('party'))
    const wrapper = mountRow()

    await wrapper.get('.qa.clear').trigger('click')

    expect(useEncountersStore().get('unova-route-19')).toBeUndefined()
    expect(wrapper.find('.quick-actions').exists()).toBe(false)
    expect(wrapper.find('button.add').exists()).toBe(true)
  })

  it('allows Add to party even when it breaks the dupe-type clause', async () => {
    const store = useEncountersStore()
    store.save('unova-route-20', {
      nickname: 'Fishy',
      status: 'caught',
      placement: 'party',
      players: [
        { species: 'basculin', speciesId: 550, primaryType: 'water' },
        { species: 'mr-mime', speciesId: 122, primaryType: 'psychic' },
      ],
    })
    store.save('unova-route-19', {
      status: 'caught',
      placement: 'box',
      players: [
        { species: 'patrat', speciesId: 504, primaryType: 'normal' },
        { species: 'basculin', speciesId: 550, primaryType: 'water' },
      ],
    })
    const wrapper = mountRow()

    const party = wrapper.get('.qa.party')
    expect(party.attributes('disabled')).toBeUndefined()

    await party.trigger('click')
    expect(store.get('unova-route-19')?.placement).toBe('party')
    // The clash is flagged in the party strips, not on the row.
    expect(wrapper.text()).not.toContain('Duplicate')
  })
})

describe('EncounterRow "Who fainted?"', () => {
  const pair = {
    nickname: 'Twin',
    status: 'caught' as const,
    placement: 'party' as const,
    players: [
      { species: 'patrat', speciesId: 504 },
      { species: 'purrloin', speciesId: 509 },
    ] as [{ species: string; speciesId: number }, { species: string; speciesId: number }],
  }
  const badges = (w: ReturnType<typeof mountRow>) =>
    w.findAll('button.mon-sprite').map((b) => b.find('.culprit-overlay').exists())
  const headerOverlays = (w: ReturnType<typeof mountRow>) =>
    w.findAll('.header .mini-sprite').map((m) => m.find('.culprit-overlay').exists())

  it('uses mdi-skull for the Kill button', () => {
    const wrapper = mountRow()
    expect(wrapper.get('.qa.fainted svg path').attributes('d')).toBe(mdiSkull)
  })

  beforeEach(() => {
    useEncountersStore().save('unova-route-19', pair)
  })

  it('asks on Kill, and marks only the one that fainted', async () => {
    const wrapper = mountRow()
    const store = useEncountersStore()

    await wrapper.get('.qa.fainted').trigger('click')
    expect(wrapper.findComponent(FaintedByDialog).exists()).toBe(true)
    expect(store.get('unova-route-19')?.status).toBe('caught') // not yet

    wrapper.getComponent(FaintedByDialog).vm.$emit('pick', 1)
    await wrapper.vm.$nextTick()

    expect(store.get('unova-route-19')).toMatchObject({ status: 'fainted', faintedBy: 1 })
    expect(wrapper.findComponent(FaintedByDialog).exists()).toBe(false)

    // Then the joke GIF, closed with OK.
    const gif = wrapper.getComponent(CulpritGifDialog)
    expect(gif.props('faintedBy')).toBe(1)
    gif.vm.$emit('close')
    await wrapper.vm.$nextTick()
    expect(wrapper.findComponent(CulpritGifDialog).exists()).toBe(false)
    expect(badges(wrapper)).toEqual([false, true])
    expect(wrapper.get('.panel .culprit-overlay').attributes('title')).toBe('Fainted in battle')
    // Only the panel sprite: the row header's small sprites stay unmarked.
    expect(headerOverlays(wrapper)).toEqual([false, false])
  })

  it('puts the badge on neither for a shared responsibility', async () => {
    const wrapper = mountRow()
    await wrapper.get('.qa.fainted').trigger('click')
    wrapper.getComponent(FaintedByDialog).vm.$emit('pick', 'shared')
    await wrapper.vm.$nextTick()

    expect(useEncountersStore().get('unova-route-19')?.faintedBy).toBe('shared')
    // No joke GIF for a shared responsibility.
    expect(wrapper.findComponent(CulpritGifDialog).exists()).toBe(false)
    expect(badges(wrapper)).toEqual([false, false])
    expect(headerOverlays(wrapper)).toEqual([false, false])
  })

  it('kills nothing if the prompt is cancelled', async () => {
    const wrapper = mountRow()
    await wrapper.get('.qa.fainted').trigger('click')
    wrapper.getComponent(FaintedByDialog).vm.$emit('close')
    await wrapper.vm.$nextTick()

    expect(useEncountersStore().get('unova-route-19')?.status).toBe('caught')
    expect(wrapper.findComponent(FaintedByDialog).exists()).toBe(false)
    expect(wrapper.findComponent(CulpritGifDialog).exists()).toBe(false)
  })

  it('clears the culprit when the pair is revived', async () => {
    const wrapper = mountRow()
    await kill(wrapper, 0)
    await wrapper.get('.qa.box').trigger('click')

    expect(useEncountersStore().get('unova-route-19')?.faintedBy).toBeUndefined()
    expect(badges(wrapper)).toEqual([false, false])
  })

  it('asks when the encounter dialog saves a new pair as Fainted', async () => {
    const store = useEncountersStore()
    store.remove('unova-route-19')
    const wrapper = mountRow()
    await wrapper.get('button.add').trigger('click')

    const { placement: _p, ...rest } = pair
    const fainted = { ...rest, status: 'fainted' as const }
    wrapper.getComponent(EncounterDialog).vm.$emit('save', fainted)
    await wrapper.vm.$nextTick()

    // Not saved yet; the encounter dialog stays open under the prompt.
    expect(store.get('unova-route-19')).toBeUndefined()
    expect(wrapper.findComponent(EncounterDialog).exists()).toBe(true)
    expect(wrapper.findComponent(FaintedByDialog).exists()).toBe(true)

    // Cancel goes back to the encounter dialog without saving.
    wrapper.getComponent(FaintedByDialog).vm.$emit('close')
    await wrapper.vm.$nextTick()
    expect(wrapper.findComponent(EncounterDialog).exists()).toBe(true)
    expect(store.get('unova-route-19')).toBeUndefined()

    // Save again and answer.
    wrapper.getComponent(EncounterDialog).vm.$emit('save', fainted)
    await wrapper.vm.$nextTick()
    wrapper.getComponent(FaintedByDialog).vm.$emit('pick', 0)
    await wrapper.vm.$nextTick()

    expect(store.get('unova-route-19')).toMatchObject({ status: 'fainted', faintedBy: 0 })
    expect(wrapper.getComponent(CulpritGifDialog).props('faintedBy')).toBe(0)
    expect(wrapper.findComponent(EncounterDialog).exists()).toBe(false)
    expect(badges(wrapper)).toEqual([true, false])
  })

  it('does not ask without soul link', async () => {
    useSettingsStore().soulLink = false
    const wrapper = mountRow()
    await wrapper.get('.qa.fainted').trigger('click')

    expect(wrapper.findComponent(FaintedByDialog).exists()).toBe(false)
    expect(wrapper.findComponent(CulpritGifDialog).exists()).toBe(false)
    expect(useEncountersStore().get('unova-route-19')?.status).toBe('fainted')
  })
})

describe('EncounterRow without soul link', () => {
  beforeEach(() => {
    useSettingsStore().soulLink = false
    useEncountersStore().save('unova-route-19', {
      status: 'caught',
      placement: 'box',
      players: [{ species: 'patrat', speciesId: 504 }, null],
    })
  })

  it("shows only player 1's Pokémon, with working quick actions", async () => {
    const wrapper = mountRow()

    expect(wrapper.get('.header').findAll('.sprites img')).toHaveLength(1)
    expect(wrapper.find('.header .no-sprite').exists()).toBe(false)
    expect(wrapper.get('.pair-layout').classes()).toContain('solo')
    expect(wrapper.findAll('button.mon-sprite')).toHaveLength(1)
    expect(wrapper.find('[data-player="1"]').exists()).toBe(false)
    expect(wrapper.findAll('button.nickname').map((n) => n.text())).toEqual(['No nickname'])

    const party = wrapper.get('.qa.party')
    expect(party.attributes('disabled')).toBeUndefined()
    await party.trigger('click')
    expect(useEncountersStore().get('unova-route-19')?.placement).toBe('party')
  })
})

describe('EncounterRow with an encounter', () => {
  beforeEach(() => {
    useSettingsStore().playerNames = ['Roy', 'Sam']
    useEncountersStore().save('unova-route-19', {
      nickname: 'Pat',
      status: 'fainted',
      players: [
        { species: 'patrat', speciesId: 504, level: 4 },
        { species: 'purrloin', speciesId: 509, nature: 'Timid' },
      ],
    })
  })

  it('shows the pair summary and details, expanded by default', async () => {
    const wrapper = mountRow()
    await flushPromises() // types
    const header = wrapper.get('.header')

    expect(header.findAll('.sprites img')).toHaveLength(2)
    expect(wrapper.get('.panel .qa.fainted').attributes('aria-pressed')).toBe('true')
    expect(header.get('button.toggle').attributes('aria-expanded')).toBe('true')
    expect(wrapper.find('button.add').exists()).toBe(false)

    // Mirrored layout: [P1 sprite][P1 info] [P2 info][P2 sprite]
    const panel = wrapper.get('.panel .pair-layout')
    const sprites = panel.findAll('button.mon-sprite')
    expect(sprites).toHaveLength(2)
    expect(sprites.map((b) => b.attributes('aria-label'))).toEqual([
      "Edit Roy's Pokémon",
      "Edit Sam's Pokémon",
    ])
    expect(panel.findAll('.mon-sprite img')).toHaveLength(2)

    // Nickname, Species, Type, Level, Nature stacked, with placeholders when not given.
    const lines = (i: 0 | 1) => panel.get(`[data-player="${i}"]`).element.children
    const p1 = panel.get('[data-player="0"]')
    expect([...lines(0)].map((el) => el.className.split(' ')[0])).toEqual([
      'nickname',
      'species',
      'types',
      'level',
      'nature',
    ])
    expect(p1.get('.species').text()).toBe('Patrat')
    expect(p1.findAll('.type').map((t) => t.text())).toEqual(['Normal'])
    expect(p1.get('.level').text()).toBe('Lv 4')
    expect(p1.get('.nature').text()).toBe('No nature')
    expect(p1.get('.nature').classes()).toContain('placeholder')

    const p2 = panel.get('[data-player="1"]')
    expect(p2.get('.species').text()).toBe('Purrloin')
    expect(p2.findAll('.type').map((t) => t.text())).toEqual(['Dark'])
    expect(p2.get('.level').text()).toBe('No level')
    expect(p2.get('.level').classes()).toContain('placeholder')
    expect(p2.get('.nature').text()).toBe('Timid')

    // Each side has the pair's nickname, with no label (and no player names).
    expect(panel.findAll('.nickname').map((n) => n.text())).toEqual(['Pat', 'Pat'])
    expect(panel.text()).not.toContain('Roy')
  })

  it('has placeholders for a missing nickname and a blank side', () => {
    useEncountersStore().save('unova-route-19', {
      status: 'missed',
      players: [{ species: 'patrat', speciesId: 504 }, null],
    })
    const wrapper = mountRow()

    expect(wrapper.find('.header .sprites').exists()).toBe(false) // missed: nothing caught

    const panel = wrapper.get('.panel .pair-layout')
    expect(panel.get('[data-player="0"] .nickname').text()).toBe('No nickname')
    expect(panel.get('[data-player="0"] .nickname').classes()).toContain('placeholder')
    const blank = panel.get('[data-player="1"]')
    expect(blank.get('.species').text()).toBe('No Pokémon')
    expect(blank.find('.nickname').exists()).toBe(false)
    expect(blank.find('.level').exists()).toBe(false)
    expect(panel.findAll('.mon-sprite img')).toHaveLength(1)
  })

  describe('per-Pokémon editor', () => {
    it("opens for the clicked sprite's Pokémon", async () => {
      const wrapper = mountRow()
      expect(wrapper.findComponent(PokemonDialog).exists()).toBe(false)

      await wrapper.findAll('button.mon-sprite')[1]!.trigger('click')

      const dialog = wrapper.getComponent(PokemonDialog)
      expect(dialog.props('player')).toBe('Sam')
      expect(dialog.props('initial')).toMatchObject({ species: 'purrloin', nature: 'Timid' })
    })

    it('saves that side and the nickname, keeping the rest of the pair', async () => {
      const store = useEncountersStore()
      store.save('unova-route-19', {
        nickname: 'Pat',
        status: 'caught',
        placement: 'party',
        players: [
          { species: 'patrat', speciesId: 504, level: 4 },
          { species: 'purrloin', speciesId: 509 },
        ],
      })
      const since = store.get('unova-route-19')?.partySince
      const wrapper = mountRow()
      await wrapper.findAll('button.mon-sprite')[1]!.trigger('click')

      const dialog = wrapper.getComponent(PokemonDialog)
      expect(dialog.props('nickname')).toBe('Pat')
      const liepard = {
        species: 'liepard',
        speciesId: 510,
        level: 20,
        nature: 'Jolly',
        primaryType: 'dark',
      }
      dialog.vm.$emit('save', liepard, 'Twin')
      await wrapper.vm.$nextTick()

      expect(store.get('unova-route-19')).toEqual({
        nickname: 'Twin',
        status: 'caught',
        placement: 'party',
        partySince: since,
        players: [
          { species: 'patrat', speciesId: 504, level: 4 },
          { species: 'liepard', speciesId: 510, level: 20, nature: 'Jolly', primaryType: 'dark' },
        ],
      })
      expect(wrapper.findComponent(PokemonDialog).exists()).toBe(false)
      expect(wrapper.get('[data-player="1"] .species').text()).toBe('Liepard')
    })

    it('opens with no Pokémon for a blank side', async () => {
      useEncountersStore().save('unova-route-19', {
        status: 'missed',
        players: [{ species: 'patrat', speciesId: 504 }, null],
      })
      const wrapper = mountRow()
      await wrapper.findAll('button.mon-sprite')[1]!.trigger('click')

      expect(wrapper.getComponent(PokemonDialog).props('initial')).toBeNull()
    })

    it('closes without saving on close', async () => {
      const wrapper = mountRow()
      await wrapper.findAll('button.mon-sprite')[0]!.trigger('click')
      wrapper.getComponent(PokemonDialog).vm.$emit('close')
      await wrapper.vm.$nextTick()

      expect(wrapper.findComponent(PokemonDialog).exists()).toBe(false)
      expect(useEncountersStore().get('unova-route-19')?.players[0]?.level).toBe(4)
    })
  })

  describe('inline nickname editing', () => {
    const startEditing = async (w: ReturnType<typeof mountRow>, side: 0 | 1 = 0) => {
      await w.get(`[data-player="${side}"] button.nickname`).trigger('click')
      return w.get(`[data-player="${side}"] input.nickname-input`)
    }
    const names = (w: ReturnType<typeof mountRow>) =>
      w.findAll('button.nickname').map((n) => n.text())

    it.each([0, 1] as const)('renames both from side %i, on Enter', async (side) => {
      const wrapper = mountRow()
      const input = await startEditing(wrapper, side)
      expect((input.element as HTMLInputElement).value).toBe('Pat')

      await input.setValue('  Twin ')
      await input.trigger('keydown', { key: 'Enter' })

      expect(useEncountersStore().get('unova-route-19')?.nickname).toBe('Twin')
      expect(wrapper.find('input.nickname-input').exists()).toBe(false)
      expect(names(wrapper)).toEqual(['Twin', 'Twin'])
    })

    it('cancels on Escape', async () => {
      const wrapper = mountRow()
      const input = await startEditing(wrapper)
      await input.setValue('Nope')
      await input.trigger('keydown', { key: 'Escape' })

      expect(useEncountersStore().get('unova-route-19')?.nickname).toBe('Pat')
      expect(names(wrapper)).toEqual(['Pat', 'Pat'])
    })

    it('clears the nickname when emptied', async () => {
      const wrapper = mountRow()
      const input = await startEditing(wrapper)
      await input.setValue('')
      await input.trigger('blur')

      expect(useEncountersStore().get('unova-route-19')?.nickname).toBeUndefined()
      expect(names(wrapper)).toEqual(['No nickname', 'No nickname'])
    })

    it('keeps a party pair in its slot when renamed', async () => {
      const store = useEncountersStore()
      store.save('unova-route-19', {
        nickname: 'Pat',
        status: 'caught',
        placement: 'party',
        players: [
          { species: 'patrat', speciesId: 504 },
          { species: 'purrloin', speciesId: 509 },
        ],
      })
      const since = store.get('unova-route-19')?.partySince
      const wrapper = mountRow()
      const input = await startEditing(wrapper)
      await input.setValue('Twin')
      await input.trigger('keydown', { key: 'Enter' })

      expect(store.get('unova-route-19')?.nickname).toBe('Twin')
      expect(store.get('unova-route-19')?.partySince).toBe(since)
    })
  })

  it('toggles the details from the chevron or blank header space', async () => {
    const wrapper = mountRow()
    const toggle = wrapper.get('button.toggle')

    await toggle.trigger('click')
    expect(toggle.attributes('aria-expanded')).toBe('false')
    expect(toggle.attributes('aria-label')).toBe('Show details')
    expect(wrapper.find('.panel').exists()).toBe(false)

    await wrapper.get('.header .name').trigger('click')
    expect(wrapper.find('.panel').exists()).toBe(true)
    expect(toggle.attributes('aria-label')).toBe('Hide details')
  })

  it('does not toggle when a quick action is clicked', async () => {
    const wrapper = mountRow()
    await wrapper.get('.qa.box').trigger('click')
    expect(wrapper.find('.panel').exists()).toBe(true)
  })

  it('has no Edit button in the panel (sprites and nickname are edited in place)', () => {
    const wrapper = mountRow()
    expect(wrapper.find('.panel .actions').exists()).toBe(false)
    expect(wrapper.findAll('.panel button').some((b) => b.text() === 'Edit')).toBe(false)
  })

  it('uses the shiny sprite in the panel, and plain menu icons in the header', () => {
    useEncountersStore().save('unova-route-19', {
      status: 'caught',
      players: [
        { species: 'patrat', speciesId: 504, shiny: true },
        { species: 'purrloin', speciesId: 509 },
      ],
    })
    const wrapper = mountRow()

    const srcs = (sel: string) => wrapper.findAll(sel).map((i) => i.attributes('src'))
    expect(srcs('.header .sprites img')).toEqual([
      expect.stringContaining('/icons/504.png'),
      expect.stringContaining('/icons/509.png'),
    ])
    expect(wrapper.find('.header .shiny-mark').exists()).toBe(false)
    expect(srcs('.panel .mon-sprite img')[0]).toContain('/pokemon/shiny/504.png')

    // Yellow four-point star on the shiny panel sprite only.
    const panelSprites = wrapper.findAll('.panel button.mon-sprite')
    expect(panelSprites[0]!.get('.shiny-star').attributes('title')).toBe('Shiny')
    expect(panelSprites[0]!.find('.shiny-star svg path').exists()).toBe(true)
    expect(panelSprites[1]!.find('.shiny-star').exists()).toBe(false)
    // Neither side shows the blank-side dash (only a missing Pokémon does).
    expect(panelSprites.map((b) => b.find('.no-mon').exists())).toEqual([false, false])
    expect(wrapper.find('.header .shiny-star').exists()).toBe(false)
  })
})

describe('EncounterRow for a guest (viewing a shared run signed out)', () => {
  it('shows the encounter but nothing to change it with', async () => {
    useEncountersStore().save('unova-route-19', {
      nickname: 'Twin',
      status: 'caught',
      placement: 'party',
      players: [
        { species: 'patrat', speciesId: 504 },
        { species: 'purrloin', speciesId: 509 },
      ],
    })
    useShareStore().shareId = 'A'.repeat(20) // shared, nobody signed in
    const wrapper = mountRow() // an encounter starts expanded

    expect(wrapper.find('.quick-actions').exists()).toBe(false)
    expect(wrapper.get('.nickname').element.tagName).toBe('SPAN')
    expect(wrapper.get('.nickname').text()).toBe('Twin')
    const sprites = wrapper.findAll('.mon-sprite')
    expect(sprites.map((s) => s.element.tagName)).toEqual(['DIV', 'DIV'])
    await sprites[0]!.trigger('click')
    expect(wrapper.findComponent(PokemonDialog).exists()).toBe(false)
  })

  it('has no add button for an empty location', () => {
    useShareStore().shareId = 'A'.repeat(20)
    const wrapper = mountRow()
    expect(wrapper.find('button.add').exists()).toBe(false)
  })
})
