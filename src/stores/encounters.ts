import { computed, ref, watch } from 'vue'
import { acceptHMRUpdate, defineStore } from 'pinia'
import { getPokemonTypes } from '@/api/pokeapi'
import { useSettingsStore } from './settings'
import { FIRST_ATTEMPT_ID, useAttemptsStore } from './attempts'
import { currentRun, readSaved, writeSaved } from './trackerStorage'

export type EncounterStatus = 'caught' | 'fainted' | 'missed'

/** Where a caught pair is kept. */
export type Placement = 'party' | 'box'
/** A row quick action: kill the pair, or catch it into the box or party. */
export type Outcome = 'fainted' | Placement

/** Max pairs in the party (each player's party holds 6). */
export const PARTY_LIMIT = 6

/** One player's Pokémon in a soul-link pair. */
export interface PlayerPokemon {
  /** PokéAPI species slug, e.g. `patrat`. */
  species: string
  speciesId: number
  level?: number
  nature?: string
  /** Gen V primary (slot 1) type, e.g. `water`. Used for the dupe-type clause. */
  primaryType?: string
  /** Set (true) only for shiny Pokémon. */
  shiny?: boolean
}

/** A soul-link encounter: one Pokémon per player, sharing a nickname and status. */
export interface Encounter {
  nickname?: string
  status: EncounterStatus
  /** `null` when that player has no Pokémon here (only allowed when status is `missed`). */
  players: [PlayerPokemon | null, PlayerPokemon | null]
  /** Only meaningful when status is `caught`. Missing on a caught pair means boxed. */
  placement?: Placement
  /** When the pair joined the party (ms timestamp); orders the party slots. Set by the store. */
  partySince?: number
  /**
   * Soul link: which player's Pokémon actually fainted (both die), or 'shared' responsibility.
   * Only meaningful when status is `fainted`.
   */
  faintedBy?: 0 | 1 | 'shared'
}

/** Where a caught pair is, or `undefined` for fainted/missed pairs. */
export function placementOf(e: Encounter | undefined): Placement | undefined {
  return e?.status === 'caught' ? (e.placement ?? 'box') : undefined
}

/**
 * Returns `next` with `partySince` set correctly: kept from `prev` if the pair was already in the
 * party, stamped now if it just joined, removed if it isn't in the party.
 */
function withPartySince(prev: Encounter | undefined, next: Encounter): Encounter {
  const copy = { ...next }
  if (placementOf(copy) === 'party') {
    copy.partySince =
      placementOf(prev) === 'party' && prev?.partySince !== undefined ? prev.partySince : Date.now()
  } else {
    delete copy.partySince
  }
  return copy
}

/** Encounters for every attempt: { [attemptId]: { [locationSlug]: Encounter } }. */
export const ATTEMPTS_STORAGE_KEY = 'nuzlocke-tracker:b2w2:soul-link:attempts'
/** Single-attempt data from before attempts existed; migrated into the first attempt on load. */
export const STORAGE_KEY = 'nuzlocke-tracker:b2w2:soul-link:encounters'
/** Pre-soul-link single-Pokémon data; discarded on load. */
export const LEGACY_STORAGE_KEY = 'nuzlocke-tracker:b2w2:encounters'

const STATUSES: readonly EncounterStatus[] = ['caught', 'fainted', 'missed']

const isEncounter = (v: unknown): v is Encounter =>
  !!v &&
  typeof v === 'object' &&
  STATUSES.includes((v as Encounter).status) &&
  Array.isArray((v as Encounter).players) &&
  (v as Encounter).players.length === 2

type Encounters = Record<string, Encounter>

/** Keeps only well-formed encounters from parsed JSON. */
function validEncounters(parsed: unknown): Encounters {
  if (!parsed || typeof parsed !== 'object') return {}
  return Object.fromEntries(Object.entries(parsed).filter(([, v]) => isEncounter(v)))
}

/** Every attempt's well-formed encounters, from untrusted data (saved JSON or a shared run). */
export function parseAllEncounters(parsed: unknown): Record<string, Encounters> {
  if (!parsed || typeof parsed !== 'object') return {}
  return Object.fromEntries(
    Object.entries(parsed).map(([id, encounters]) => [id, validEncounters(encounters)]),
  )
}

function load(): Record<string, Encounters> {
  try {
    const raw = readSaved(ATTEMPTS_STORAGE_KEY)
    if (raw) return parseAllEncounters(JSON.parse(raw))
    if (currentRun()) return {} // a shared run: the older data below is the own tracker's
    localStorage.removeItem(LEGACY_STORAGE_KEY)
    // Older single-attempt data becomes the first attempt.
    const old = localStorage.getItem(STORAGE_KEY)
    if (!old) return {}
    localStorage.removeItem(STORAGE_KEY)
    return { [FIRST_ATTEMPT_ID]: validEncounters(JSON.parse(old)) }
  } catch {
    return {}
  }
}

/**
 * One soul-link encounter per location (keyed by PokéAPI location slug), per attempt. Everything
 * here reads and writes the selected attempt (see the attempts store). Saved on this device.
 */
export const useEncountersStore = defineStore('encounters', () => {
  const attempts = useAttemptsStore()
  const all = ref<Record<string, Encounters>>(load())

  // Every attempt gets its (possibly empty) encounter map as soon as it's selected.
  watch(
    () => attempts.activeId,
    (id) => {
      all.value[id] ??= {}
    },
    { immediate: true, flush: 'sync' },
  )

  /** The selected attempt's encounters. */
  const encounters = computed(() => all.value[attempts.activeId]!)

  /** Every encounter across all attempts (for global stats). */
  const allEncounters = computed(() =>
    Object.values(all.value).flatMap((byLocation) => Object.values(byLocation)),
  )

  // A deleted attempt's encounters go with it.
  watch(
    () => attempts.attempts.map((a) => a.id),
    (ids) => {
      for (const id of Object.keys(all.value)) if (!ids.includes(id)) delete all.value[id]
    },
  )

  watch(
    all,
    (value) => {
      try {
        writeSaved(ATTEMPTS_STORAGE_KEY, JSON.stringify(value))
      } catch {
        // Storage full or blocked (private mode) — keep working in memory.
      }
    },
    { deep: true },
  )

  /** Replaces every attempt's encounters (e.g. from a shared run). */
  function replaceAll(next: Record<string, Encounters>) {
    const copy = { ...next }
    for (const a of attempts.attempts) copy[a.id] ??= {}
    all.value = copy
  }

  /** Loads the saved encounters again (call after reloading the attempts). */
  const reload = () => replaceAll(load())

  function get(slug: string): Encounter | undefined {
    return encounters.value[slug]
  }

  function save(slug: string, encounter: Encounter) {
    const copy = { ...encounter }
    if (copy.status !== 'caught') delete copy.placement
    if (copy.status !== 'fainted') delete copy.faintedBy
    encounters.value[slug] = withPartySince(encounters.value[slug], copy)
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

  /**
   * Why the pair at `slug` can't join the party, or null if it can. Only a full party blocks;
   * dupe-type clashes are allowed and flagged in the party strips (see `partyTypeDuplicates`).
   */
  function partyBlockReason(slug: string): string | null {
    return partyHasRoom(slug) ? null : `Party is full (${PARTY_LIMIT}/${PARTY_LIMIT})`
  }

  /** Moves a caught pair between party and box. Returns false if not allowed. */
  function setPlacement(slug: string, placement: Placement): boolean {
    const e = encounters.value[slug]
    if (!e || e.status !== 'caught') return false
    if (placement === 'party' && partyBlockReason(slug)) return false
    encounters.value[slug] = withPartySince(e, { ...e, placement })
    return true
  }

  /**
   * Sets a pair's outcome from the row's quick actions: killed (Fainted), or Caught into the box
   * or party (which also revives a Fainted/Missed pair). Returns false if not allowed: no
   * encounter, a blank side, or a full party.
   */
  function setOutcome(slug: string, outcome: Outcome, faintedBy?: Encounter['faintedBy']): boolean {
    const e = encounters.value[slug]
    // Every Pokémon in the run must be there (just player 1's when not a soul link).
    const players = useSettingsStore().players
    if (!e || players.some((i) => !e.players[i])) return false
    if (outcome === 'fainted') {
      const killed: Encounter = { ...e, status: 'fainted' }
      if (faintedBy !== undefined) killed.faintedBy = faintedBy
      save(slug, killed)
      return true
    }
    if (outcome === 'party' && partyBlockReason(slug)) return false
    save(slug, { ...e, status: 'caught', placement: outcome })
    return true
  }

  /**
   * Primary types that appear more than once among the current party (both players), with where
   * they appear. Normally empty; non-empty only for data saved before the clause existed.
   */
  const partyTypeDuplicates = computed(() => {
    const seen = new Map<string, { slug: string; player: 0 | 1 }[]>()
    for (const [slug, e] of Object.entries(encounters.value)) {
      if (placementOf(e) !== 'party') continue
      e.players.forEach((p, i) => {
        if (!p?.primaryType) return
        const list = seen.get(p.primaryType) ?? []
        list.push({ slug, player: i as 0 | 1 })
        seen.set(p.primaryType, list)
      })
    }
    return new Map([...seen].filter(([, list]) => list.length > 1))
  })

  /** Fills in `primaryType` for saved Pokémon that don't have it yet (older data). */
  async function fillMissingTypes(): Promise<void> {
    const missing = Object.values(encounters.value).flatMap((e) =>
      e.players.filter((p): p is PlayerPokemon => !!p && !p.primaryType),
    )
    await Promise.all(
      missing.map(async (p) => {
        try {
          const [primary] = await getPokemonTypes(p.speciesId)
          if (primary) p.primaryType = primary.name
        } catch {
          // Leave it unknown; it's retried on the next load.
        }
      }),
    )
  }

  /** Pairs in the party, in the order they joined (entries without a timestamp last). */
  const partyMembers = computed(() =>
    Object.entries(encounters.value)
      .filter(([, e]) => placementOf(e) === 'party')
      .map(([slug, encounter]) => ({ slug, encounter }))
      .sort(
        (a, b) =>
          (a.encounter.partySince ?? Infinity) - (b.encounter.partySince ?? Infinity) ||
          a.slug.localeCompare(b.slug),
      ),
  )

  /**
   * Makes exactly these caught pairs the party, in the given order (up to the party limit); every
   * other caught pair goes to the box. Fainted and missed pairs are untouched.
   */
  function setParty(slugs: string[]) {
    const now = Date.now()
    const wanted = slugs
      .filter((slug) => encounters.value[slug]?.status === 'caught')
      .slice(0, PARTY_LIMIT)
    for (const [slug, e] of Object.entries(encounters.value)) {
      if (e.status !== 'caught') continue
      const i = wanted.indexOf(slug)
      if (i >= 0) encounters.value[slug] = { ...e, placement: 'party', partySince: now + i }
      else if (placementOf(e) === 'party') {
        const boxed: Encounter = { ...e, placement: 'box' }
        delete boxed.partySince
        encounters.value[slug] = boxed
      }
    }
  }

  /**
   * Moves boxed pairs into the party in the given order (stopping when it's full). Each gets its
   * own join time so the party slots keep that order. Returns how many were added.
   */
  function addToParty(slugs: string[]): number {
    const now = Date.now()
    let added = 0
    for (const slug of slugs) {
      const e = encounters.value[slug]
      if (!e || placementOf(e) !== 'box' || !partyHasRoom()) continue
      encounters.value[slug] = { ...e, placement: 'party', partySince: now + added }
      added++
    }
    return added
  }

  /** Caught pairs in the box, in the order they were logged. */
  /**
   * How many encounters, across all attempts, have a Pokémon for player 2 (wiped when soul link,
   * a run-wide setting, is turned off).
   */
  const playerTwoCount = computed(
    () =>
      Object.values(all.value)
        .flatMap((byLocation) => Object.values(byLocation))
        .filter((e) => !!e.players[1]).length,
  )

  /** Removes player 2's Pokémon from every encounter in every attempt (soul link turned off). */
  function clearPlayerTwo() {
    for (const byLocation of Object.values(all.value)) {
      for (const [slug, e] of Object.entries(byLocation)) {
        if (e.players[1]) byLocation[slug] = { ...e, players: [e.players[0], null] }
      }
    }
  }

  const boxMembers = computed(() =>
    Object.entries(encounters.value)
      .filter(([, e]) => placementOf(e) === 'box')
      .map(([slug, encounter]) => ({ slug, encounter })),
  )

  /** Fainted pairs (the graveyard), in the order they were logged. */
  const fallenMembers = computed(() =>
    Object.entries(encounters.value)
      .filter(([, e]) => e.status === 'fainted')
      .map(([slug, encounter]) => ({ slug, encounter })),
  )

  return {
    all,
    replaceAll,
    reload,
    encounters,
    get,
    save,
    remove,
    partyCount,
    partyHasRoom,
    setPlacement,
    setOutcome,
    partyMembers,
    boxMembers,
    fallenMembers,
    addToParty,
    setParty,
    playerTwoCount,
    clearPlayerTwo,
    allEncounters,
    partyBlockReason,
    partyTypeDuplicates,
    fillMissingTypes,
  }
})

// Hot-reload this store in dev (otherwise new actions only appear after a full page reload).
if (import.meta.hot) import.meta.hot.accept(acceptHMRUpdate(useEncountersStore, import.meta.hot))
