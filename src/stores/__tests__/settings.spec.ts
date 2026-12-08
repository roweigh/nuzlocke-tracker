import { beforeEach, describe, expect, it } from 'vitest'
import { nextTick } from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import { DEFAULT_RUN_NAME, SETTINGS_KEY, useSettingsStore } from '../settings'

beforeEach(() => {
  localStorage.clear()
  setActivePinia(createPinia())
})

describe('settings store', () => {
  it('defaults to a soul link with Player 1 / Player 2 and the current run name', () => {
    const settings = useSettingsStore()
    expect(settings.playerNames).toEqual(['Player 1', 'Player 2'])
    expect(settings.displayName(1)).toBe('Player 2')
    expect(settings.soulLink).toBe(true)
    expect(settings.randomized).toBe(false)
    expect(settings.levelRanking).toBe(false)
    expect(settings.teamRanking).toBe('closest')
    expect(settings.players).toEqual([0, 1])
    expect(settings.runName).toBe(DEFAULT_RUN_NAME)
  })

  it('persists names, soul link and run name', async () => {
    const settings = useSettingsStore()
    settings.playerNames[0] = 'Roy'
    settings.soulLink = false
    settings.randomized = true
    settings.levelRanking = true
    settings.teamRanking = 'coverage'
    settings.runName = 'Roy solo'
    await nextTick()

    expect(JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? '{}')).toEqual({
      playerNames: ['Roy', 'Player 2'],
      soulLink: false,
      randomized: true,
      levelRanking: true,
      teamRanking: 'coverage',
      runName: 'Roy solo',
    })

    setActivePinia(createPinia())
    const reloaded = useSettingsStore()
    expect(reloaded.displayName(0)).toBe('Roy')
    expect(reloaded.soulLink).toBe(false)
    expect(reloaded.randomized).toBe(true)
    expect(reloaded.levelRanking).toBe(true)
    expect(reloaded.teamRanking).toBe('coverage')
    expect(reloaded.runName).toBe('Roy solo')
  })

  it('has only player 1 when not a soul link', () => {
    const settings = useSettingsStore()
    settings.soulLink = false
    expect(settings.players).toEqual([0])
  })

  it('loads older saves (names only) with the new defaults', () => {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({ playerNames: ['Roy', 'Sam'] }))
    const settings = useSettingsStore()
    expect(settings.playerNames).toEqual(['Roy', 'Sam'])
    expect(settings.soulLink).toBe(true)
    expect(settings.levelRanking).toBe(false)
    expect(settings.runName).toBe(DEFAULT_RUN_NAME)
  })

  it('falls back to a default name when blank', () => {
    const settings = useSettingsStore()
    settings.playerNames[1] = '   '
    expect(settings.displayName(1)).toBe('Player 2')
  })

  it('ignores invalid saved data', () => {
    localStorage.setItem(
      SETTINGS_KEY,
      JSON.stringify({ playerNames: ['only one'], soulLink: 'yes', runName: '  ' }),
    )
    const settings = useSettingsStore()
    expect(settings.playerNames).toEqual(['Player 1', 'Player 2'])
    expect(settings.soulLink).toBe(true)
    expect(settings.runName).toBe(DEFAULT_RUN_NAME)
  })
})
