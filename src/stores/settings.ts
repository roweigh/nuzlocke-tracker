import { computed, ref, watch } from 'vue'
import { acceptHMRUpdate, defineStore } from 'pinia'
import { readSaved, writeSaved } from './trackerStorage'

export const SETTINGS_KEY = 'nuzlocke-tracker:settings'

/** How "Suggest team" orders valid teams. */
export type TeamRanking = 'level' | 'closest' | 'coverage'

/** Name of the (current) run until it's renamed. */
export const DEFAULT_RUN_NAME = 'Unova — Black 2 / White 2'

export interface Settings {
  playerNames: [string, string]
  /** Soul link (two players, linked encounters) or a regular single-player nuzlocke. */
  soulLink: boolean
  /** Randomizer run: boss teams and per-location Pokémon don't apply, so they're hidden. */
  randomized: boolean
  /** Offers the (experimental) highest level ranking in Suggested teams. */
  levelRanking: boolean
  /** The ranking picked in Suggested teams ('level' only applies with `levelRanking` on). */
  teamRanking: TeamRanking
  runName: string
}

const defaults = (): Settings => ({
  playerNames: ['Player 1', 'Player 2'],
  soulLink: true,
  randomized: false,
  levelRanking: false,
  teamRanking: 'closest',
  runName: DEFAULT_RUN_NAME,
})

function load(): Settings {
  try {
    const raw = readSaved(SETTINGS_KEY)
    return parseSettings(raw ? JSON.parse(raw) : {})
  } catch {
    return defaults()
  }
}

/** Valid settings from untrusted data (saved JSON or a shared run), with defaults for the rest. */
export function parseSettings(value: unknown): Settings {
  try {
    const parsed = (value && typeof value === 'object' ? value : {}) as Partial<Settings>
    const d = defaults()
    const names = parsed.playerNames
    return {
      playerNames:
        Array.isArray(names) && names.length === 2
          ? [String(names[0]), String(names[1])]
          : d.playerNames,
      soulLink: typeof parsed.soulLink === 'boolean' ? parsed.soulLink : d.soulLink,
      randomized: typeof parsed.randomized === 'boolean' ? parsed.randomized : d.randomized,
      levelRanking: typeof parsed.levelRanking === 'boolean' ? parsed.levelRanking : d.levelRanking,
      teamRanking:
        parsed.teamRanking === 'level' ||
        parsed.teamRanking === 'closest' ||
        parsed.teamRanking === 'coverage'
          ? parsed.teamRanking
          : d.teamRanking,
      runName:
        typeof parsed.runName === 'string' && parsed.runName.trim() ? parsed.runName : d.runName,
    }
  } catch {
    return defaults()
  }
}

/** Run settings (name, soul link, player names), saved on this device. */
export const useSettingsStore = defineStore('settings', () => {
  const initial = load()
  const playerNames = ref<[string, string]>(initial.playerNames)
  const soulLink = ref(initial.soulLink)
  const randomized = ref(initial.randomized)
  const levelRanking = ref(initial.levelRanking)
  const teamRanking = ref<TeamRanking>(initial.teamRanking)
  const runName = ref(initial.runName)

  watch(
    [playerNames, soulLink, randomized, levelRanking, teamRanking, runName],
    () => {
      try {
        writeSaved(
          SETTINGS_KEY,
          JSON.stringify({
            playerNames: playerNames.value,
            soulLink: soulLink.value,
            randomized: randomized.value,
            levelRanking: levelRanking.value,
            teamRanking: teamRanking.value,
            runName: runName.value,
          }),
        )
      } catch {
        // Storage blocked — keep working in memory.
      }
    },
    { deep: true },
  )

  /** The players in this run: both for a soul link, just player 1 otherwise. */
  const players = computed<(0 | 1)[]>(() => (soulLink.value ? [0, 1] : [0]))

  /** Player name for display, falling back to "Player N" when left blank. */
  function displayName(i: 0 | 1): string {
    return playerNames.value[i].trim() || `Player ${i + 1}`
  }

  /** Replaces every setting (e.g. from a shared run). */
  function replace(next: Settings) {
    playerNames.value = [...next.playerNames]
    soulLink.value = next.soulLink
    randomized.value = next.randomized
    levelRanking.value = next.levelRanking
    teamRanking.value = next.teamRanking
    runName.value = next.runName
  }

  /** Loads the saved settings again (after switching between the own tracker and a shared run). */
  const reload = () => replace(load())

  return {
    playerNames,
    soulLink,
    randomized,
    levelRanking,
    teamRanking,
    runName,
    players,
    displayName,
    replace,
    reload,
  }
})

// Hot-reload this store in dev (otherwise new actions only appear after a full page reload).
if (import.meta.hot) import.meta.hot.accept(acceptHMRUpdate(useSettingsStore, import.meta.hot))
