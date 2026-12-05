import { beforeEach, describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia, type Pinia } from 'pinia'
import RunStatsDialog from '../RunStatsDialog.vue'
import { useEncountersStore, type Encounter } from '@/stores/encounters'
import { useSettingsStore } from '@/stores/settings'

let pinia: Pinia

beforeEach(() => {
  localStorage.clear()
  pinia = createPinia()
  setActivePinia(pinia)
  useSettingsStore().playerNames = ['Roy', 'Sam']
})

const save = (slug: string, status: Encounter['status'], faintedBy?: Encounter['faintedBy']) =>
  useEncountersStore().save(slug, {
    status,
    players: [
      { species: 'patrat', speciesId: 504 },
      { species: 'purrloin', speciesId: 509 },
    ],
    ...(faintedBy !== undefined ? { faintedBy } : {}),
  })

const mountDialog = () => mount(RunStatsDialog, { global: { plugins: [pinia] } })

const rows = (w: ReturnType<typeof mountDialog>, section: string) =>
  w.findAll(`[data-section="${section}"] .row`).map((r) => ({
    stat: r.attributes('data-stat'),
    label: r.get('.label').text(),
    value: r.get('.value').text(),
    now: r.get('[role="progressbar"]').attributes('aria-valuenow'),
    max: r.get('[role="progressbar"]').attributes('aria-valuemax'),
  }))

describe('RunStatsDialog', () => {
  it('says so when there are no encounters', () => {
    const wrapper = mountDialog()
    expect(wrapper.get('dialog').element.open).toBe(true)
    expect(wrapper.text()).toContain('No encounters yet.')
    expect(wrapper.find('[data-section]').exists()).toBe(false)
    expect(wrapper.find('.alive-of-caught').exists()).toBe(false)
  })

  it('shows encounters, blunders and % alive of caught', () => {
    save('a', 'caught')
    save('b', 'caught')
    save('c', 'caught')
    save('d', 'fainted', 0)
    save('e', 'fainted', 0)
    save('f', 'fainted', 'shared')
    save('g', 'missed')
    const wrapper = mountDialog()

    expect(wrapper.get('[data-section="encounters"] h4').text()).toBe('7 encounters')
    expect(rows(wrapper, 'encounters')).toEqual([
      { stat: 'alive', label: 'Alive', value: '3', now: '3', max: '7' },
      { stat: 'dead', label: 'Dead', value: '3', now: '3', max: '7' },
      { stat: 'missed', label: 'Missed', value: '1', now: '1', max: '7' },
    ])

    // Out of the 3 dead; Sam has none, so no row.
    expect(rows(wrapper, 'blunders')).toEqual([
      { stat: 'p1', label: 'Roy', value: '2', now: '2', max: '3' },
      { stat: 'shared', label: 'Both', value: '1', now: '1', max: '3' },
    ])

    expect(wrapper.get('.alive-of-caught').text()).toBe('50% alive of caught')
  })

  it('hides zero stats and empty sections', () => {
    save('a', 'caught')
    save('b', 'missed')
    const wrapper = mountDialog()

    expect(rows(wrapper, 'encounters').map((r) => r.stat)).toEqual(['alive', 'missed'])
    expect(wrapper.find('[data-section="blunders"]').exists()).toBe(false)
    expect(wrapper.get('.alive-of-caught').text()).toBe('100% alive of caught')
  })

  it('hides % alive of caught when nothing was caught', () => {
    save('a', 'missed')
    const wrapper = mountDialog()
    expect(wrapper.get('[data-section="encounters"] h4').text()).toBe('1 encounter')
    expect(wrapper.find('.alive-of-caught').exists()).toBe(false)
  })

  it('closes', async () => {
    const wrapper = mountDialog()
    await wrapper.get('button.close').trigger('click')
    expect(wrapper.emitted('close')).toHaveLength(1)
  })
})
