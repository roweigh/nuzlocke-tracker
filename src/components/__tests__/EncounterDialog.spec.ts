import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia, type Pinia } from 'pinia'
import EncounterDialog from '../EncounterDialog.vue'
import PokemonCombobox from '../PokemonCombobox.vue'
import { getLocationSpecies, listSpecies } from '@/api/pokeapi'
import { useSettingsStore } from '@/stores/settings'
import { PARTY_LIMIT, useEncountersStore, type Encounter } from '@/stores/encounters'

vi.mock('@/api/pokeapi', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/api/pokeapi')>()
  return {
    ...actual,
    listSpecies: vi.fn<typeof actual.listSpecies>(),
    getLocationSpecies: vi.fn<typeof actual.getLocationSpecies>(),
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
  ])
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
  await column.get('input[role="combobox"]').trigger('focus')
  await column
    .findAll('[role="option"]')
    .find((o) => o.text().includes(label))!
    .trigger('mousedown')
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
      expect(box.props('all')).toHaveLength(4)
    }
  })

  it('lays out nickname, then a column per player, then status', async () => {
    const wrapper = await mountDialog()
    const html = wrapper.html()

    const order = ['name="nickname"', 'data-player="0"', 'data-player="1"', 'name="status"'].map(
      (s) => html.indexOf(s),
    )
    expect(order.every((pos) => pos >= 0)).toBe(true)
    expect([...order].sort((a, b) => a - b)).toEqual(order)

    expect(wrapper.get('[data-player="0"] legend').text()).toBe('Roy')
    expect(wrapper.get('[data-player="1"] legend').text()).toBe('Sam')
    for (const i of [0, 1]) {
      const column = wrapper.get(`[data-player="${i}"]`)
      expect(column.find(`input[name="species-${i}"]`).exists()).toBe(true)
      expect(column.find(`input[name="level-${i}"]`).exists()).toBe(true)
      expect(column.find(`select[name="nature-${i}"]`).exists()).toBe(true)
    }
  })

  it('requires both Pokémon unless the encounter was missed', async () => {
    const wrapper = await mountDialog()
    await pickSpecies(wrapper, 0, 'Patrat')
    await wrapper.get('form').trigger('submit')

    expect(wrapper.text()).toContain('Pick a Pokémon for Sam.')
    expect(wrapper.emitted('save')).toBeUndefined()

    await wrapper.get('input[value="missed"]').setValue()
    await wrapper.get('form').trigger('submit')

    expect(wrapper.emitted('save')?.[0]).toEqual([
      {
        nickname: undefined,
        status: 'missed',
        players: [{ species: 'patrat', speciesId: 504, level: undefined, nature: undefined }, null],
      },
    ])
  })

  it('validates each level and names the player', async () => {
    const wrapper = await mountDialog()
    await pickSpecies(wrapper, 0, 'Patrat')
    await pickSpecies(wrapper, 1, 'Purrloin')
    await wrapper.get('input[name="level-1"]').setValue(101)
    await wrapper.get('form').trigger('submit')

    expect(wrapper.text()).toContain("Sam's level must be between 1 and 100.")
    expect(wrapper.emitted('save')).toBeUndefined()
  })

  it('emits the soul-link pair on save', async () => {
    const wrapper = await mountDialog()
    await wrapper.get('input[name="nickname"]').setValue('  Twin ')
    await pickSpecies(wrapper, 0, 'Mr Mime')
    await wrapper.get('input[name="level-0"]').setValue(7)
    await wrapper.get('select[name="nature-0"]').setValue('Timid')
    await pickSpecies(wrapper, 1, 'Purrloin')
    await wrapper.get('input[name="level-1"]').setValue(5)
    await wrapper.get('input[value="fainted"]').setValue()
    await wrapper.get('form').trigger('submit')

    expect(wrapper.emitted('save')?.[0]).toEqual([
      {
        nickname: 'Twin',
        status: 'fainted',
        players: [
          { species: 'mr-mime', speciesId: 122, level: 7, nature: 'Timid' },
          { species: 'purrloin', speciesId: 509, level: 5, nature: undefined },
        ],
      },
    ])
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
    expect((wrapper.get('input[name="nickname"]').element as HTMLInputElement).value).toBe('Twin')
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
      await wrapper.get('form').trigger('submit')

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
