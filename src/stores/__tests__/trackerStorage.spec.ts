import { beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useAttemptsStore } from '../attempts'
import { STORAGE_KEY, useEncountersStore, type Encounter } from '../encounters'
import { hasOwnRun, migrateSharedStorage, OLD_BACKUP_KEY, OLD_SHARE_KEY } from '../ownTracker'
import { PROGRESS_ATTEMPTS_KEY, PROGRESS_KEY, useProgressStore } from '../progress'
import { SETTINGS_KEY, useSettingsStore } from '../settings'
import { readSaved, setRunParam, writeSaved } from '../trackerStorage'

const pair: Encounter = {
  status: 'caught',
  players: [{ species: 'patrat', speciesId: 504 }, null],
}

beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
  setRunParam(null)
  setActivePinia(createPinia())
})

describe('tracker storage', () => {
  it('keeps the own tracker and each shared run apart', () => {
    writeSaved('k', 'own')
    setRunParam('A')
    expect(readSaved('k')).toBeNull()
    writeSaved('k', 'a')
    setRunParam('B')
    expect(readSaved('k')).toBeNull()

    setRunParam('A')
    expect(readSaved('k')).toBe('a')
    setRunParam(null)
    expect(readSaved('k')).toBe('own')
  })

  it("leaves the own tracker's older data alone while in a shared run", () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ 'route-1': pair }))
    localStorage.setItem(PROGRESS_KEY, JSON.stringify({ beaten: ['cheren'] }))
    setRunParam('A')
    expect(useEncountersStore().encounters).toEqual({})
    expect(useProgressStore().beaten).toEqual([])
    expect(hasOwnRun()).toBe(true)

    setRunParam(null)
    setActivePinia(createPinia())
    expect(Object.keys(useEncountersStore().encounters)).toEqual(['route-1'])
    expect(useProgressStore().beaten).toEqual(['cheren'])
  })
})

describe('moving out of the old shared storage', () => {
  beforeEach(() => {
    // The shared run's copy, where the own tracker now goes.
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({ runName: 'Shared' }))
    localStorage.setItem(PROGRESS_ATTEMPTS_KEY, JSON.stringify({ 'run-1': ['cheren', 'roxie'] }))
  })

  it('puts the own tracker back', () => {
    localStorage.setItem(OLD_SHARE_KEY, 'A')
    localStorage.setItem(
      OLD_BACKUP_KEY,
      JSON.stringify({
        settings: { runName: 'Mine' },
        attempts: [
          { id: 'run-1', name: 'Run 1' },
          { id: 'run-2', name: 'Run 2' },
        ],
        encounters: { 'run-1': { 'route-9': pair } },
        progress: { 'run-1': ['cheren'] },
      }),
    )
    migrateSharedStorage()

    expect(useSettingsStore().runName).toBe('Mine')
    expect(useAttemptsStore().attempts).toHaveLength(2)
    expect(Object.keys(useEncountersStore().encounters)).toEqual(['route-9'])
    expect(useProgressStore().beaten).toEqual(['cheren'])
    expect(localStorage.getItem(OLD_SHARE_KEY)).toBeNull()
    expect(localStorage.getItem(OLD_BACKUP_KEY)).toBeNull()
  })

  it("clears the shared run's copy when there was no own tracker", () => {
    localStorage.setItem(OLD_SHARE_KEY, 'A')
    migrateSharedStorage()
    expect(localStorage).toHaveLength(0)
  })

  it('changes nothing if the own tracker is unreadable, or not in a shared run', () => {
    migrateSharedStorage()
    expect(useProgressStore().beaten).toEqual(['cheren', 'roxie'])

    localStorage.setItem(OLD_SHARE_KEY, 'A')
    localStorage.setItem(OLD_BACKUP_KEY, '{nope')
    migrateSharedStorage()
    setActivePinia(createPinia())
    expect(useProgressStore().beaten).toEqual(['cheren', 'roxie'])
    expect(localStorage.getItem(OLD_SHARE_KEY)).toBeNull()
  })
})
