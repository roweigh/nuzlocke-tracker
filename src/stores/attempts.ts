import { ref, watch, type Ref } from 'vue'
import { acceptHMRUpdate, defineStore } from 'pinia'
import { persist, readSaved } from './trackerStorage'

export const ATTEMPTS_KEY = 'nuzlocke-tracker:b2w2:attempts'

/** The first attempt; older single-attempt data migrates into it. */
export const FIRST_ATTEMPT_ID = 'run-1'

export interface Attempt {
  id: string
  name: string
}

interface Saved {
  attempts: Attempt[]
  activeId: string
}

const defaults = (): Saved => ({
  attempts: [{ id: FIRST_ATTEMPT_ID, name: 'Run 1' }],
  activeId: FIRST_ATTEMPT_ID,
})

/** Well-formed attempts from untrusted data (may be empty). */
export function parseAttempts(value: unknown): Attempt[] {
  return Array.isArray(value)
    ? value
        .filter(
          (a): a is Attempt =>
            !!a && typeof a === 'object' && typeof a.id === 'string' && typeof a.name === 'string',
        )
        .map((a) => ({ id: a.id, name: a.name }))
    : []
}

function load(): Saved {
  try {
    const parsed = JSON.parse(readSaved(ATTEMPTS_KEY) ?? 'null') as Partial<Saved> | null
    const attempts = parseAttempts(parsed?.attempts)
    if (!attempts.length) return defaults()
    const activeId = attempts.some((a) => a.id === parsed?.activeId)
      ? parsed!.activeId!
      : attempts[0]!.id
    return { attempts, activeId }
  } catch {
    return defaults()
  }
}

/** The run's attempts ("Run 1", "Run 2", …) and which one is selected. Saved on this device. */
export const useAttemptsStore = defineStore('attempts', () => {
  const initial = load()
  const attempts = ref<Attempt[]>(initial.attempts)
  const activeId = ref(initial.activeId)

  persist(ATTEMPTS_KEY, () => ({ attempts: attempts.value, activeId: activeId.value }))

  function select(id: string) {
    if (attempts.value.some((a) => a.id === id)) activeId.value = id
  }

  /** Adds the next "Run N" (one past the highest so far) and switches to it. */
  function add(): Attempt {
    const numbers = attempts.value.map((a) => Number(a.id.match(/^run-(\d+)$/)?.[1] ?? 0))
    let n = Math.max(0, ...numbers) + 1
    while (attempts.value.some((a) => a.id === `run-${n}`)) n++
    const attempt = { id: `run-${n}`, name: `Run ${n}` }
    attempts.value = [...attempts.value, attempt]
    activeId.value = attempt.id
    return attempt
  }

  /**
   * Deletes an attempt (never the last one). If it was selected, its left neighbour is selected
   * (or the right one if it was first). Its encounters and progress are dropped by those stores.
   */
  function remove(id: string): boolean {
    const i = attempts.value.findIndex((a) => a.id === id)
    if (i < 0 || attempts.value.length <= 1) return false
    const rest = attempts.value.filter((a) => a.id !== id)
    if (activeId.value === id) activeId.value = rest[Math.max(0, i - 1)]!.id
    attempts.value = rest
    return true
  }

  /**
   * Replaces the tab list (e.g. from a shared run). The selection is per device: it stays put if
   * that run still exists, else the first run is selected. An empty list falls back to "Run 1".
   */
  function replace(next: Attempt[]) {
    const list = next.length ? next : defaults().attempts
    attempts.value = list
    if (!list.some((a) => a.id === activeId.value)) activeId.value = list[0]!.id
  }

  /** Loads the saved attempts again (after switching between the own tracker and a shared run). */
  function reload() {
    const saved = load()
    attempts.value = saved.attempts
    activeId.value = saved.activeId
  }

  return { attempts, activeId, select, add, remove, replace, reload }
})

/** Drops a deleted attempt's entry from a store's `{ [attemptId]: data }`. */
export function dropDeletedAttempts(all: Ref<Record<string, unknown>>) {
  const attempts = useAttemptsStore()
  watch(
    () => attempts.attempts.map((a) => a.id),
    (ids) => {
      for (const id of Object.keys(all.value)) if (!ids.includes(id)) delete all.value[id]
    },
  )
}

// Hot-reload this store in dev (otherwise new actions only appear after a full page reload).
if (import.meta.hot) import.meta.hot.accept(acceptHMRUpdate(useAttemptsStore, import.meta.hot))
