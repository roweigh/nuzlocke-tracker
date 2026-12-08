import { parseAttempts, type Attempt, type useAttemptsStore } from '@/stores/attempts'
import { parseAllEncounters, type Encounter, type useEncountersStore } from '@/stores/encounters'
import { parseAllProgress, type useProgressStore } from '@/stores/progress'
import { parseSettings, type Settings, type useSettingsStore } from '@/stores/settings'

/**
 * Everything a shared run has in common: settings, the run tabs, and every run's encounters and
 * beaten bosses. Which tab is selected stays per device.
 */
export interface SharedState {
  settings: Settings
  attempts: Attempt[]
  encounters: Record<string, Record<string, Encounter>>
  progress: Record<string, string[]>
}

/** The stores a shared run reads and writes. */
export interface Stores {
  settings: ReturnType<typeof useSettingsStore>
  attempts: ReturnType<typeof useAttemptsStore>
  encounters: ReturnType<typeof useEncountersStore>
  progress: ReturnType<typeof useProgressStore>
}

/** The current shared state, as plain JSON (no `undefined`, which Firestore rejects). */
export function capture({ settings, attempts, encounters, progress }: Stores): SharedState {
  return JSON.parse(
    JSON.stringify({
      settings: {
        playerNames: settings.playerNames,
        soulLink: settings.soulLink,
        randomized: settings.randomized,
        levelRanking: settings.levelRanking,
        teamRanking: settings.teamRanking,
        runName: settings.runName,
      },
      attempts: attempts.attempts,
      encounters: encounters.all,
      progress: progress.all,
    }),
  ) as SharedState
}

/** Loads a shared state (untrusted: validated like saved data) into the stores. */
export function apply({ settings, attempts, encounters, progress }: Stores, data: unknown) {
  const d = obj(data) as Partial<Record<keyof SharedState, unknown>>
  settings.replace(parseSettings(d.settings))
  attempts.replace(parseAttempts(d.attempts))
  const ids = new Set(attempts.attempts.map((a) => a.id))
  const keep = <T>(byAttempt: Record<string, T>) =>
    Object.fromEntries(Object.entries(byAttempt).filter(([id]) => ids.has(id)))
  encounters.replaceAll(keep(parseAllEncounters(d.encounters)))
  progress.replaceAll(keep(parseAllProgress(d.progress)))
}

/** True when there's nothing worth keeping: no encounters and no beaten bosses in any run. */
export function isEmpty(state: Pick<SharedState, 'encounters' | 'progress'>): boolean {
  return (
    Object.values(state.encounters).every((byLocation) => !Object.keys(byLocation).length) &&
    Object.values(state.progress).every((beaten) => !beaten.length)
  )
}

// --- The shared document ----------------------------------------------------------------------
//
// Stored so that every small thing is its own field, letting two people edit at once:
//   settings.<key>
//   attempts.<id>.{name, order}
//   encounters.<run>.<slug>.{status, nickname, placement, partySince, faintedBy}
//   encounters.<run>.<slug>.players.{0, 1}     (one field per player's Pokémon)
//   progress.<run>.<bossId> = true

export const DOC_VERSION = 2

type Obj = Record<string, unknown>
const obj = (v: unknown): Obj => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Obj) : {})
const mapValues = <T, U>(record: Record<string, T>, fn: (v: T) => U): Record<string, U> =>
  Object.fromEntries(Object.entries(record).map(([k, v]) => [k, fn(v)]))

/** The state in the shared document's shape. */
export function toDoc(state: SharedState): Obj {
  return {
    v: DOC_VERSION,
    settings: state.settings,
    attempts: Object.fromEntries(state.attempts.map((a, order) => [a.id, { name: a.name, order }])),
    encounters: mapValues(state.encounters, (bySlug) =>
      mapValues(bySlug, (e) => ({ ...e, players: { 0: e.players[0], 1: e.players[1] } })),
    ),
    progress: mapValues(state.progress, (beaten) =>
      Object.fromEntries(beaten.map((id) => [id, true])),
    ),
  }
}

/** True for a document this version of the app can read. */
export const isCurrentDoc = (raw: unknown) => obj(raw).v === DOC_VERSION

/**
 * A version-1 document (the stores' shape, saved whole) in the current shape, or null for anything
 * else. Validated like saved data.
 */
export function upgradeDoc(raw: unknown): Obj | null {
  const d = obj(raw)
  if (d.v !== 1) return null
  const attempts = parseAttempts(d.attempts)
  if (!attempts.length) return null
  const ids = new Set(attempts.map((a) => a.id))
  const keep = <T>(byAttempt: Record<string, T>) =>
    Object.fromEntries(Object.entries(byAttempt).filter(([id]) => ids.has(id)))
  const state: SharedState = {
    settings: parseSettings(d.settings),
    attempts,
    encounters: keep(parseAllEncounters(d.encounters)),
    progress: keep(parseAllProgress(d.progress)),
  }
  return JSON.parse(JSON.stringify(toDoc(state))) as Obj // no `undefined` (Firestore rejects it)
}

/** A shared document back in the stores' shape (unvalidated: `apply` validates). */
export function fromDoc(raw: unknown): SharedState {
  const d = obj(raw)
  const attempts = Object.entries(obj(d.attempts))
    .map(([id, a]) => ({ id, name: obj(a).name, order: Number(obj(a).order) || 0 }))
    .filter((a): a is { id: string; name: string; order: number } => typeof a.name === 'string')
    .sort((a, b) => a.order - b.order || a.id.localeCompare(b.id))
    .map(({ id, name }) => ({ id, name }))
  const encounters = mapValues(obj(d.encounters), (bySlug) =>
    mapValues(obj(bySlug), (e) => {
      const players = obj(obj(e).players)
      return { ...obj(e), players: [players[0] ?? null, players[1] ?? null] } as Encounter
    }),
  )
  const progress = mapValues(obj(d.progress), (beaten) =>
    Object.entries(obj(beaten))
      .filter(([, v]) => v === true)
      .map(([id]) => id),
  )
  return { settings: obj(d.settings) as unknown as Settings, attempts, encounters, progress }
}

// --- Leaves and groups ------------------------------------------------------------------------

/** A field path in the shared document, e.g. ['encounters', 'run-1', 'route-4', 'nickname']. */
export type Path = string[]

/** One field written on its own. */
export interface Leaf {
  path: Path
  value: unknown
  /** The value as key-sorted JSON (Firestore doesn't keep key order), for comparing. */
  json: string
}

export type Leaves = Map<string, Leaf>

export const pathKey = (path: Path) => JSON.stringify(path)

/** JSON with object keys sorted, so equal values always compare equal. */
export function stableJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableJson).join(',')}]`
  if (value && typeof value === 'object') {
    const entries = Object.entries(value as Obj)
      .filter(([, v]) => v !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${stableJson(v)}`).join(',')}}`
  }
  return JSON.stringify(value) ?? 'null'
}

const TOP = ['settings', 'attempts', 'encounters', 'progress'] as const

function isLeafPath(path: Path): boolean {
  switch (path[0]) {
    case 'settings':
      return path.length === 2
    case 'attempts':
    case 'progress':
      return path.length === 3
    case 'encounters':
      return (path.length === 4 && path[3] !== 'players') || path.length === 5
    default:
      return false
  }
}

/** Every field of a shared document (untrusted input is fine: odd shapes are skipped). */
export function docLeaves(raw: unknown): Leaves {
  const map: Leaves = new Map()
  const walk = (value: unknown, path: Path) => {
    if (value === undefined) return
    if (isLeafPath(path)) {
      map.set(pathKey(path), { path, value, json: stableJson(value) })
      return
    }
    for (const [k, v] of Object.entries(obj(value))) walk(v, [...path, k])
  }
  const d = obj(raw)
  for (const top of TOP) walk(d[top], [top])
  return map
}

/** The fields of the current stores, in the shared document's shape. */
export const stateLeaves = (state: SharedState) => docLeaves(toDoc(state))

/**
 * The unit that's saved (or refused) as a whole: one setting, one tab, one encounter, or one
 * boss. Two people only conflict when they change the same group at the same time.
 */
export function groupOf(path: Path): Path {
  return path.slice(0, path[0] === 'encounters' || path[0] === 'progress' ? 3 : 2)
}

const startsWith = (path: Path, prefix: Path) => prefix.every((p, i) => path[i] === p)

/** The leaves inside a group (or any prefix). */
export function subtree(leaves: Leaves, prefix: Path): Leaf[] {
  return [...leaves.values()].filter((l) => startsWith(l.path, prefix))
}

/** Replaces everything under `prefix` with `next`. */
export function setSubtree(leaves: Leaves, prefix: Path, next: Leaf[]) {
  for (const [key, leaf] of leaves) if (startsWith(leaf.path, prefix)) leaves.delete(key)
  for (const leaf of next) leaves.set(pathKey(leaf.path), leaf)
}

/** A fingerprint of a group's contents (empty group = it doesn't exist). */
export function signature(group: Leaf[]): string {
  return JSON.stringify(group.map((l) => [pathKey(l.path), l.json]).sort())
}

/** Groups whose contents differ between two versions. */
export function changedGroups(a: Leaves, b: Leaves): Path[] {
  const groups = new Map<string, Path>()
  for (const [key, leaf] of a) {
    if (b.get(key)?.json !== leaf.json) groups.set(pathKey(groupOf(leaf.path)), groupOf(leaf.path))
  }
  for (const [key, leaf] of b) {
    if (!a.has(key)) groups.set(pathKey(groupOf(leaf.path)), groupOf(leaf.path))
  }
  return [...groups.values()]
}

/** Builds a document from leaves (to show server data plus our unsaved edits). */
export function leavesToDoc(leaves: Leaves): Obj {
  const doc: Obj = { v: DOC_VERSION }
  for (const { path, value } of leaves.values()) {
    let node = doc
    for (const key of path.slice(0, -1)) {
      node[key] = obj(node[key])
      node = node[key] as Obj
    }
    node[path[path.length - 1]!] = value
  }
  return doc
}

// --- Changes and conflict checks --------------------------------------------------------------

/** Marks a field (or a whole group) to delete. */
export const DELETE = Symbol('delete')

export interface Change {
  path: Path
  value: unknown
}

/**
 * One group's edit: valid only if the server still has what the editor last saw (`base`), so a
 * stale edit can never overwrite someone else's newer change.
 */
export interface Commit {
  group: Path
  /** Signature of the group as the editor last saw it on the server. */
  base: string
  /** Signature of the group after the edit (already there = nothing to refuse). */
  target: string
  changes: Change[]
}

/** The writes that turn a group from `base` into `target`. */
export function groupChanges(group: Path, base: Leaf[], target: Leaf[]): Change[] {
  if (!target.length) return base.length ? [{ path: group, value: DELETE }] : []
  const before = new Map(base.map((l) => [pathKey(l.path), l.json]))
  const after = new Set(target.map((l) => pathKey(l.path)))
  return [
    ...target
      .filter((l) => before.get(pathKey(l.path)) !== l.json)
      .map((l) => ({ path: l.path, value: l.value })),
    ...base
      .filter((l) => !after.has(pathKey(l.path)))
      .map((l) => ({ path: l.path, value: DELETE })),
  ]
}

/**
 * Compare-and-set: a commit is accepted when the server's group is still what the editor saw (or
 * already equals the result); otherwise someone else changed it first and it's refused.
 */
export function checkConflicts(server: unknown, commits: Commit[]) {
  const leaves = docLeaves(server)
  const accepted: Commit[] = []
  const rejected: Commit[] = []
  for (const c of commits) {
    const now = signature(subtree(leaves, c.group))
    ;(now === c.base || now === c.target ? accepted : rejected).push(c)
  }
  return { accepted, rejected }
}

/** Applies changes to a plain document (the test fake, and handy for checks). */
export function applyChanges(doc: Obj, changes: Change[]) {
  for (const { path, value } of changes) {
    let node = doc
    for (const key of path.slice(0, -1)) {
      node[key] = obj(node[key])
      node = node[key] as Obj
    }
    const last = path[path.length - 1]!
    if (value === DELETE) delete node[last]
    else node[last] = JSON.parse(JSON.stringify(value)) as unknown
  }
}
