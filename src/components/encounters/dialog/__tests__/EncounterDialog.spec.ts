import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia, type Pinia } from 'pinia'
import EncounterDialog from '../EncounterDialog.vue'
import PokemonCombobox from '../../../PokemonCombobox.vue'
import { getLocationSpecies, getPokemonTypes, listSpecies } from '@/api/pokeapi'
import { useSettingsStore } from '@/stores/settings'
import { PARTY_LIMIT, useEncountersStore, type Encounter } from '@/stores/encounters'

vi.mock('@/api/pokeapi', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/api/pokeapi')>()
  return {
    ...actual,
    listSpecies: vi.fn<typeof actual.listSpecies>(),
    getLocationSpecies: vi.fn<typeof actual.getLocationSpecies>(),
    getPokemonTypes: vi.fn<typeof actual.getPokemonTypes>(),
  }
})

const species = (name: string, id: number) => ({
  name,
  url: `https://pokeapi.co/api/v2/pokemon-species/${id}/`,
})
const pokemon = (name: string, id: number) => ({
  name,
  url: `https://pokeapi.co/api/v2/pokemon/${id}/`,
})

/** Gen V primary types used in these tests. */
const TYPES: Record<number, { name: string; id: number }> = {
  122: { name: 'psychic', id: 14 },
  504: { name: 'normal', id: 1 },
  506: { name: 'normal', id: 1 },
  509: { name: 'dark', id: 17 },
  550: { name: 'water', id: 11 },
}

let pinia: Pinia

beforeEach(() => {
  localStorage.clear()
  pinia = createPinia()
  setActivePinia(pinia)
  useSettingsStore().playerNames = ['Roy', 'Sam']

  vi.mocked(listSpecies).mockResolvedValue([
    species('basculin', 550),
    species('mr-mime', 122),
    species('patrat', 504),
    species('purrloin', 509),
    species('lillipup', 506),
    species('snivy', 495),
    species('tepig', 498),
    species('oshawott', 501),
  ])
  vi.mocked(getPokemonTypes).mockImplementation((id) =>
    Promise.resolve(TYPES[id] ? [TYPES[id]!] : []),
  )
  vi.mocked(getLocationSpecies).mockResolvedValue([
    pokemon('patrat', 504),
    pokemon('purrloin', 509),
    pokemon('basculin-red-striped', 550),
  ])
})

async function mountDialog(props: Partial<InstanceType<typeof EncounterDialog>['$props']> = {}) {
  const wrapper = mount(EncounterDialog, {
    props: { locationSlug: 'unova-route-19', locationName: 'Route 19', ...props },
    global: { plugins: [pinia] },
  })
  await flushPromises()
  return wrapper
}

/** Picks a species in player `i`'s combobox by clicking its option. */
async function pickSpecies(wrapper: VueWrapper, i: 0 | 1, label: string) {
  const column = wrapper.get(`[data-player="${i}"]`)
  await column.get('input[role="combobox"]').trigger('click')
  await column
    .findAll('[role="option"]')
    .find((o) => o.text().includes(label))!
    .trigger('mousedown')
  await flushPromises() // let the picked Pokémon's type load
}

/** Submits the form and waits for the (async) save. */
async function submit(wrapper: VueWrapper) {
  await wrapper.get('form').trigger('submit')
  await flushPromises()
}

describe('EncounterDialog', () => {
  it('opens as a modal and gives both columns the location species', async () => {
    const wrapper = await mountDialog()
    const boxes = wrapper.findAllComponents(PokemonCombobox)

    expect(wrapper.get('dialog').element.open).toBe(true)
    expect(getLocationSpecies).toHaveBeenCalledWith('unova-route-19', ['black-2', 'white-2'])
    expect(getLocationSpecies).toHaveBeenCalledTimes(1)
    expect(boxes).toHaveLength(2)
    for (const box of boxes) {
      expect(box.props('suggested').map((o) => o.label)).toEqual(['Patrat', 'Purrloin', 'Basculin'])
      expect(box.props('all')).toHaveLength(8)
    }
  })

  it('lays out a column per player, then status', async () => {
    const wrapper = await mountDialog()
    const html = wrapper.html()

    const order = ['data-player="0"', 'data-player="1"', 'name="status"'].map((s) =>
      html.indexOf(s),
    )
    expect(order.every((pos) => pos >= 0)).toBe(true)
    expect([...order].sort((a, b) => a - b)).toEqual(order)

    expect(wrapper.get('[data-player="0"] legend').text()).toBe('Roy')
    expect(wrapper.get('[data-player="1"] legend').text()).toBe('Sam')
    for (const i of [0, 1]) {
      const column = wrapper.get(`[data-player="${i}"]`)
      expect(column.find(`input[name="nickname-${i}"]`).exists()).toBe(true)
      expect(column.find(`input[name="species-${i}"]`).exists()).toBe(true)
      expect(column.find(`input[name="level-${i}"]`).exists()).toBe(true)
      expect(column.find(`select[name="nature-${i}"]`).exists()).toBe(true)
    }
  })

  it('requires both Pokémon unless the encounter was missed', async () => {
    const wrapper = await mountDialog()
    await pickSpecies(wrapper, 0, 'Patrat')
    await submit(wrapper)

    expect(wrapper.text()).toContain('Pick a Pokémon for Sam.')
    expect(wrapper.emitted('save')).toBeUndefined()

    await wrapper.get('input[value="missed"]').setValue()
    await submit(wrapper)

    expect(wrapper.emitted('save')?.[0]).toEqual([
      {
        nickname: undefined,
        status: 'missed',
        players: [
          {
            species: 'patrat',
            speciesId: 504,
            level: undefined,
            nature: undefined,
            primaryType: 'normal',
          },
          null,
        ],
      },
    ])
  })

  it('validates each level and names the player', async () => {
    const wrapper = await mountDialog()
    await pickSpecies(wrapper, 0, 'Patrat')
    await pickSpecies(wrapper, 1, 'Purrloin')
    await wrapper.get('input[name="level-1"]').setValue(101)
    await submit(wrapper)

    expect(wrapper.text()).toContain("Sam's level must be between 1 and 100.")
    expect(wrapper.emitted('save')).toBeUndefined()
  })

  it('keeps both nicknames the same, whichever is typed in', async () => {
    const wrapper = await mountDialog()
    const values = () =>
      wrapper.findAll<HTMLInputElement>('input[name^="nickname"]').map((i) => i.element.value)

    await wrapper.get('input[name="nickname-0"]').setValue('Twin')
    expect(values()).toEqual(['Twin', 'Twin'])
    await wrapper.get('input[name="nickname-1"]').setValue('Pair')
    expect(values()).toEqual(['Pair', 'Pair'])
  })

  it('emits the soul-link pair on save', async () => {
    const wrapper = await mountDialog()
    await wrapper.get('input[name="nickname-1"]').setValue('  Twin ')
    await pickSpecies(wrapper, 0, 'Mr Mime')
    await wrapper.get('input[name="level-0"]').setValue(7)
    await wrapper.get('select[name="nature-0"]').setValue('Timid')
    await pickSpecies(wrapper, 1, 'Purrloin')
    await wrapper.get('input[name="level-1"]').setValue(5)
    await wrapper.get('input[value="fainted"]').setValue()
    await submit(wrapper)

    expect(wrapper.emitted('save')?.[0]).toEqual([
      {
        nickname: 'Twin',
        status: 'fainted',
        players: [
          { species: 'mr-mime', speciesId: 122, level: 7, nature: 'Timid', primaryType: 'psychic' },
          { species: 'purrloin', speciesId: 509, level: 5, nature: undefined, primaryType: 'dark' },
        ],
      },
    ])
  })

  it('keeps the picker sprites in colour even when Fainted', async () => {
    const wrapper = await mountDialog()
    await pickSpecies(wrapper, 0, 'Patrat')
    await wrapper.get('input[value="fainted"]').setValue()

    expect(wrapper.find('.selected-sprite .pokemon-sprite').exists()).toBe(true)
    expect(wrapper.find('.selected-sprite .pokemon-sprite.dead').exists()).toBe(false)
  })

  it('does not open a picker when the dialog opens', async () => {
    const wrapper = await mountDialog()
    for (const box of wrapper.findAll('input[role="combobox"]')) {
      expect(box.attributes('aria-expanded')).toBe('false')
    }
  })

  it('marks a side as shiny', async () => {
    const wrapper = await mountDialog()
    await pickSpecies(wrapper, 0, 'Patrat')
    await pickSpecies(wrapper, 1, 'Purrloin')
    await wrapper.get('input[name="shiny-0"]').setValue(true)
    await submit(wrapper)

    const saved = wrapper.emitted('save')![0]![0] as Encounter
    const [p0, p1] = saved.players
    expect(p0).toMatchObject({ species: 'patrat', shiny: true })
    expect(p1).not.toHaveProperty('shiny')
  })

  it('prefills the shiny checkbox from an existing encounter', async () => {
    const wrapper = await mountDialog({
      initial: {
        status: 'caught',
        players: [
          { species: 'patrat', speciesId: 504 },
          { species: 'purrloin', speciesId: 509, shiny: true },
        ],
      },
    })
    const checked = (i: number) =>
      (wrapper.get(`input[name="shiny-${i}"]`).element as HTMLInputElement).checked
    expect([checked(0), checked(1)]).toEqual([false, true])
  })

  it('prefills both columns from an existing encounter', async () => {
    const wrapper = await mountDialog({
      initial: {
        nickname: 'Twin',
        status: 'missed',
        players: [{ species: 'patrat', speciesId: 504, level: 3 }, null],
      },
    })

    expect(wrapper.text()).toContain('Edit encounter')
    expect((wrapper.get('input[name="nickname-0"]').element as HTMLInputElement).value).toBe('Twin')
    expect((wrapper.get('input[name="species-0"]').element as HTMLInputElement).value).toBe(
      'Patrat',
    )
    expect((wrapper.get('input[name="level-0"]').element as HTMLInputElement).value).toBe('3')
    expect((wrapper.get('input[name="species-1"]').element as HTMLInputElement).value).toBe('')
    expect((wrapper.get('input[value="missed"]').element as HTMLInputElement).checked).toBe(true)
  })

  describe('party / box', () => {
    const caughtPair = (placement: 'party' | 'box'): Encounter => ({
      status: 'caught',
      placement,
      players: [
        { species: 'patrat', speciesId: 504 },
        { species: 'purrloin', speciesId: 509 },
      ],
    })
    const fillParty = () => {
      for (let i = 0; i < PARTY_LIMIT; i++) {
        useEncountersStore().save(`slot-${i}`, caughtPair('party'))
      }
    }
    const radio = (w: VueWrapper, value: string) =>
      w.get(`input[name="placement"][value="${value}"]`).element as HTMLInputElement

    it('shows the Where toggle only for caught pairs', async () => {
      const wrapper = await mountDialog()
      expect(wrapper.find('input[name="placement"]').exists()).toBe(true)

      await wrapper.get('input[value="fainted"]').setValue()
      expect(wrapper.find('input[name="placement"]').exists()).toBe(false)
    })

    it('defaults to Party when there is room and saves the placement', async () => {
      const wrapper = await mountDialog()
      expect(radio(wrapper, 'party').checked).toBe(true)

      await pickSpecies(wrapper, 0, 'Patrat')
      await pickSpecies(wrapper, 1, 'Purrloin')
      await wrapper.get('input[name="placement"][value="box"]').setValue()
      await submit(wrapper)

      expect(wrapper.emitted('save')?.[0]?.[0]).toMatchObject({
        status: 'caught',
        placement: 'box',
      })
    })

    it('defaults to Boxed and disables Party when the party is full', async () => {
      fillParty()
      const wrapper = await mountDialog()

      expect(radio(wrapper, 'box').checked).toBe(true)
      expect(radio(wrapper, 'party').disabled).toBe(true)
      expect(wrapper.text()).toContain('Party is full (6/6).')
    })

    it('keeps Party available when editing a pair already in a full party', async () => {
      fillParty()
      const wrapper = await mountDialog({ locationSlug: 'slot-0', initial: caughtPair('party') })

      expect(radio(wrapper, 'party').checked).toBe(true)
      expect(radio(wrapper, 'party').disabled).toBe(false)
    })

    describe('dupe-type clause', () => {
      const waterInParty = () =>
        useEncountersStore().save('unova-route-20', {
          nickname: 'Fishy',
          status: 'caught',
          placement: 'party',
          players: [
            { species: 'basculin', speciesId: 550, primaryType: 'water' },
            { species: 'mr-mime', speciesId: 122, primaryType: 'psychic' },
          ],
        })

      it('does not block the party for a dupe-type clash (the strips flag it instead)', async () => {
        waterInParty()
        const wrapper = await mountDialog()
        await pickSpecies(wrapper, 0, 'Patrat')
        await pickSpecies(wrapper, 1, 'Basculin') // Water, like Fishy

        expect(radio(wrapper, 'party').disabled).toBe(false)
        expect(radio(wrapper, 'party').checked).toBe(true)
        expect(wrapper.find('.party-reason').exists()).toBe(false)

        await submit(wrapper)
        expect(wrapper.emitted('save')?.[0]?.[0]).toMatchObject({
          placement: 'party',
          players: [{ primaryType: 'normal' }, { primaryType: 'water' }],
        })
      })

      it('allows the party when the types are all different', async () => {
        waterInParty()
        const wrapper = await mountDialog()
        await pickSpecies(wrapper, 0, 'Patrat')
        await pickSpecies(wrapper, 1, 'Purrloin')

        expect(radio(wrapper, 'party').disabled).toBe(false)
        await submit(wrapper)
        expect(wrapper.emitted('save')?.[0]?.[0]).toMatchObject({
          placement: 'party',
          players: [{ primaryType: 'normal' }, { primaryType: 'dark' }],
        })
      })
    })
  })

  describe('without soul link', () => {
    beforeEach(() => {
      useSettingsStore().soulLink = false
    })

    it('has a single player column and nickname', async () => {
      const wrapper = await mountDialog()
      expect(wrapper.findAll('fieldset.side').map((f) => f.attributes('data-player'))).toEqual([
        '0',
      ])
      expect(wrapper.find('input[name="species-1"]').exists()).toBe(false)
      expect(wrapper.findAll('input[name^="nickname"]')).toHaveLength(1)
      expect(wrapper.text()).not.toContain('(shared)')
    })

    it("saves player 1's Pokémon alone", async () => {
      const wrapper = await mountDialog()
      await pickSpecies(wrapper, 0, 'Patrat')
      await submit(wrapper)

      expect(wrapper.text()).not.toContain('Pick a Pokémon for')
      const saved = wrapper.emitted('save')![0]![0] as Encounter
      expect(saved.players[0]).toMatchObject({ species: 'patrat' })
      expect(saved.players[1]).toBeNull()
    })
  })

  it('has no "Found here" suggestions in a randomized run', async () => {
    useSettingsStore().randomized = true
    vi.mocked(getLocationSpecies).mockClear()
    const wrapper = await mountDialog()

    for (const box of wrapper.findAllComponents(PokemonCombobox)) {
      expect(box.props('suggested')).toEqual([])
      expect(box.props('all')).toHaveLength(8) // the full list is still there
    }
    expect(getLocationSpecies).not.toHaveBeenCalled()
  })

  describe('starter', () => {
    const suggested = (w: VueWrapper) =>
      w
        .findAllComponents(PokemonCombobox)[0]!
        .props('suggested')
        .map((o) => o.label)

    it('offers just the three starters on the Starter row, without asking PokéAPI', async () => {
      vi.mocked(getLocationSpecies).mockClear()
      const wrapper = await mountDialog({ locationSlug: 'starter', locationName: 'Starter' })

      expect(suggested(wrapper)).toEqual(['Snivy', 'Tepig', 'Oshawott'])
      expect(getLocationSpecies).not.toHaveBeenCalled()
      expect(wrapper.get('h3').text()).toContain('Starter')
    })

    it("leaves the starters out of Aspertia City's suggestions", async () => {
      vi.mocked(getLocationSpecies).mockResolvedValue([
        pokemon('snivy', 495),
        pokemon('tepig', 498),
        pokemon('oshawott', 501),
        pokemon('basculin-red-striped', 550),
      ])
      const wrapper = await mountDialog({
        locationSlug: 'aspertia-city',
        locationName: 'Aspertia City',
      })

      expect(suggested(wrapper)).toEqual(['Basculin'])
    })
  })

  it('emits close on cancel', async () => {
    const wrapper = await mountDialog()
    await wrapper
      .findAll('button')
      .find((b) => b.text() === 'Cancel')!
      .trigger('click')

    expect(wrapper.emitted('close')).toHaveLength(1)
  })
})
