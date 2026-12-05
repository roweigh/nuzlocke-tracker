import { beforeEach, describe, expect, it } from 'vitest'
import { nextTick } from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import { ATTEMPTS_KEY, useAttemptsStore } from '../attempts'

beforeEach(() => {
  localStorage.clear()
  setActivePinia(createPinia())
})

describe('attempts store', () => {
  it('starts with Run 1 selected', () => {
    const attempts = useAttemptsStore()
    expect(attempts.attempts).toEqual([{ id: 'run-1', name: 'Run 1' }])
    expect(attempts.activeId).toBe('run-1')
    expect(attempts.active.name).toBe('Run 1')
  })

  it('adds the next run and selects it', () => {
    const attempts = useAttemptsStore()
    const added = attempts.add()

    expect(added).toEqual({ id: 'run-2', name: 'Run 2' })
    expect(attempts.attempts.map((a) => a.name)).toEqual(['Run 1', 'Run 2'])
    expect(attempts.activeId).toBe('run-2')
  })

  it('switches between attempts (ignoring unknown ids)', () => {
    const attempts = useAttemptsStore()
    attempts.add()
    attempts.select('run-1')
    expect(attempts.activeId).toBe('run-1')
    attempts.select('nope')
    expect(attempts.activeId).toBe('run-1')
  })

  it('deletes a run, keeping the other names, and never reuses a number', () => {
    const attempts = useAttemptsStore()
    attempts.add()
    attempts.add() // Run 3, selected
    attempts.select('run-1')

    expect(attempts.remove('run-2')).toBe(true)
    expect(attempts.attempts.map((a) => a.name)).toEqual(['Run 1', 'Run 3'])
    expect(attempts.activeId).toBe('run-1') // unchanged
    expect(attempts.add().name).toBe('Run 4')
  })

  it('selects a neighbour when the selected run is deleted', () => {
    const attempts = useAttemptsStore()
    attempts.add()
    attempts.add() // Run 3, selected
    attempts.remove('run-3')
    expect(attempts.activeId).toBe('run-2') // left neighbour

    attempts.select('run-1')
    attempts.remove('run-1')
    expect(attempts.activeId).toBe('run-2') // first: the right neighbour
  })

  it('never deletes the last run', () => {
    const attempts = useAttemptsStore()
    expect(attempts.remove('run-1')).toBe(false)
    expect(attempts.attempts).toHaveLength(1)
    expect(attempts.remove('nope')).toBe(false)
  })

  it('persists and loads back', async () => {
    useAttemptsStore().add()
    await nextTick()
    expect(JSON.parse(localStorage.getItem(ATTEMPTS_KEY) ?? '{}')).toEqual({
      attempts: [
        { id: 'run-1', name: 'Run 1' },
        { id: 'run-2', name: 'Run 2' },
      ],
      activeId: 'run-2',
    })

    setActivePinia(createPinia())
    const reloaded = useAttemptsStore()
    expect(reloaded.attempts).toHaveLength(2)
    expect(reloaded.activeId).toBe('run-2')
  })

  it('ignores corrupt saved data', () => {
    localStorage.setItem(ATTEMPTS_KEY, '{nope')
    expect(useAttemptsStore().attempts).toEqual([{ id: 'run-1', name: 'Run 1' }])
  })
})
