import { beforeEach, describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia, type Pinia } from 'pinia'
import FaintedByDialog from '../FaintedByDialog.vue'
import type { Encounter } from '@/stores/encounters'
import { useSettingsStore } from '@/stores/settings'

let pinia: Pinia

beforeEach(() => {
  localStorage.clear()
  pinia = createPinia()
  setActivePinia(pinia)
  useSettingsStore().playerNames = ['Roy', 'Sam']
})

const encounter = (nickname?: string): Encounter => ({
  nickname,
  status: 'caught',
  players: [
    { species: 'patrat', speciesId: 504 },
    { species: 'purrloin', speciesId: 509, shiny: true },
  ],
})

const mountDialog = (e = encounter('Twin')) =>
  mount(FaintedByDialog, { props: { encounter: e }, global: { plugins: [pinia] } })

describe('FaintedByDialog', () => {
  it('asks which of the pair fainted', () => {
    const wrapper = mountDialog()

    expect(wrapper.get('dialog').element.open).toBe(true)
    expect(wrapper.get('h3').text()).toBe('Who fainted?')
    const choices = wrapper.findAll('.choices .choice')
    expect(choices.map((c) => c.get('.label').text())).toEqual([
      "Roy's Twin (Patrat)",
      "Sam's Twin (Purrloin)",
    ])
    expect(choices[0]!.get('img').attributes('src')).toMatch(/\/pokemon\/504\.png$/)
    expect(choices[1]!.get('img').attributes('src')).toMatch(/\/pokemon\/shiny\/509\.png$/)
    expect(wrapper.get('.choice.shared').text()).toContain('It was a shared responsibility')
  })

  it('names the species alone when there is no nickname', () => {
    const wrapper = mountDialog(encounter())
    expect(wrapper.findAll('.choices .label').map((l) => l.text())).toEqual([
      "Roy's Patrat",
      "Sam's Purrloin",
    ])
  })

  it('emits the pick', async () => {
    const wrapper = mountDialog()
    const choices = wrapper.findAll('.choices .choice')
    await choices[1]!.trigger('click')
    await choices[0]!.trigger('click')
    await wrapper.get('.choice.shared').trigger('click')

    expect(wrapper.emitted('pick')).toEqual([[1], [0], ['shared']])
  })

  it('emits close on cancel', async () => {
    const wrapper = mountDialog()
    await wrapper.get('button.cancel').trigger('click')
    expect(wrapper.emitted('close')).toHaveLength(1)
    expect(wrapper.emitted('pick')).toBeUndefined()
  })
})
