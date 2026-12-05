import { beforeEach, describe, expect, it } from 'vitest'
import { nextTick } from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import { PROGRESS_ATTEMPTS_KEY, PROGRESS_KEY, useProgressStore } from '../progress'
import { useAttemptsStore } from '../attempts'
import { B2W2_LEVEL_CAPS } from '@/data/progression/b2w2LevelCaps'

beforeEach(() => {
  localStorage.clear()
  setActivePinia(createPinia())
})

describe('progress store', () => {
  it('toggles beaten bosses and advances the next cap', () => {
    const store = useProgressStore()
    expect(store.nextCap).toMatchObject({ name: 'Cheren', level: 13 })

    store.toggle('cheren')
    expect(store.isBeaten('cheren')).toBe(true)
    expect(store.nextCap).toMatchObject({ name: 'Roxie', level: 18 })

    store.toggle('cheren')
    expect(store.isBeaten('cheren')).toBe(false)
    expect(store.nextCap?.name).toBe('Cheren')
  })

  it('has no next cap once everyone is beaten', () => {
    const store = useProgressStore()
    for (const c of B2W2_LEVEL_CAPS) store.toggle(c.id)
    expect(store.nextCap).toBeNull()
  })

  it('persists to and loads from localStorage', async () => {
    useProgressStore().toggle('roxie')
    await nextTick()
    expect(JSON.parse(localStorage.getItem(PROGRESS_ATTEMPTS_KEY) ?? '{}')).toEqual({
      'run-1': ['roxie'],
    })

    setActivePinia(createPinia())
    expect(useProgressStore().isBeaten('roxie')).toBe(true)
  })

  it('moves older single-attempt progress into Run 1', () => {
    localStorage.setItem(PROGRESS_KEY, JSON.stringify({ beaten: ['cheren'] }))
    expect(useProgressStore().isBeaten('cheren')).toBe(true)
    expect(localStorage.getItem(PROGRESS_KEY)).toBeNull()
  })

  it('tracks beaten bosses per attempt', () => {
    const progress = useProgressStore()
    const attempts = useAttemptsStore()
    progress.toggle('cheren')
    expect(progress.nextCap?.name).toBe('Roxie')

    attempts.add()
    expect(progress.isBeaten('cheren')).toBe(false)
    expect(progress.nextCap?.name).toBe('Cheren')

    attempts.select('run-1')
    expect(progress.nextCap?.name).toBe('Roxie')
  })

  it("drops a deleted attempt's progress", async () => {
    const progress = useProgressStore()
    const attempts = useAttemptsStore()
    progress.toggle('cheren')
    attempts.add()
    progress.toggle('roxie')

    attempts.remove('run-2')
    await nextTick()
    expect(JSON.parse(localStorage.getItem(PROGRESS_ATTEMPTS_KEY) ?? '{}')).toEqual({
      'run-1': ['cheren'],
    })
  })

  it('ignores corrupt saved data', () => {
    localStorage.setItem(PROGRESS_KEY, '{nope')
    expect(useProgressStore().beaten).toEqual([])
  })
})
