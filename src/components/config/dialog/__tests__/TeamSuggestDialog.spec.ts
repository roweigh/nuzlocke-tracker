import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia, type Pinia } from 'pinia'
import TeamSuggestDialog from '../TeamSuggestDialog.vue'
import { useEncountersStore, type Encounter } from '@/stores/encounters'
import { useSettingsStore } from '@/stores/settings'

/** Full Gen V types by species id (only the primary type is saved on encounters). */
const FULL_TYPES: Record<number, string[]> = {
  4: ['fire'],
  7: ['water'],
  1: ['grass', 'poison'],
  10: ['bug'],
  37: ['fire'],
  74: ['rock', 'ground'],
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

const save = (
  slug: string,
  a: [string, number, string, number],
  b: [string, number, string, number],
  placement: 'party' | 'box' = 'box',
) =>
  useEncountersStore().save(slug, {
    status: 'caught',
    placement,
    players: [
      { species: a[0], speciesId: a[1], primaryType: a[2], level: a[3] },
      { species: b[0], speciesId: b[1], primaryType: b[2], level: b[3] },
    ],
  } satisfies Encounter)

/** Turns the highest level ranking on (off by default) and picks it. */
const rankByLevel = () => {
  useSettingsStore().levelRanking = true
  useSettingsStore().teamRanking = 'level'
}

const mountDialog = () => mount(TeamSuggestDialog, { global: { plugins: [pinia] } })

describe('TeamSuggestDialog', () => {
  it('asks to catch something first when there is nothing caught', () => {
    const wrapper = mountDialog()
    expect(wrapper.get('dialog').element.open).toBe(true)
    expect(wrapper.text()).toContain('Catch some Pokémon first.')
  })

  it('lists valid teams with their count, and applies one', async () => {
    rankByLevel()
    save('a', ['charmander', 4, 'fire', 20], ['squirtle', 7, 'water', 20], 'party')
    save('b', ['bulbasaur', 1, 'grass', 10], ['caterpie', 10, 'bug', 10])
    save('c', ['vulpix', 37, 'fire', 30], ['geodude', 74, 'rock', 30]) // clashes with a (fire)
    const wrapper = mountDialog()

    // Valid 2-pair teams: a+b, b+c (a+c repeats Fire).
    expect(wrapper.get('.summary').text()).toContain('2 valid 2-pair teams')
    const teams = wrapper.findAll('li.team')
    expect(teams.map((t) => t.get('.level').text())).toEqual(['Σ Lv 80', 'Σ Lv 60'])
    // Both players' Pokémon shown per pair, with type chips.
    expect(teams[0]!.findAll('.pair')).toHaveLength(2)
    expect(teams[0]!.findAll('.mon img')).toHaveLength(4)

    await teams[0]!.get('button.use').trigger('click') // b + c
    const store = useEncountersStore()
    expect(store.partyMembers.map((m) => m.slug).sort()).toEqual(['b', 'c'])
    expect(store.get('a')?.placement).toBe('box')
    expect(wrapper.emitted('close')).toHaveLength(1)
  })

  it('marks the current party instead of offering to use it', () => {
    save('a', ['charmander', 4, 'fire', 20], ['squirtle', 7, 'water', 20], 'party')
    save('b', ['bulbasaur', 1, 'grass', 10], ['caterpie', 10, 'bug', 10], 'party')
    const wrapper = mountDialog()

    const team = wrapper.get('li.team')
    expect(team.get('.current').text()).toBe('Current party')
    expect(team.find('button.use').exists()).toBe(false)
  })

  it('only offers highest level when the run settings allow it', async () => {
    save('a', ['charmander', 4, 'fire', 5], ['squirtle', 7, 'water', 5], 'party')
    const settings = useSettingsStore()
    settings.teamRanking = 'level' // picked before it was behind a setting
    const wrapper = mountDialog()
    const options = () =>
      wrapper
        .findAll<HTMLInputElement>('input[name="team-ranking"]')
        .map((i) => [i.element.value, i.element.checked])

    expect(options()).toEqual([
      ['closest', true],
      ['coverage', false],
    ])
    expect(wrapper.get('.summary').text()).toContain('ranked by closest to party')
    expect(settings.teamRanking).toBe('level') // kept for when it's turned on

    settings.levelRanking = true
    await flushPromises()
    expect(options()).toEqual([
      ['level', true],
      ['closest', false],
      ['coverage', false],
    ])
    expect(wrapper.get('.summary').text()).toContain('ranked by highest level')
  })

  it('ranks by closeness to the party by default', () => {
    save('a', ['charmander', 4, 'fire', 5], ['squirtle', 7, 'water', 5], 'party')
    save('b', ['bulbasaur', 1, 'grass', 5], ['caterpie', 10, 'bug', 5], 'party')
    save('c', ['vulpix', 37, 'fire', 50], ['geodude', 74, 'rock', 50]) // stronger, clashes with a
    const wrapper = mountDialog()

    expect(wrapper.get('.summary').text()).toContain('ranked by closest to party')
    const teams = wrapper.findAll('li.team')
    // a+b (the current party) first despite b+c's higher level.
    expect(teams.map((t) => t.get('.kept').text())).toEqual(['Keeps 2 of 2', 'Keeps 1 of 2'])
    expect(teams[0]!.get('.current').text()).toBe('Current party')
  })

  it('switches the ranking from the dialog, and remembers it with the run', async () => {
    rankByLevel()
    save('a', ['charmander', 4, 'fire', 5], ['squirtle', 7, 'water', 5], 'party')
    save('b', ['bulbasaur', 1, 'grass', 5], ['caterpie', 10, 'bug', 5])
    const wrapper = mountDialog()
    const radio = (v: string) =>
      wrapper.get(`input[name="team-ranking"][value="${v}"]`).element as HTMLInputElement
    expect(radio('level').checked).toBe(true)
    expect(wrapper.get('.summary').text()).toContain('ranked by highest level')

    await wrapper.get('input[name="team-ranking"][value="closest"]').setValue()
    expect(useSettingsStore().teamRanking).toBe('closest')
    expect(wrapper.get('.summary').text()).toContain('ranked by closest to party')
  })

  it('starts from the top of the list when the ranking changes', async () => {
    rankByLevel()
    save('a', ['charmander', 4, 'fire', 5], ['squirtle', 7, 'water', 5])
    const wrapper = mountDialog()
    wrapper.get('.teams').element.scrollTop = 50

    await wrapper.get('input[name="team-ranking"][value="closest"]').setValue()
    expect(wrapper.get('.teams').element.scrollTop).toBe(0)
  })

  it('ranks by defensive coverage once the full types load', async () => {
    save('a', ['charmander', 4, 'fire', 50], ['squirtle', 7, 'water', 50])
    save('b', ['bulbasaur', 1, 'grass', 5], ['caterpie', 10, 'bug', 5])
    save('c', ['vulpix', 37, 'fire', 5], ['geodude', 74, 'rock', 5]) // clashes with a (fire)
    const wrapper = mountDialog()

    await wrapper.get('input[name="team-ranking"][value="coverage"]').setValue()
    await flushPromises()

    expect(wrapper.get('.summary').text()).toContain('ranked by defensive coverage')
    const coverage = wrapper.findAll('li.team .coverage').map((c) => c.text())
    expect(coverage).toHaveLength(2)
    expect(coverage.every((c) => /^Resists \d+ · \d+\/17$/.test(c))).toBe(true)
    // b + c (Rock/Ground covers a lot) beats a + b despite a's much higher level.
    expect(wrapper.findAll('li.team .level').map((l) => l.text())).toEqual(['Σ Lv 20', 'Σ Lv 110'])
  })

  it('says when some types could not be loaded', async () => {
    save('a', ['missingno', 999, 'normal', 5], ['squirtle', 7, 'water', 5])
    useSettingsStore().teamRanking = 'coverage'
    const wrapper = mountDialog()
    await flushPromises()
    expect(wrapper.get('.hint').text()).toContain("Types for 1 Pokémon couldn't be loaded")
  })

  it('counts single Pokémon when not a soul link', () => {
    useSettingsStore().soulLink = false
    save('a', ['charmander', 4, 'fire', 20], ['squirtle', 7, 'fire', 20])
    const wrapper = mountDialog()
    // The pair's own clash doesn't matter solo: only player 1 counts.
    expect(wrapper.get('.summary').text()).toContain('1 valid 1-Pokémon team')
    expect(wrapper.findAll('li.team .mon img')).toHaveLength(1)
  })
})
