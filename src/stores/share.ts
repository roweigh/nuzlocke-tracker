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
  type Stores,
} from '@/sync/snapshot'
import type { User } from '@/sync/auth'
import { useAttemptsStore } from './attempts'
import { useAuthStore } from './auth'
import { useEncountersStore } from './encounters'
import { clearOwnRun, hasOwnRun } from './ownTracker'
import { useProgressStore } from './progress'
import { useSettingsStore } from './settings'
import { currentRun, runPath, setRunPath } from './trackerStorage'

/** The shared run this tab has opened (sessionStorage): reloading reconnects without asking again. */
export const SHARE_KEY = 'nuzlocke-tracker:share'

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

/** The run this tab had open, if the address bar still says so. */
function openedRun(): string | null {
  try {
    const id = sessionStorage.getItem(SHARE_KEY)
    return id === currentRun() ? id : null
  } catch {
    return null
  }
}

function rememberRun(id: string | null) {
  try {
    if (id === null) sessionStorage.removeItem(SHARE_KEY)
    else sessionStorage.setItem(SHARE_KEY, id)
  } catch {
    // Storage blocked: sharing still works until the page is reloaded.
  }
}

const message = (e: unknown) => (e instanceof Error ? e.message : String(e))
const code = (e: unknown) => (e as { code?: unknown } | null)?.code

/** A member of a shared run (someone who can edit it). */
export interface Member {
  uid: string
  name: string
  /** The email they joined with (unknown for people who joined before invites existed). */
  email: string | null
}

/** An invited email, and whether its person has joined yet. */
export interface Invite {
  email: string
  joined: boolean
}

const record = (v: unknown): Record<string, unknown> =>
  v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {}

/** The run's members, from its `members` ({ uid: name }) and `memberEmails` ({ uid: email }). */
function parseMembers(data: unknown): Member[] {
  const d = record(data)
  const emails = record(d.memberEmails)
  return Object.entries(record(d.members))
    .filter((e): e is [string, string] => typeof e[1] === 'string')
    .map(([uid, name]) => {
      const email = emails[uid]
      return { uid, name, email: typeof email === 'string' ? email : null }
    })
    .sort((a, b) => a.name.localeCompare(b.name))
}

/** The emails the owner invited. */
function parseInvites(data: unknown): string[] {
  const raw = record(data).invites
  return Array.isArray(raw) ? raw.filter((e): e is string => typeof e === 'string') : []
}

/** An email as invites store it (Google emails are matched case-insensitively). */
export const normalizeEmail = (email: string) => email.trim().toLowerCase()

export const isEmail = (email: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizeEmail(email))

/** The uid of the run's owner; runs from before sign-in existed have none. */
function parseOwner(data: unknown): string | null {
  const owner = (data as { owner?: unknown } | null)?.owner
  return typeof owner === 'string' ? owner : null
}

/** An edited group waiting to be saved, with what the server had when the edit began. */
interface Dirty {
  group: Path
  base: Leaf[]
}

/**
 * Live shared runs. "Create share link" uploads this tracker under a random ID; anyone opening
 * `/run/<id>` joins it.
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

  const shareId = ref<string | null>(openedRun())
  const status = ref<ShareStatus>('off')
  const error = ref<string | null>(null)
  /** How many edited groups aren't saved yet. */
  const unsaved = ref(0)
  /** Edits that were refused because someone else changed the same thing first. */
  const conflicts = ref<string[]>([])
  /** Who's in the shared run. */
  const members = ref<Member[]>([])
  /** The uid of whoever created the shared run (null until it loads, or if nobody owns it). */
  const owner = ref<string | null>(null)
  /** The emails invited to edit the run. */
  const inviteEmails = ref<string[]>([])
  /** The run has loaded, so we know who's in it. */
  const loaded = ref(false)
  /** The "you're not a player" notice was dismissed (for this run and user). */
  const notInvitedDismissed = ref(false)
  /** Sharing or joining is waiting for Google sign-in. */
  const needsSignIn = ref(false)
  /** A run's link opened while signed out: it can be viewed as a guest instead. */
  const pendingRunId = ref<string | null>(null)

  const auth = useAuthStore()
  /** What to do once signed in (the share/join that asked for it). */
  let pending: (() => Promise<void>) | null = null

  /** The signed-in user is one of the run's players (can edit). */
  const isMember = computed(
    () => !!auth.user && members.value.some((m) => m.uid === auth.user!.uid),
  )

  /** The signed-in user created the run (and manages who's invited). */
  const isOwner = computed(() => !!auth.user && auth.user.uid === owner.value)

  /**
   * Viewing a shared run read-only: signed out, or signed in but not one of its players (only
   * invited people can edit).
   */
  const guest = computed(() => !!shareId.value && (!auth.user || (loaded.value && !isMember.value)))

  /** Signed in, but not invited to play: watching as a guest. */
  const spectator = computed(() => guest.value && !!auth.user)

  /** Tell a spectator why they can't edit (until they dismiss it). */
  const notInvited = computed(() => spectator.value && !notInvitedDismissed.value)

  /** Who's invited, and whether they've joined. */
  const invites = computed<Invite[]>(() =>
    inviteEmails.value.map((email) => ({
      email,
      joined: members.value.some((m) => m.email === email),
    })),
  )

  /**
   * Members can leave; the owner and guests can't. Not offered while connecting, as we don't know
   * yet whose run it is.
   */
  const canLeave = computed(
    () => !!shareId.value && isMember.value && !isOwner.value && status.value !== 'connecting',
  )

  /** The run's link, always to its encounters page, whichever page it's shared from. */
  const link = computed(() => {
    if (!shareId.value) return null
    return new URL(runPath(shareId.value, ''), window.location.origin).toString()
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
  /** Joining because we were invited while watching. */
  let joining = false
  /** The run being rewritten from an older format (once per run). */
  let upgrading: string | null = null

  const localLeaves = () => stateLeaves(capture(stores))

  function setShareId(id: string | null) {
    shareId.value = id
    owner.value = null
    inviteEmails.value = []
    notInvitedDismissed.value = false
    rememberRun(id)
  }

  /** Back to this browser's own tracker. */
  function showOwnRun() {
    setShareId(null)
    setRunPath(null)
    stores.settings.reload()
    stores.attempts.reload()
    stores.encounters.reload()
    stores.progress.reload()
  }

  /**
   * Closes the shared run: back to the own tracker, or if that's empty, keeps the run's current
   * state as the own tracker. Returns whether it kept a copy.
   */
  function closeRun(): boolean {
    if (hasOwnRun()) {
      showOwnRun()
      return false
    }
    const copy = capture(stores)
    setShareId(null)
    setRunPath(null)
    apply(stores, copy) // replaced, so the stores save it: now as the own tracker
    return true
  }

  function reset() {
    unsubscribe?.()
    unsubscribe = null
    known = null
    loaded.value = false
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
    members.value = parseMembers(data)
    owner.value = parseOwner(data)
    inviteEmails.value = parseInvites(data)
    if (!isCurrentDoc(data)) {
      // An older run: rewrite it in the current format once; the next snapshot opens it.
      const upgraded = upgradeDoc(data)
      const id = shareId.value
      if (upgraded && id && upgrading === id) return // already rewriting: wait for it
      if (upgraded && remote && id) {
        upgrading = id
        status.value = 'connecting'
        // Keep who's in the run: the rewrite replaces the whole document.
        const d = record(data)
        const access = Object.fromEntries(
          ['owner', 'members', 'memberEmails', 'invites']
            .filter((key) => d[key] !== undefined)
            .map((key) => [key, d[key]]),
        )
        remote.create(id, { ...upgraded, ...access }).catch((e: unknown) => {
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
    loaded.value = true
    // Invited while watching: join, and editing unlocks.
    const user = auth.user
    if (user?.email && !isMember.value && !joining && inviteEmails.value.includes(user.email)) {
      joining = true
      void becomeMember(shareId.value!, user).finally(() => (joining = false))
    }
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

  /**
   * Listens to the shared run; every snapshot updates the local copy. `openLatest` selects the
   * newest tab once the run has loaded.
   */
  async function connect(id: string, onMissing: () => void, openLatest = false) {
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
        if (data) {
          onSnapshot(data)
          // Not loaded yet if it's being rewritten from an older format.
          if (openLatest && known) {
            openLatest = false
            const runs = stores.attempts.attempts
            stores.attempts.select(runs[runs.length - 1]!.id)
          }
          return
        }
        reset()
        onMissing()
      },
      (e) =>
        fail(
          code(e) === 'permission-denied'
            ? "You don't have access to this shared run."
            : `Lost connection to the shared run: ${e.message}`,
        ),
    )
  }

  /** Marks what changed locally since the server's version, then saves it. */
  function onLocalChange() {
    if (!known || !shareId.value) return
    // Guests can't save: put back the shared run's data.
    if (guest.value) return show(localLeaves())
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
    if (committing || !remote || !known || !shareId.value || !dirty.size || guest.value) return
    committing = true
    clearTimeout(retryTimer)
    retryTimer = undefined
    const id = shareId.value
    try {
      while (dirty.size && shareId.value === id && known && !guest.value) {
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
      // No longer allowed to edit (e.g. the owner removed us): nothing to retry.
      if (code(e) === 'permission-denied') return dropUnsaved()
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

  /**
   * Moves this tracker online as a new shared run and connects to it. Only the owner and the
   * `invites` (emails) can edit it.
   */
  async function start(invites: string[] = []): Promise<void> {
    if (!syncConfigured) return fail("Sharing isn't set up on this site.")
    const user = await signedIn(() => start(invites))
    if (!user) return
    const emails = [...new Set(invites.filter(isEmail).map(normalizeEmail))].filter(
      (e) => e !== user.email,
    )
    const id = randomShareId()
    status.value = 'connecting'
    error.value = null
    try {
      remote = await getRemote()
      await remote.create(id, {
        ...toDoc(capture(stores)),
        owner: user.uid,
        members: { [user.uid]: user.name },
        ...(user.email ? { memberEmails: { [user.uid]: user.email } } : {}),
        invites: emails,
      })
    } catch (e) {
      return fail(`Couldn't create the share link: ${message(e)}`)
    }
    setShareId(id)
    owner.value = user.uid
    setRunPath(id)
    clearOwnRun()
    await connect(id, () => {
      closeRun()
      fail('The shared run was removed.')
    })
  }

  /** Joins someone's shared run (from a link). This browser's own tracker is kept apart. */
  async function join(id: string): Promise<void> {
    if (!syncConfigured) {
      showOwnRun()
      return fail("Sharing isn't set up on this site, so the shared run can't be opened.")
    }
    if (!isShareId(id)) {
      showOwnRun()
      return fail('That share link is invalid.')
    }
    if (shareId.value === id) return resume()

    const user = await signedIn(() => join(id))
    if (!user) {
      pendingRunId.value = id
      return fail('Sign in with Google to edit this shared run, or view it as a guest.')
    }
    // Become a member if invited; only members can edit a run.
    status.value = 'connecting'
    error.value = null
    try {
      remote = await getRemote()
      await remote.join(id, user.uid, user.name, user.email)
    } catch (e) {
      // Not invited: watch as a guest. (If the run doesn't exist, opening it says so.)
      if (code(e) === 'permission-denied') return enter(id)
      showOwnRun()
      const denied = code(e) === 'permission-denied' || code(e) === 'not-found'
      return fail(
        denied
          ? "This shared run doesn't exist, or you can't join it."
          : `Couldn't join the shared run: ${message(e)}`,
      )
    }

    await enter(id)
  }

  /** Views the run whose link was opened signed out, read-only. */
  async function viewAsGuest(): Promise<void> {
    const id = pendingRunId.value
    if (!id) return
    pending = null
    needsSignIn.value = false
    pendingRunId.value = null
    error.value = null
    status.value = 'connecting'
    await enter(id)
  }

  /** Opens a shared run in this browser tab, on its latest run. */
  async function enter(id: string): Promise<void> {
    setShareId(id)
    setRunPath(id)
    await connect(
      id,
      () => {
        showOwnRun()
        fail("This shared run doesn't exist.")
      },
      true,
    )
  }

  /** Reconnects to the run this tab was in (after a reload). */
  async function resume(): Promise<void> {
    const id = shareId.value
    if (!id) return
    if (!syncConfigured) return fail("Sharing isn't set up on this site.")
    setRunPath(id)
    await auth.init()
    // Signed out: carry on as a guest (read-only).
    if (auth.user) await becomeMember(id, auth.user)
    await connect(id, () => {
      const kept = closeRun()
      fail(`The shared run no longer exists.${kept ? ' Your copy of it is kept here.' : ''}`)
    })
  }

  /**
   * Stops sharing on this device. Our own tracker comes back; if there's nothing in it, the shared
   * run's current state stays as a local copy.
   */
  function leave() {
    reset()
    if (shareId.value) closeRun()
    status.value = 'off'
    error.value = null
    conflicts.value = []
    members.value = []
    needsSignIn.value = false
    pendingRunId.value = null
    pending = null
  }

  /**
   * The signed-in user. If nobody is, asks for sign-in (`needsSignIn`) and runs `next` once someone
   * signs in.
   */
  async function signedIn(next: () => Promise<void>): Promise<User | null> {
    await auth.init()
    if (auth.user) {
      needsSignIn.value = false
      pending = null
      return auth.user
    }
    pending = next
    needsSignIn.value = true
    return null
  }

  /**
   * Adds the signed-in user to the run's members, so they can edit. Already a member: no change.
   * Not invited: they carry on watching (`spectator`). A run from before sign-in existed: this
   * claims it.
   */
  async function becomeMember(id: string, user: User) {
    try {
      remote ??= await getRemote()
      await remote.join(id, user.uid, user.name, user.email)
    } catch (e) {
      if (shareId.value === id && code(e) !== 'permission-denied') {
        error.value = `Couldn't join the shared run: ${message(e)}`
      }
    }
  }

  /** Invites someone (by their Google email) to play in the run. Owner only. */
  async function addInvite(email: string): Promise<boolean> {
    const id = shareId.value
    const normalized = normalizeEmail(email)
    if (!id || !isOwner.value || !isEmail(normalized)) return false
    if (inviteEmails.value.includes(normalized) || normalized === auth.user?.email) return true
    try {
      remote ??= await getRemote()
      await remote.invite(id, normalized)
      error.value = null
      return true
    } catch (e) {
      error.value = `Couldn't invite ${normalized}: ${message(e)}`
      return false
    }
  }

  /**
   * Removes a player and takes back their invite: they can only watch from now on. Owner only (and
   * the owner can't remove themselves).
   */
  async function removeMember(uid: string): Promise<void> {
    const id = shareId.value
    const member = members.value.find((m) => m.uid === uid)
    if (!id || !isOwner.value || !member || uid === owner.value) return
    try {
      remote ??= await getRemote()
      await remote.removeMember(id, uid, member.email)
      error.value = null
    } catch (e) {
      error.value = `Couldn't remove ${member.name}: ${message(e)}`
    }
  }

  /** Signed out mid-run: unsaved edits can't be saved any more; show the run's data. */
  function dropUnsaved() {
    dirty.clear()
    unsaved.value = 0
    clearTimeout(retryTimer)
    retryTimer = undefined
    retryDelay = RETRY_MIN_MS
    if (known) show(localLeaves())
  }

  watch(
    () => auth.user?.uid ?? null,
    (uid, before) => {
      if (uid && pending) {
        const next = pending
        pending = null
        needsSignIn.value = false
        pendingRunId.value = null
        void next()
      } else if (uid && !before && shareId.value && auth.user) {
        // A guest signed in: join if invited, and editing unlocks.
        void becomeMember(shareId.value, auth.user)
      }
      if (uid !== before) notInvitedDismissed.value = false
    },
  )

  // Can't edit any more (signed out, or the owner took back our invite): keep watching the run.
  watch(guest, (now) => {
    if (now) dropUnsaved()
  })

  function dismissConflicts() {
    conflicts.value = []
  }

  function dismissNotInvited() {
    notInvitedDismissed.value = true
  }

  /** On startup: opens the run in a `/run/<id>` link. Without one, this is the own tracker. */
  async function init(): Promise<void> {
    const id = currentRun()
    if (id) return join(id) // reconnects if this tab was already in it
  }

  // Every local change is checked against the server's version; what differs is saved. A snapshot
  // we just applied matches the server, so it isn't echoed back.
  watch(() => JSON.stringify(capture(stores)), onLocalChange)

  return {
    configured: syncConfigured,
    shareId,
    status,
    error,
    hasOwnRun,
    unsaved,
    conflicts,
    members,
    owner,
    loaded,
    inviteEmails,
    invites,
    isOwner,
    canLeave,
    needsSignIn,
    pendingRunId,
    guest,
    spectator,
    notInvited,
    dismissNotInvited,
    addInvite,
    removeMember,
    viewAsGuest,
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
