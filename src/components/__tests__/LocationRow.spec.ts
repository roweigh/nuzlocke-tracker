import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia, type Pinia } from 'pinia'
import LocationRow from '../LocationRow.vue'
import EncounterDialog from '../EncounterDialog.vue'
import PokemonDialog from '../PokemonDialog.vue'
import { PARTY_LIMIT, useEncountersStore } from '@/stores/encounters'
import { useSettingsStore } from '@/stores/settings'
import { mdiPackageVariant } from '@mdi/js'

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

beforeEach(() => {
  localStorage.clear()
  pinia = createPinia()
  setActivePinia(pinia)
})

const mountRow = () =>
  mount(LocationRow, {
    props: { index: 2, name: 'Route 19', slug: 'unova-route-19' },
    global: { plugins: [pinia] },
  })

describe('LocationRow without an encounter', () => {
  it('shows an add button instead of being expandable', () => {
    const wrapper = mountRow()

    expect(wrapper.text()).toContain('Route 19')
    expect(wrapper.find('[aria-expanded]').exists()).toBe(false)
    expect(wrapper.find('.panel').exists()).toBe(false)
    expect(wrapper.get('button.add').attributes('aria-label')).toBe('Add encounter at Route 19')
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

describe('LocationRow quick actions', () => {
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

  it('puts [kill][box][party][clear] under the nickname, not in the header', async () => {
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

    const shared = wrapper.get('.panel .shared')
    expect([...shared.element.children].map((el) => el.className.split(' ')[0])).toEqual([
      'nickname',
      'quick-actions',
    ])
    // Boxed: Box and Party are mutually exclusive, so only "Add to party" is shown.
    const buttons = shared.findAll('.quick-actions button')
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

    await wrapper.get('.qa.fainted').trigger('click')
    expect(store.get('unova-route-19')?.status).toBe('fainted')
    expect(store.get('unova-route-19')?.placement).toBeUndefined()
    expect(store.partyCount).toBe(0)
    // Dead: both revive options, with Kill pressed.
    expect(labels(wrapper)).toEqual(['Kill', 'Add to box', 'Add to party', 'Clear encounter'])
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

    await wrapper.get('.qa.fainted').trigger('click')
    expect(deadFlags()).toEqual([true, true, true, true])

    // Reviving restores the colour.
    await wrapper.get('.qa.box').trigger('click')
    expect(deadFlags()).toEqual([false, false, false, false])
    await wrapper.get('.qa.fainted').trigger('click')
    await wrapper.get('.qa.party').trigger('click')
    expect(deadFlags()).toEqual([false, false, false, false])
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

describe('LocationRow with an encounter', () => {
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

    // Mirrored layout: [P1 sprite][P1 info] [nickname] [P2 info][P2 sprite]
    const panel = wrapper.get('.panel .pair-layout')
    const sprites = panel.findAll('button.mon-sprite')
    expect(sprites).toHaveLength(2)
    expect(sprites.map((b) => b.attributes('aria-label'))).toEqual([
      "Edit Roy's Pokémon",
      "Edit Sam's Pokémon",
    ])
    expect(panel.findAll('.mon-sprite img')).toHaveLength(2)

    // Species, Type, Level, Nature stacked, with placeholders when not given.
    const lines = (i: 0 | 1) => panel.get(`[data-player="${i}"]`).element.children
    const p1 = panel.get('[data-player="0"]')
    expect([...lines(0)].map((el) => el.className.split(' ')[0])).toEqual([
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

    // Shared middle column: just the nickname, no label (and no player names).
    expect(panel.get('.shared').text()).toBe('Pat')
    expect(panel.text()).not.toContain('Roy')
  })

  it('falls back to species names, with a placeholder for a blank side', () => {
    useEncountersStore().save('unova-route-19', {
      status: 'missed',
      players: [{ species: 'patrat', speciesId: 504 }, null],
    })
    const wrapper = mountRow()

    expect(wrapper.get('.header').findAll('.sprites img')).toHaveLength(1)

    const panel = wrapper.get('.panel .pair-layout')
    expect(panel.get('button.nickname').text()).toBe('Patrat / —')
    expect(panel.get('button.nickname').classes()).toContain('placeholder')
    const blank = panel.get('[data-player="1"]')
    expect(blank.get('.species').text()).toBe('No Pokémon')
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

    it('saves only that side, keeping the rest of the pair', async () => {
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

      wrapper.getComponent(PokemonDialog).vm.$emit('save', {
        species: 'liepard',
        speciesId: 510,
        level: 20,
        nature: 'Jolly',
        primaryType: 'dark',
      })
      await wrapper.vm.$nextTick()

      expect(store.get('unova-route-19')).toEqual({
        nickname: 'Pat',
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
    const startEditing = async (w: ReturnType<typeof mountRow>) => {
      await w.get('button.nickname').trigger('click')
      return w.get('input.nickname-input')
    }

    it('saves on Enter', async () => {
      const wrapper = mountRow()
      const input = await startEditing(wrapper)
      expect((input.element as HTMLInputElement).value).toBe('Pat')

      await input.setValue('  Twin ')
      await input.trigger('keydown', { key: 'Enter' })

      expect(useEncountersStore().get('unova-route-19')?.nickname).toBe('Twin')
      expect(wrapper.find('input.nickname-input').exists()).toBe(false)
      expect(wrapper.get('button.nickname').text()).toBe('Twin')
    })

    it('cancels on Escape', async () => {
      const wrapper = mountRow()
      const input = await startEditing(wrapper)
      await input.setValue('Nope')
      await input.trigger('keydown', { key: 'Escape' })

      expect(useEncountersStore().get('unova-route-19')?.nickname).toBe('Pat')
      expect(wrapper.get('button.nickname').text()).toBe('Pat')
    })

    it('clears the nickname when emptied, falling back to the species', async () => {
      const wrapper = mountRow()
      const input = await startEditing(wrapper)
      await input.setValue('')
      await input.trigger('blur')

      expect(useEncountersStore().get('unova-route-19')?.nickname).toBeUndefined()
      expect(wrapper.get('button.nickname').text()).toBe('Patrat / Purrloin')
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

  it('uses the shiny sprite for a shiny Pokémon', () => {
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
      expect.stringContaining('/pokemon/shiny/504.png'),
      expect.not.stringContaining('/shiny/'),
    ])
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
