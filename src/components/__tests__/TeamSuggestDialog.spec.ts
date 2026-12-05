import { beforeEach, describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia, type Pinia } from 'pinia'
import TeamSuggestDialog from '../TeamSuggestDialog.vue'
import { useEncountersStore, type Encounter } from '@/stores/encounters'
import { useSettingsStore } from '@/stores/settings'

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

const mountDialog = () => mount(TeamSuggestDialog, { global: { plugins: [pinia] } })

describe('TeamSuggestDialog', () => {
  it('asks to catch something first when there is nothing caught', () => {
    const wrapper = mountDialog()
    expect(wrapper.get('dialog').element.open).toBe(true)
    expect(wrapper.text()).toContain('Catch some Pokémon first.')
  })

  it('lists valid teams with their count, and applies one', async () => {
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

  it('ranks by closeness to the party when set to', () => {
    useSettingsStore().teamRanking = 'closest'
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

  it('counts single Pokémon when not a soul link', () => {
    useSettingsStore().soulLink = false
    save('a', ['charmander', 4, 'fire', 20], ['squirtle', 7, 'fire', 20])
    const wrapper = mountDialog()
    // The pair's own clash doesn't matter solo: only player 1 counts.
    expect(wrapper.get('.summary').text()).toContain('1 valid 1-Pokémon team')
    expect(wrapper.findAll('li.team .mon img')).toHaveLength(1)
  })
})
