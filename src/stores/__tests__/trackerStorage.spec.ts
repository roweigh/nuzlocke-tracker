import { beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useAttemptsStore } from '../attempts'
import { STORAGE_KEY, useEncountersStore, type Encounter } from '../encounters'
import { hasOwnRun, migrateSharedStorage, OLD_BACKUP_KEY, OLD_SHARE_KEY } from '../ownTracker'
import { PROGRESS_ATTEMPTS_KEY, PROGRESS_KEY, useProgressStore } from '../progress'
import { SETTINGS_KEY, useSettingsStore } from '../settings'
import {
  currentPage,
  currentRun,
  migrateRunQuery,
  readSaved,
  routePath,
  setRunPath,
  writeSaved,
} from '../trackerStorage'

const pair: Encounter = {
  status: 'caught',
  players: [{ species: 'patrat', speciesId: 504 }, null],
}

beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
  window.history.replaceState(null, '', '/')
  setActivePinia(createPinia())
})

describe('tracker storage', () => {
  it('keeps the own tracker and each shared run apart', () => {
    writeSaved('k', 'own')
    setRunPath('A')
    expect(readSaved('k')).toBeNull()
    writeSaved('k', 'a')
    setRunPath('B')
    expect(readSaved('k')).toBeNull()

    setRunPath('A')
    expect(readSaved('k')).toBe('a')
    setRunPath(null)
    expect(readSaved('k')).toBe('own')
  })

  it("leaves the own tracker's older data alone while in a shared run", () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ 'route-1': pair }))
    localStorage.setItem(PROGRESS_KEY, JSON.stringify({ beaten: ['cheren'] }))
    setRunPath('A')
    expect(useEncountersStore().encounters).toEqual({})
    expect(useProgressStore().beaten).toEqual([])
    expect(hasOwnRun()).toBe(true)

    setRunPath(null)
    setActivePinia(createPinia())
    expect(Object.keys(useEncountersStore().encounters)).toEqual(['route-1'])
    expect(useProgressStore().beaten).toEqual(['cheren'])
  })
})

describe('run links', () => {
  it('reads the run from /run/<id>', () => {
    setRunPath('A')
    expect(window.location.pathname).toBe('/run/A')
    expect(currentRun()).toBe('A')
    setRunPath(null)
    expect(window.location.pathname).toBe('/')
    expect(currentRun()).toBeNull()
  })

  it('moves an older ?run=<id> link to /run/<id>', () => {
    window.history.replaceState(null, '', '/?run=A&x=1#top')
    migrateRunQuery()
    expect(window.location.pathname).toBe('/run/A')
    expect(window.location.search).toBe('?x=1')
    expect(window.location.hash).toBe('#top')
    expect(currentRun()).toBe('A')
  })

  it('leaves other addresses alone', () => {
    window.history.replaceState(null, '', '/?x=1')
    migrateRunQuery()
    expect(window.location.pathname).toBe('/')
    expect(window.location.search).toBe('?x=1')
    expect(currentRun()).toBeNull()
  })

  it('reads the page, in a shared run or not', () => {
    window.history.replaceState(null, '', '/run/A/graveyard')
    expect(currentRun()).toBe('A')
    expect(currentPage()).toBe('graveyard')
    window.history.replaceState(null, '', '/graveyard')
    expect(currentRun()).toBeNull()
    expect(currentPage()).toBe('graveyard')
    window.history.replaceState(null, '', '/run/A/box')
    expect(currentRun()).toBe('A')
    expect(currentPage()).toBe('box')
    window.history.replaceState(null, '', '/run/A')
    expect(currentPage()).toBe('')
  })

  it('keeps the page when joining or leaving a run', () => {
    window.history.replaceState(null, '', '/graveyard')
    setRunPath('A')
    expect(window.location.pathname).toBe('/run/A/graveyard')
    setRunPath(null)
    expect(window.location.pathname).toBe('/graveyard')
  })

  it('builds router paths', () => {
    expect(routePath(null, '')).toBe('/')
    expect(routePath(null, 'graveyard')).toBe('/graveyard')
    expect(routePath('A', '')).toBe('/run/A')
    expect(routePath('A', 'graveyard')).toBe('/run/A/graveyard')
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
