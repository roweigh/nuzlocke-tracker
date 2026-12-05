import { computed, ref, watch } from 'vue'
import { defineStore } from 'pinia'
import { B2W2_LEVEL_CAPS } from '@/data/progression/b2w2LevelCaps'

export const PROGRESS_KEY = 'nuzlocke-tracker:b2w2:soul-link:progress'

function load(): string[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(PROGRESS_KEY) ?? '{}')
    const beaten = (parsed as { beaten?: unknown })?.beaten
    return Array.isArray(beaten) ? beaten.filter((v): v is string => typeof v === 'string') : []
  } catch {
    return []
  }
}

/** Which bosses (gym leaders, Elite Four, Champion) have been beaten. Saved to localStorage. */
export const useProgressStore = defineStore('progress', () => {
  const beaten = ref<string[]>(load())

  watch(
    beaten,
    (value) => {
      try {
        localStorage.setItem(PROGRESS_KEY, JSON.stringify({ beaten: value }))
      } catch {
        // Storage full or blocked — keep working in memory.
      }
    },
    { deep: true },
  )

  const isBeaten = (id: string) => beaten.value.includes(id)

  function toggle(id: string) {
    beaten.value = isBeaten(id) ? beaten.value.filter((b) => b !== id) : [...beaten.value, id]
  }

  /** The first boss (in battle order) not yet beaten: the level cap to stay under. */
  const nextCap = computed(() => B2W2_LEVEL_CAPS.find((c) => !isBeaten(c.id)) ?? null)

  return { beaten, isBeaten, toggle, nextCap }
})
