import { beforeEach, describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia, type Pinia } from 'pinia'
import LocationRow from '../LocationRow.vue'
import EncounterDialog from '../EncounterDialog.vue'
import { PARTY_LIMIT, useEncountersStore } from '@/stores/encounters'
import { useSettingsStore } from '@/stores/settings'

vi.mock('@/api/pokeapi', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/api/pokeapi')>()
  return {
    ...actual,
    listSpecies: vi.fn<typeof actual.listSpecies>().mockResolvedValue([]),
    getLocationSpecies: vi.fn<typeof actual.getLocationSpecies>().mockResolvedValue([]),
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
    expect(wrapper.get('.badge').text()).toBe('Caught')
  })
})

describe('LocationRow party / box', () => {
  const caughtPair = (placement: 'party' | 'box') => ({
    status: 'caught' as const,
    placement,
    players: [
      { species: 'patrat', speciesId: 504 },
      { species: 'purrloin', speciesId: 509 },
    ] as [{ species: string; speciesId: number }, { species: string; speciesId: number }],
  })
  const button = (w: ReturnType<typeof mountRow>, text: string) =>
    w.findAll('.panel button').find((b) => b.text() === text)

  it('shows the placement badge and moves the pair between party and box', async () => {
    const store = useEncountersStore()
    store.save('unova-route-19', caughtPair('party'))
    const wrapper = mountRow()

    expect(wrapper.get('.badge.outline').text()).toBe('Party')
    await button(wrapper, 'Move to box')!.trigger('click')
    expect(wrapper.get('.badge.outline').text()).toBe('Box')
    expect(store.partyCount).toBe(0)

    await button(wrapper, 'Move to party')!.trigger('click')
    expect(wrapper.get('.badge.outline').text()).toBe('Party')
    expect(store.partyCount).toBe(1)
  })

  it('disables Move to party when the party is full', () => {
    const store = useEncountersStore()
    for (let i = 0; i < PARTY_LIMIT; i++) store.save(`slot-${i}`, caughtPair('party'))
    store.save('unova-route-19', caughtPair('box'))
    const wrapper = mountRow()

    const move = button(wrapper, 'Move to party')!
    expect(move.attributes('disabled')).toBeDefined()
    expect(move.attributes('title')).toBe('Party is full (6/6)')
  })

  it('has no placement badge or move button when not caught', () => {
    useEncountersStore().save('unova-route-19', { ...caughtPair('party'), status: 'fainted' })
    const wrapper = mountRow()

    expect(wrapper.find('.badge.outline').exists()).toBe(false)
    expect(button(wrapper, 'Move to box')).toBeUndefined()
    expect(button(wrapper, 'Move to party')).toBeUndefined()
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

  it('shows the pair summary and details, expanded by default', () => {
    const wrapper = mountRow()
    const header = wrapper.get('button.header')

    expect(header.text()).toContain('Pat')
    expect(header.findAll('img')).toHaveLength(2)
    expect(wrapper.get('.badge').text()).toBe('Fainted')
    expect(header.attributes('aria-expanded')).toBe('true')
    expect(wrapper.find('button.add').exists()).toBe(false)

    const roy = wrapper.get('.panel [data-player="0"]')
    expect(roy.text()).toContain('Roy')
    expect(roy.text()).toContain('Patrat')
    expect(roy.text()).toContain('4')
    const sam = wrapper.get('.panel [data-player="1"]')
    expect(sam.text()).toContain('Sam')
    expect(sam.text()).toContain('Purrloin')
    expect(sam.text()).toContain('Timid')
  })

  it('falls back to species names, with a dash for a blank side', () => {
    useEncountersStore().save('unova-route-19', {
      status: 'missed',
      players: [{ species: 'patrat', speciesId: 504 }, null],
    })
    const wrapper = mountRow()

    expect(wrapper.get('.summary-text').text()).toBe('Patrat / —')
    expect(wrapper.get('button.header').findAll('img')).toHaveLength(1)
    expect(wrapper.get('.panel [data-player="1"]').text()).toContain('—')
  })

  it('toggles the details on header click', async () => {
    const wrapper = mountRow()
    const header = wrapper.get('button.header')

    await header.trigger('click')
    expect(header.attributes('aria-expanded')).toBe('false')
    expect(wrapper.find('.panel').exists()).toBe(false)

    await header.trigger('click')
    expect(wrapper.find('.panel').exists()).toBe(true)
  })

  it('opens the dialog prefilled on Edit', async () => {
    const wrapper = mountRow()
    await wrapper
      .findAll('.panel button')
      .find((b) => b.text() === 'Edit')!
      .trigger('click')

    expect(wrapper.findComponent(EncounterDialog).props('initial')?.nickname).toBe('Pat')
  })

  it('removes the encounter on Delete', async () => {
    const wrapper = mountRow()
    await wrapper
      .findAll('.panel button')
      .find((b) => b.text() === 'Delete')!
      .trigger('click')

    expect(useEncountersStore().get('unova-route-19')).toBeUndefined()
    expect(wrapper.find('button.add').exists()).toBe(true)
  })
})
