import { beforeEach, describe, expect, it } from 'vitest'
import { nextTick } from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import { PROGRESS_KEY, useProgressStore } from '../progress'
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
    expect(JSON.parse(localStorage.getItem(PROGRESS_KEY) ?? '{}')).toEqual({ beaten: ['roxie'] })

    setActivePinia(createPinia())
    expect(useProgressStore().isBeaten('roxie')).toBe(true)
  })

  it('ignores corrupt saved data', () => {
    localStorage.setItem(PROGRESS_KEY, '{nope')
    expect(useProgressStore().beaten).toEqual([])
  })
})
