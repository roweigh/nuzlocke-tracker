import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia, type Pinia } from 'pinia'
import AttemptTabs from '../AttemptTabs.vue'
import { useAttemptsStore } from '@/stores/attempts'

let pinia: Pinia

beforeEach(() => {
  localStorage.clear()
  pinia = createPinia()
  setActivePinia(pinia)
})

afterEach(() => {
  vi.unstubAllGlobals()
})

const mountTabs = () => mount(AttemptTabs, { global: { plugins: [pinia] } })
const tabs = (w: ReturnType<typeof mountTabs>) =>
  w.findAll('[role="tab"]').map((t) => ({
    name: t.text(),
    selected: t.attributes('aria-selected'),
    id: t.attributes('id'),
  }))

describe('AttemptTabs', () => {
  it('shows a tab per attempt in a tablist, with a + button after', () => {
    const wrapper = mountTabs()

    expect(wrapper.get('[role="tablist"]').attributes('aria-label')).toBe('Attempts')
    expect(tabs(wrapper)).toEqual([{ name: 'Run 1', selected: 'true', id: 'attempt-tab-run-1' }])
    expect(wrapper.get('button.add-attempt').attributes('aria-label')).toBe('New attempt')
  })

  it('adds and selects a new attempt with +', async () => {
    const wrapper = mountTabs()
    await wrapper.get('button.add-attempt').trigger('click')

    expect(tabs(wrapper).map((t) => [t.name, t.selected])).toEqual([
      ['Run 1', 'false'],
      ['Run 2', 'true'],
    ])
  })

  it('has no delete button while there is only one run', () => {
    expect(mountTabs().find('.delete-attempt').exists()).toBe(false)
  })

  it('deletes a run from its × after confirming', async () => {
    const attempts = useAttemptsStore()
    attempts.add() // Run 2, selected
    const wrapper = mountTabs()
    const deleteButtons = wrapper.findAll('.delete-attempt')
    expect(deleteButtons.map((b) => b.attributes('aria-label'))).toEqual([
      'Delete Run 1',
      'Delete Run 2',
    ])

    // Cancelled: nothing changes.
    const confirm = vi.fn<(msg?: string) => boolean>().mockReturnValue(false)
    vi.stubGlobal('confirm', confirm)
    await deleteButtons[1]!.trigger('click')
    expect(confirm).toHaveBeenCalledWith(
      "Delete Run 2 and all its encounters? This can't be undone.",
    )
    expect(attempts.attempts).toHaveLength(2)

    // Confirmed: gone, and its neighbour is selected.
    confirm.mockReturnValue(true)
    await deleteButtons[1]!.trigger('click')
    expect(tabs(wrapper).map((t) => [t.name, t.selected])).toEqual([['Run 1', 'true']])
    expect(wrapper.find('.delete-attempt').exists()).toBe(false)
  })

  it('selects a tab on click', async () => {
    const attempts = useAttemptsStore()
    attempts.add()
    const wrapper = mountTabs()

    await wrapper.findAll('[role="tab"]')[0]!.trigger('click')
    expect(attempts.activeId).toBe('run-1')
    expect(tabs(wrapper)[0]!.selected).toBe('true')
  })
})
