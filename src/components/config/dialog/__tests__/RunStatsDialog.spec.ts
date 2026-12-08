import { beforeEach, describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia, type Pinia } from 'pinia'
import RunStatsDialog from '../RunStatsDialog.vue'
import { useEncountersStore, type Encounter } from '@/stores/encounters'
import { useSettingsStore } from '@/stores/settings'
import { useAttemptsStore } from '@/stores/attempts'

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

  it('switches between this run and all runs combined', async () => {
    save('a', 'caught')
    save('b', 'fainted', 0)
    useAttemptsStore().add() // Run 2, selected
    save('c', 'caught')
    const wrapper = mountDialog()

    const labels = wrapper.findAll('[role="radiogroup"] label').map((l) => l.text())
    expect(labels).toEqual(['Current Run', 'All runs'])

    // This run (default): just Run 2's one encounter.
    expect(wrapper.get('[data-section="encounters"] h4').text()).toBe('1 encounter')
    expect(wrapper.find('[data-section="blunders"]').exists()).toBe(false)

    // All runs: both runs' encounters and Run 1's blunder.
    await wrapper.get('input[value="all"]').setValue()
    expect(wrapper.get('[data-section="encounters"] h4').text().replace(/\s+/g, ' ')).toBe(
      '3 encounters across 2 runs',
    )
    expect(rows(wrapper, 'encounters').map((r) => [r.stat, r.value])).toEqual([
      ['alive', '2'],
      ['dead', '1'],
    ])
    expect(rows(wrapper, 'blunders').map((r) => [r.label, r.value])).toEqual([['Roy', '1']])
    expect(wrapper.get('.alive-of-caught').text()).toBe('67% alive of caught')
  })

  it('closes', async () => {
    const wrapper = mountDialog()
    await wrapper.get('button.close').trigger('click')
    expect(wrapper.emitted('close')).toHaveLength(1)
  })
})
