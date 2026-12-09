import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia, type Pinia } from 'pinia'
import CoverageDialog from '../CoverageDialog.vue'
import { formatSlug } from '@/api/pokeapi'
import { useEncountersStore, type PlayerPokemon } from '@/stores/encounters'
import { useSettingsStore } from '@/stores/settings'

/** Full Gen V types by species id (only the primary type is saved on encounters). */
const FULL_TYPES: Record<number, string[]> = {
  130: ['water', 'flying'], // Gyarados
  530: ['ground', 'steel'], // Excadrill
  4: ['fire'], // Charmander
}
vi.mock('@/api/pokeapi', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/api/pokeapi')>()
  return {
    ...actual,
    getPokemonTypes: vi
      .fn<typeof actual.getPokemonTypes>()
      .mockImplementation((id) =>
        FULL_TYPES[id]
          ? Promise.resolve(FULL_TYPES[id].map((name, i) => ({ name, id: i })))
          : Promise.reject(new Error('offline')),
      ),
  }
})

let pinia: Pinia

beforeEach(() => {
  localStorage.clear()
  pinia = createPinia()
  setActivePinia(pinia)
})

const mon = (species: string, speciesId: number): PlayerPokemon => ({ species, speciesId })

async function mountDialog() {
  const wrapper = mount(CoverageDialog, { global: { plugins: [pinia] } })
  await flushPromises()
  return wrapper
}

/** Each chart row: type (as its chip shows it), weak count text, resist count text. */
const rows = (wrapper: VueWrapper) =>
  wrapper.findAll('.row[data-type]').map((r) => ({
    type: r.attributes('data-type'),
    chip: r.get('.mid .type').text(),
    weak: r.find('.weak-count').exists() ? r.get('.weak-count').text() : '',
    resist: r.find('.resist-count').exists() ? r.get('.resist-count').text() : '',
  }))

describe('CoverageDialog', () => {
  it("charts a team's weaknesses then resistances", async () => {
    useSettingsStore().soulLink = false
    const store = useEncountersStore()
    store.save('route-1', {
      status: 'caught',
      nickname: 'Gyra',
      placement: 'party',
      players: [mon('gyarados', 130), null],
    })
    store.save('route-2', {
      status: 'caught',
      placement: 'party',
      players: [mon('excadrill', 530), null],
    })

    const wrapper = await mountDialog()
    // Just one team: nothing to switch between.
    expect(wrapper.find('input[name="coverage-group"]').exists()).toBe(false)
    expect(wrapper.get('.summary').text()).toBe('Your team has no resistances for 2 types')

    // Weaknesses first (in type order), then resistances only; immunities count as resisting.
    const both = { weak: '1', resist: '1' }
    expect(rows(wrapper)).toEqual([
      ...['fire', 'water', 'electric', 'fighting', 'ground', 'rock'].map((type) => ({
        type,
        chip: formatSlug(type),
        ...both,
      })),
      ...['normal', 'poison', 'flying', 'psychic', 'bug', 'ghost', 'dragon', 'dark', 'steel'].map(
        (type) => ({
          type,
          chip: formatSlug(type),
          weak: '',
          resist: type === 'bug' || type === 'steel' ? '2' : '1',
        }),
      ),
    ])
    // One weak to each type, and every weakness resisted: no advice.
    expect(wrapper.find('.advice').exists()).toBe(false)
    // Neutral to everyone: not shown.
    expect(rows(wrapper).find((r) => r.type === 'grass')).toBeUndefined()
    // Hovering names who's weak, who resists and who's immune.
    const electric = wrapper.get('.row[data-type="electric"]')
    expect(electric.get('.left').attributes('title')).toBe('Gyra (4×)')
    expect(electric.get('.right').attributes('title')).toBe('Immune: Excadrill')
  })

  it("switches between each player's team, leaving the box out", async () => {
    useSettingsStore().playerNames = ['Roy', 'Sam']
    const store = useEncountersStore()
    store.save('route-1', {
      status: 'caught',
      placement: 'party',
      players: [mon('charmander', 4), mon('gyarados', 130)],
    })
    store.save('route-2', {
      status: 'caught',
      placement: 'box',
      players: [mon('excadrill', 530), mon('excadrill', 530)],
    })

    const wrapper = await mountDialog()
    expect(wrapper.findAll('label').map((l) => l.text())).toEqual(["Roy's team", "Sam's team"])
    // Charmander alone: weak to Water, Ground and Rock with nothing resisting them.
    expect(rows(wrapper).map((r) => [r.type, r.weak, r.resist])).toEqual([
      ['water', '1', ''],
      ['ground', '1', ''],
      ['rock', '1', ''],
      ['fire', '', '1'],
      ['grass', '', '1'],
      ['ice', '', '1'],
      ['bug', '', '1'],
      ['steel', '', '1'],
    ])
    const suggest = wrapper.get('.suggest')
    expect(suggest.findAll('.type').map((t) => t.text())).toEqual(['Grass', 'Water', 'Fighting'])
    expect(suggest.text().replace(/\s+/g, ' ')).toBe(
      "You should add some Grass, Water or Fighting types to Roy's team to improve its coverage.",
    )

    await wrapper.findAll('input[name="coverage-group"]')[1]!.setValue()
    expect(wrapper.get('.summary').text()).toBe("Sam's team has no resistances for 11 types")
  })

  it('says when the team is empty, even with Pokémon in the box', async () => {
    useSettingsStore().soulLink = false
    useEncountersStore().save('route-1', {
      status: 'caught',
      placement: 'box',
      players: [mon('charmander', 4), null],
    })

    const wrapper = await mountDialog()
    expect(wrapper.get('.coverage .hint').text()).toBe('No Pokémon in your team.')
  })

  it('says when types fail to load', async () => {
    useSettingsStore().soulLink = false
    useEncountersStore().save('route-1', {
      status: 'caught',
      placement: 'party',
      players: [mon('mystery', 9999), null],
    })

    const wrapper = await mountDialog()
    expect(wrapper.text()).toContain("Types for 1 Pokémon couldn't be loaded; they're left out.")
  })

  it('warns about a stacked weakness above the usual suggestion', async () => {
    useSettingsStore().soulLink = false
    const store = useEncountersStore()
    for (const slug of ['route-1', 'route-2', 'route-3'])
      store.save(slug, {
        status: 'caught',
        placement: 'party',
        players: [mon('charmander', 4), null],
      })

    const wrapper = await mountDialog()
    const lines = wrapper.findAll('.advice').map((p) => p.text().replace(/\s+/g, ' '))
    expect(lines).toEqual([
      'Be very wary of Water, Ground and Rock types.',
      'You should add some Grass, Water or Fighting types to your team to improve its coverage.',
    ])
  })
})
