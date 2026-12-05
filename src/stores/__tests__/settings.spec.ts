import { beforeEach, describe, expect, it } from 'vitest'
import { nextTick } from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import { SETTINGS_KEY, useSettingsStore } from '../settings'

beforeEach(() => {
  localStorage.clear()
  setActivePinia(createPinia())
})

describe('settings store', () => {
  it('defaults to Player 1 / Player 2', () => {
    const settings = useSettingsStore()
    expect(settings.playerNames).toEqual(['Player 1', 'Player 2'])
    expect(settings.displayName(1)).toBe('Player 2')
  })

  it('persists player names', async () => {
    useSettingsStore().playerNames[0] = 'Roy'
    await nextTick()

    expect(JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? '{}')).toEqual({
      playerNames: ['Roy', 'Player 2'],
    })

    setActivePinia(createPinia())
    expect(useSettingsStore().displayName(0)).toBe('Roy')
  })

  it('falls back to a default name when blank', () => {
    const settings = useSettingsStore()
    settings.playerNames[1] = '   '
    expect(settings.displayName(1)).toBe('Player 2')
  })

  it('ignores invalid saved data', () => {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({ playerNames: ['only one'] }))
    expect(useSettingsStore().playerNames).toEqual(['Player 1', 'Player 2'])
  })
})
