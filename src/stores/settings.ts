import { ref, watch } from 'vue'
import { defineStore } from 'pinia'

export const SETTINGS_KEY = 'nuzlocke-tracker:settings'

interface Settings {
  playerNames: [string, string]
}

const defaults = (): Settings => ({ playerNames: ['Player 1', 'Player 2'] })

function load(): Settings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY)
    const parsed = raw ? (JSON.parse(raw) as Partial<Settings>) : {}
    const names = parsed.playerNames
    return {
      playerNames:
        Array.isArray(names) && names.length === 2
          ? [String(names[0]), String(names[1])]
          : defaults().playerNames,
    }
  } catch {
    return defaults()
  }
}

/** App settings (soul-link player names), saved to localStorage. */
export const useSettingsStore = defineStore('settings', () => {
  const initial = load()
  const playerNames = ref<[string, string]>(initial.playerNames)

  watch(
    playerNames,
    (value) => {
      try {
        localStorage.setItem(SETTINGS_KEY, JSON.stringify({ playerNames: value }))
      } catch {
        // Storage blocked — keep working in memory.
      }
    },
    { deep: true },
  )

  /** Player name for display, falling back to "Player N" when left blank. */
  function displayName(i: 0 | 1): string {
    return playerNames.value[i].trim() || `Player ${i + 1}`
  }

  return { playerNames, displayName }
})
