import { computed, ref, watch } from 'vue'
import { defineStore } from 'pinia'

export type EncounterStatus = 'caught' | 'fainted' | 'missed'

/** Where a caught pair is kept. */
export type Placement = 'party' | 'box'

/** Max pairs in the party (each player's party holds 6). */
export const PARTY_LIMIT = 6

/** One player's Pokémon in a soul-link pair. */
export interface PlayerPokemon {
  /** PokéAPI species slug, e.g. `patrat`. */
  species: string
  speciesId: number
  level?: number
  nature?: string
}

/** A soul-link encounter: one Pokémon per player, sharing a nickname and status. */
export interface Encounter {
  nickname?: string
  status: EncounterStatus
  /** `null` when that player has no Pokémon here (only allowed when status is `missed`). */
  players: [PlayerPokemon | null, PlayerPokemon | null]
  /** Only meaningful when status is `caught`. Missing on a caught pair means boxed. */
  placement?: Placement
}

/** Where a caught pair is, or `undefined` for fainted/missed pairs. */
export function placementOf(e: Encounter | undefined): Placement | undefined {
  return e?.status === 'caught' ? (e.placement ?? 'box') : undefined
}

export const STORAGE_KEY = 'nuzlocke-tracker:b2w2:soul-link:encounters'
/** Pre-soul-link single-Pokémon data; discarded on load. */
export const LEGACY_STORAGE_KEY = 'nuzlocke-tracker:b2w2:encounters'

const isEncounter = (v: unknown): v is Encounter =>
  !!v &&
  typeof v === 'object' &&
  Array.isArray((v as Encounter).players) &&
  (v as Encounter).players.length === 2

function load(): Record<string, Encounter> {
  try {
    localStorage.removeItem(LEGACY_STORAGE_KEY)
    const raw = localStorage.getItem(STORAGE_KEY)
    const parsed: unknown = raw ? JSON.parse(raw) : {}
    if (!parsed || typeof parsed !== 'object') return {}
    return Object.fromEntries(Object.entries(parsed).filter(([, v]) => isEncounter(v)))
  } catch {
    return {}
  }
}

/** One soul-link encounter per location, keyed by PokéAPI location slug. Saved to localStorage. */
export const useEncountersStore = defineStore('encounters', () => {
  const encounters = ref<Record<string, Encounter>>(load())

  watch(
    encounters,
    (value) => {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(value))
      } catch {
        // Storage full or blocked (private mode) — keep working in memory.
      }
    },
    { deep: true },
  )

  function get(slug: string): Encounter | undefined {
    return encounters.value[slug]
  }

  function save(slug: string, encounter: Encounter) {
    const copy = { ...encounter }
    if (copy.status !== 'caught') delete copy.placement
    encounters.value[slug] = copy
  }

  function remove(slug: string) {
    delete encounters.value[slug]
  }

  /** Number of caught pairs currently in the party. */
  const partyCount = computed(
    () => Object.values(encounters.value).filter((e) => placementOf(e) === 'party').length,
  )

  /** Whether another pair fits in the party; `exceptSlug`'s own party slot doesn't count. */
  function partyHasRoom(exceptSlug?: string): boolean {
    const own = exceptSlug && placementOf(encounters.value[exceptSlug]) === 'party' ? 1 : 0
    return partyCount.value - own < PARTY_LIMIT
  }

  /** Moves a caught pair between party and box. Returns false if not allowed. */
  function setPlacement(slug: string, placement: Placement): boolean {
    const e = encounters.value[slug]
    if (!e || e.status !== 'caught') return false
    if (placement === 'party' && !partyHasRoom(slug)) return false
    e.placement = placement
    return true
  }

  return { encounters, get, save, remove, partyCount, partyHasRoom, setPlacement }
})
