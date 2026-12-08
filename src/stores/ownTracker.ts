import { isEmpty, type SharedState } from '@/sync/snapshot'
import { ATTEMPTS_KEY } from './attempts'
import { ATTEMPTS_STORAGE_KEY, parseAllEncounters, STORAGE_KEY } from './encounters'
import { parseAllProgress, PROGRESS_ATTEMPTS_KEY, PROGRESS_KEY } from './progress'
import { SETTINGS_KEY } from './settings'

/** Before shared runs had their own storage: the run this browser was in… */
export const OLD_SHARE_KEY = 'nuzlocke-tracker:share'
/** …and its own data, set aside meanwhile. */
export const OLD_BACKUP_KEY = 'nuzlocke-tracker:backup'

// This browser's own tracker: always in localStorage, whatever the page is showing.

const parse = (key: string): unknown => JSON.parse(localStorage.getItem(key) ?? 'null')

/** Whether it has anything worth keeping (see `isEmpty`). */
export function hasOwnRun(): boolean {
  try {
    // Data in an older format, not migrated yet.
    if (localStorage.getItem(STORAGE_KEY) || localStorage.getItem(PROGRESS_KEY)) return true
    return !isEmpty({
      encounters: parseAllEncounters(parse(ATTEMPTS_STORAGE_KEY)),
      progress: parseAllProgress(parse(PROGRESS_ATTEMPTS_KEY)),
    })
  } catch {
    return false
  }
}

export function clearOwnRun() {
  try {
    for (const key of [
      SETTINGS_KEY,
      ATTEMPTS_KEY,
      ATTEMPTS_STORAGE_KEY,
      PROGRESS_ATTEMPTS_KEY,
      STORAGE_KEY,
      PROGRESS_KEY,
    ]) {
      localStorage.removeItem(key)
    }
  } catch {
    // Storage blocked: nothing was saved.
  }
}

/**
 * Shared runs used to be saved over the own tracker, which was set aside. For a browser that was in
 * one: puts the own tracker back, or clears the shared run's copy if there was none. Run this before
 * the stores load.
 */
export function migrateSharedStorage() {
  try {
    if (localStorage.getItem(OLD_SHARE_KEY) === null) return
    const raw = localStorage.getItem(OLD_BACKUP_KEY)
    if (raw === null) {
      clearOwnRun()
      localStorage.removeItem(OLD_SHARE_KEY)
      return
    }
    let own: Partial<SharedState> | null = null
    try {
      own = JSON.parse(raw) as Partial<SharedState> | null
    } catch {
      // Unreadable: leave everything as it is.
    }
    if (own && typeof own === 'object') {
      // The stores validate these when they load.
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(own.settings ?? {}))
      localStorage.setItem(ATTEMPTS_KEY, JSON.stringify({ attempts: own.attempts ?? [] }))
      localStorage.setItem(ATTEMPTS_STORAGE_KEY, JSON.stringify(own.encounters ?? {}))
      localStorage.setItem(PROGRESS_ATTEMPTS_KEY, JSON.stringify(own.progress ?? {}))
      localStorage.removeItem(OLD_BACKUP_KEY)
    }
    localStorage.removeItem(OLD_SHARE_KEY)
  } catch {
    // Storage blocked or full: tried again next time.
  }
}
