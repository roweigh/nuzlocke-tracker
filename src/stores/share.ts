import { computed, ref, watch } from 'vue'
import { acceptHMRUpdate, defineStore } from 'pinia'
import { syncConfigured } from '@/sync/config'
import { describeGroup } from '@/sync/describe'
import { getRemote, type Remote } from '@/sync/remote'
import {
  apply,
  capture,
  changedGroups,
  fromDoc,
  groupChanges,
  isCurrentDoc,
  isEmpty,
  docLeaves,
  leavesToDoc,
  pathKey,
  setSubtree,
  signature,
  stateLeaves,
  subtree,
  toDoc,
  upgradeDoc,
  type Leaf,
  type Leaves,
  type Path,
  type SharedState,
  type Stores,
} from '@/sync/snapshot'
import { useAttemptsStore } from './attempts'
import { useEncountersStore } from './encounters'
import { useProgressStore } from './progress'
import { useSettingsStore } from './settings'

/** The shared run this browser is connected to (reconnects on reload). */
export const SHARE_KEY = 'nuzlocke-tracker:share'
/** This browser's own data, set aside while in someone else's shared run. */
export const BACKUP_KEY = 'nuzlocke-tracker:backup'
/** The link's query parameter: `?run=<id>`. */
export const RUN_PARAM = 'run'

export const SHARE_ID_LENGTH = 20
const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'

/** Retry delays while offline: 2 s, doubling up to 30 s. */
export const RETRY_MIN_MS = 2000
const RETRY_MAX_MS = 30_000

/** A random share ID: 20 base62 characters (~119 bits), unguessable. */
export function randomShareId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(SHARE_ID_LENGTH * 2))
  let id = ''
  // Rejection sampling keeps every character equally likely (248 = 4 × 62).
  for (const b of bytes) {
    if (b < 248) id += ALPHABET[b % 62]
    if (id.length === SHARE_ID_LENGTH) return id
  }
  return id + randomShareId().slice(id.length)
}

export const isShareId = (id: string) => new RegExp(`^[A-Za-z0-9]{${SHARE_ID_LENGTH}}$`).test(id)

/** `offline`: connected before, but saving failed; unsaved edits are retried. */
export type ShareStatus = 'off' | 'connecting' | 'live' | 'offline' | 'error'

function storageGet(key: string) {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

function storageSet(key: string, value: string | null) {
  try {
    if (value === null) localStorage.removeItem(key)
    else localStorage.setItem(key, value)
  } catch {
    // Storage blocked: sharing still works for this session.
  }
}

/** Shows (or removes) `?run=<id>` in the address bar without reloading. */
function setRunParam(id: string | null) {
  const url = new URL(window.location.href)
  if (id) url.searchParams.set(RUN_PARAM, id)
  else url.searchParams.delete(RUN_PARAM)
  window.history.replaceState(window.history.state, '', url)
}

const message = (e: unknown) => (e instanceof Error ? e.message : String(e))

/** An edited group waiting to be saved, with what the server had when the edit began. */
interface Dirty {
  group: Path
  base: Leaf[]
}

/**
 * Live shared runs. "Create share link" uploads this tracker under a random ID; anyone opening
 * `?run=<id>` joins it.
 *
 * Saving is conflict-safe: every setting, tab, encounter and beaten boss is its own group, and an
 * edit is only written if the server still has what the editor last saw (compare-and-set). So two
 * people can edit at once, and a stale edit (e.g. made offline) can never overwrite someone else's
 * newer change: it's refused, the newer value shows, and a notice says what wasn't saved.
 */
export const useShareStore = defineStore('share', () => {
  const stores: Stores = {
    settings: useSettingsStore(),
    attempts: useAttemptsStore(),
    encounters: useEncountersStore(),
    progress: useProgressStore(),
  }

  const shareId = ref<string | null>(storageGet(SHARE_KEY))
  const status = ref<ShareStatus>('off')
  const error = ref<string | null>(null)
  const hasBackup = ref(storageGet(BACKUP_KEY) !== null)
  /** How many edited groups aren't saved yet. */
  const unsaved = ref(0)
  /** Edits that were refused because someone else changed the same thing first. */
  const conflicts = ref<string[]>([])

  const link = computed(() => {
    if (!shareId.value) return null
    const url = new URL(window.location.href)
    url.search = ''
    url.hash = ''
    url.searchParams.set(RUN_PARAM, shareId.value)
    return url.toString()
  })

  let remote: Remote | null = null
  let unsubscribe: (() => void) | null = null
  /** The server's data as last seen (null = not connected). */
  let known: Leaves | null = null
  /** Groups edited here and not saved yet. */
  const dirty = new Map<string, Dirty>()
  /** Groups in the commit currently being sent. */
  let inFlight = new Set<string>()
  let committing = false
  let retryTimer: ReturnType<typeof setTimeout> | undefined
  let retryDelay = RETRY_MIN_MS
  /** The run being rewritten from an older format (once per run). */
  let upgrading: string | null = null

  const localLeaves = () => stateLeaves(capture(stores))

  function setShareId(id: string | null) {
    shareId.value = id
    storageSet(SHARE_KEY, id)
  }

  function reset() {
    unsubscribe?.()
    unsubscribe = null
    known = null
    dirty.clear()
    inFlight = new Set()
    unsaved.value = 0
    clearTimeout(retryTimer)
    retryTimer = undefined
    retryDelay = RETRY_MIN_MS
  }

  function fail(text: string) {
    status.value = 'error'
    error.value = text
  }

  /** Shows the server's data with our unsaved edits on top (so they don't flicker back). */
  function show(local: Leaves) {
    if (!known) return
    const view = new Map(known)
    for (const d of dirty.values()) setSubtree(view, d.group, subtree(local, d.group))
    apply(stores, fromDoc(leavesToDoc(view)))
  }

  function onSnapshot(data: unknown) {
    if (!isCurrentDoc(data)) {
      // An older run: rewrite it in the current format once; the next snapshot opens it.
      const upgraded = upgradeDoc(data)
      const id = shareId.value
      if (upgraded && remote && id && upgrading !== id) {
        upgrading = id
        status.value = 'connecting'
        remote.create(id, upgraded).catch((e: unknown) => {
          reset()
          fail(`Couldn't upgrade the shared run: ${message(e)}`)
        })
        return
      }
      reset()
      return fail('This shared run was made by an older version of the app and can’t be opened.')
    }
    const local = localLeaves()
    known = docLeaves(data)
    // Edits the server already has are saved.
    for (const [key, d] of dirty) {
      if (
        !inFlight.has(key) &&
        signature(subtree(known, d.group)) === signature(subtree(local, d.group))
      ) {
        dirty.delete(key)
      }
    }
    unsaved.value = dirty.size
    show(local)
    if (status.value !== 'offline' || !dirty.size) {
      status.value = 'live'
      error.value = null
    }
    if (dirty.size) void flush() // back online: retry now
  }

  /** Listens to the shared run; every snapshot updates the local copy. */
  async function connect(id: string, onMissing: () => void) {
    reset()
    status.value = 'connecting'
    error.value = null
    try {
      remote = await getRemote()
    } catch (e) {
      return fail(`Couldn't connect: ${message(e)}`)
    }
    if (shareId.value !== id) return // left (or switched) while loading
    unsubscribe = remote.subscribe(
      id,
      (data) => {
        if (data) return onSnapshot(data)
        reset()
        onMissing()
      },
      (e) => fail(`Lost connection to the shared run: ${e.message}`),
    )
  }

  /** Marks what changed locally since the server's version, then saves it. */
  function onLocalChange() {
    if (!known || !shareId.value) return
    const local = localLeaves()
    for (const group of changedGroups(known, local)) {
      const key = pathKey(group)
      if (!dirty.has(key)) dirty.set(key, { group, base: subtree(known, group) })
    }
    // Edited back to how it was: nothing to save.
    for (const [key, d] of dirty) {
      if (!inFlight.has(key) && signature(d.base) === signature(subtree(local, d.group))) {
        dirty.delete(key)
      }
    }
    unsaved.value = dirty.size
    if (dirty.size) void flush()
  }

  /** Sends unsaved edits, one commit at a time; retries with backoff when offline. */
  async function flush() {
    if (committing || !remote || !known || !shareId.value || !dirty.size) return
    committing = true
    clearTimeout(retryTimer)
    retryTimer = undefined
    const id = shareId.value
    try {
      while (dirty.size && shareId.value === id && known) {
        const local = localLeaves()
        const commits = [...dirty].map(([key, d]) => {
          const target = subtree(local, d.group)
          return {
            key,
            target,
            commit: {
              group: d.group,
              base: signature(d.base),
              target: signature(target),
              changes: groupChanges(d.group, d.base, target),
            },
          }
        })
        inFlight = new Set(commits.map((c) => c.key))
        const { rejected } = await remote.commit(
          id,
          commits.map((c) => c.commit),
        )
        if (shareId.value !== id || !known) return // left meanwhile
        inFlight = new Set()

        const refused = new Set(rejected.map(pathKey))
        const now = localLeaves()
        for (const { key, target, commit } of commits) {
          const d = dirty.get(key)
          if (refused.has(key)) {
            dirty.delete(key)
            continue
          }
          setSubtree(known, commit.group, target) // the server has it now
          if (signature(subtree(now, commit.group)) === commit.target) dirty.delete(key)
          else if (d) d.base = target // edited again while sending: next round
        }
        if (refused.size) {
          const names = (runId: string) =>
            stores.attempts.attempts.find((a) => a.id === runId)?.name
          conflicts.value = [
            ...new Set([...conflicts.value, ...rejected.map((g) => describeGroup(g, names))]),
          ]
          show(now) // the refused edits give way to the newer values
        }
        unsaved.value = dirty.size
        retryDelay = RETRY_MIN_MS
        if (status.value === 'offline') {
          status.value = 'live'
          error.value = null
        }
      }
    } catch (e) {
      inFlight = new Set()
      if (shareId.value !== id) return
      status.value = 'offline'
      error.value = `Couldn't save (${message(e)}). Retrying…`
      retryTimer = setTimeout(() => {
        retryTimer = undefined
        void flush()
      }, retryDelay)
      retryDelay = Math.min(retryDelay * 2, RETRY_MAX_MS)
    } finally {
      committing = false
    }
  }

  /** Uploads this tracker as a new shared run and connects to it. */
  async function start(): Promise<void> {
    if (!syncConfigured) return fail("Sharing isn't set up on this site.")
    const id = randomShareId()
    status.value = 'connecting'
    error.value = null
    try {
      remote = await getRemote()
      await remote.create(id, toDoc(capture(stores)))
    } catch (e) {
      return fail(`Couldn't create the share link: ${message(e)}`)
    }
    setShareId(id)
    setRunParam(id)
    await connect(id, () => {
      setShareId(null)
      setRunParam(null)
      fail('The shared run was removed.')
    })
  }

  /** Joins someone's shared run (from a link), setting this browser's own data aside. */
  async function join(id: string): Promise<void> {
    if (!syncConfigured) {
      setRunParam(null)
      return fail("Sharing isn't set up on this site, so the shared run can't be opened.")
    }
    if (!isShareId(id)) {
      setRunParam(null)
      return fail('That share link is invalid.')
    }
    if (shareId.value === id) return resume()

    // Keep our own data (not another shared run's) to restore on leaving.
    let backedUp = false
    if (!shareId.value && !hasBackup.value) {
      const own = capture(stores)
      if (!isEmpty(own)) {
        storageSet(BACKUP_KEY, JSON.stringify(own))
        hasBackup.value = backedUp = true
      }
    }
    setShareId(id)
    setRunParam(id)
    await connect(id, () => {
      // No such run: nothing was replaced, so just undo the join.
      setShareId(null)
      setRunParam(null)
      if (backedUp) {
        storageSet(BACKUP_KEY, null)
        hasBackup.value = false
      }
      fail("This shared run doesn't exist.")
    })
  }

  /** Reconnects to the run this browser was in (after a reload). */
  async function resume(): Promise<void> {
    const id = shareId.value
    if (!id) return
    if (!syncConfigured) return fail("Sharing isn't set up on this site.")
    setRunParam(id)
    await connect(id, () => {
      setShareId(null)
      setRunParam(null)
      fail('The shared run no longer exists. Your copy of it is kept here.')
    })
  }

  /**
   * Stops sharing on this device. Our own data comes back if it was set aside when joining;
   * otherwise the shared run's current state stays as a local copy.
   */
  function leave() {
    reset()
    setShareId(null)
    setRunParam(null)
    status.value = 'off'
    error.value = null
    conflicts.value = []
    const backup = storageGet(BACKUP_KEY)
    if (backup !== null) {
      try {
        apply(stores, JSON.parse(backup) as SharedState)
      } catch {
        // Unreadable backup: keep the current data.
      }
      storageSet(BACKUP_KEY, null)
      hasBackup.value = false
    }
  }

  function dismissConflicts() {
    conflicts.value = []
  }

  /** On startup: join a `?run=` link, or reconnect to the run we were in. */
  async function init(): Promise<void> {
    const param = new URLSearchParams(window.location.search).get(RUN_PARAM)
    if (param && param !== shareId.value) return join(param)
    if (shareId.value) return resume()
  }

  // Every local change is checked against the server's version; what differs is saved. A snapshot
  // we just applied matches the server, so it isn't echoed back.
  watch(() => JSON.stringify(capture(stores)), onLocalChange)

  return {
    configured: syncConfigured,
    shareId,
    status,
    error,
    hasBackup,
    unsaved,
    conflicts,
    link,
    start,
    join,
    resume,
    leave,
    init,
    dismissConflicts,
  }
})

// Hot-reload this store in dev (otherwise new actions only appear after a full page reload).
if (import.meta.hot) import.meta.hot.accept(acceptHMRUpdate(useShareStore, import.meta.hot))
