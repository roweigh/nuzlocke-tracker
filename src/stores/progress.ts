import { computed, ref, watch } from 'vue'
import { acceptHMRUpdate, defineStore } from 'pinia'
import { B2W2_LEVEL_CAPS } from '@/data/progression/b2w2LevelCaps'
import { FIRST_ATTEMPT_ID, useAttemptsStore } from './attempts'
import { currentRun, readSaved, writeSaved } from './trackerStorage'

/** Beaten bosses for every attempt: { [attemptId]: bossId[] }. */
export const PROGRESS_ATTEMPTS_KEY = 'nuzlocke-tracker:b2w2:soul-link:progress-attempts'
/** Single-attempt progress from before attempts existed; migrated into the first attempt. */
export const PROGRESS_KEY = 'nuzlocke-tracker:b2w2:soul-link:progress'

const strings = (v: unknown): string[] =>
  Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []

/** Every attempt's beaten bosses, from untrusted data (saved JSON or a shared run). */
export function parseAllProgress(parsed: unknown): Record<string, string[]> {
  if (!parsed || typeof parsed !== 'object') return {}
  return Object.fromEntries(Object.entries(parsed).map(([id, beaten]) => [id, strings(beaten)]))
}

function load(): Record<string, string[]> {
  try {
    const raw = readSaved(PROGRESS_ATTEMPTS_KEY)
    if (raw) return parseAllProgress(JSON.parse(raw))
    if (currentRun()) return {} // a shared run: the older data below is the own tracker's
    const old = localStorage.getItem(PROGRESS_KEY)
    if (!old) return {}
    localStorage.removeItem(PROGRESS_KEY)
    return { [FIRST_ATTEMPT_ID]: strings((JSON.parse(old) as { beaten?: unknown })?.beaten) }
  } catch {
    return {}
  }
}

/**
 * Which bosses (gym leaders, Elite Four, Champion) have been beaten, per attempt. Everything here
 * reads and writes the selected attempt. Saved on this device.
 */
export const useProgressStore = defineStore('progress', () => {
  const attempts = useAttemptsStore()
  const all = ref<Record<string, string[]>>(load())

  watch(
    all,
    (value) => {
      try {
        writeSaved(PROGRESS_ATTEMPTS_KEY, JSON.stringify(value))
      } catch {
        // Storage full or blocked — keep working in memory.
      }
    },
    { deep: true },
  )

  // A deleted attempt's progress goes with it.
  watch(
    () => attempts.attempts.map((a) => a.id),
    (ids) => {
      for (const id of Object.keys(all.value)) if (!ids.includes(id)) delete all.value[id]
    },
  )

  /** The selected attempt's beaten bosses. */
  const beaten = computed(() => all.value[attempts.activeId] ?? [])

  const isBeaten = (id: string) => beaten.value.includes(id)

  function toggle(id: string) {
    all.value[attempts.activeId] = isBeaten(id)
      ? beaten.value.filter((b) => b !== id)
      : [...beaten.value, id]
  }

  /** The first boss (in battle order) not yet beaten: the level cap to stay under. */
  const nextCap = computed(() => B2W2_LEVEL_CAPS.find((c) => !isBeaten(c.id)) ?? null)

  /** Replaces every attempt's progress (e.g. from a shared run). */
  function replaceAll(next: Record<string, string[]>) {
    all.value = { ...next }
  }

  /** Loads the saved progress again (after switching between the own tracker and a shared run). */
  const reload = () => replaceAll(load())

  return { all, replaceAll, reload, beaten, isBeaten, toggle, nextCap }
})

// Hot-reload this store in dev (otherwise new actions only appear after a full page reload).
if (import.meta.hot) import.meta.hot.accept(acceptHMRUpdate(useProgressStore, import.meta.hot))
