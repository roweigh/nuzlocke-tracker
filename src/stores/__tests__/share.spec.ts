import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { useAttemptsStore } from '../attempts'
import { isShareId, randomShareId, SHARE_KEY, useShareStore } from '../share'
import { ATTEMPTS_STORAGE_KEY, useEncountersStore, type Encounter } from '../encounters'
import { useProgressStore } from '../progress'
import { useSettingsStore } from '../settings'
import { useAuthStore } from '../auth'
import type { Commit } from '@/sync/snapshot'

/**
 * An in-memory stand-in for Firestore: documents, async snapshots, and transactional commits
 * using the app's own compare-and-set check. `offline` makes commits fail; `hold` delays the next
 * commit until released.
 */
const fake = vi.hoisted(() => ({
  docs: new Map<string, Record<string, unknown>>(),
  listeners: new Map<string, Set<(data: unknown) => void>>(),
  commits: [] as Commit[][],
  offline: false,
  hold: null as Promise<void> | null,
  /** Subscribing fails as Firestore does for someone who isn't a member. */
  denied: false,
  /** Everyone counts as invited (most tests aren't about invites). */
  inviteAll: true,
  /** The next device to load sign-in starts signed out. */
  signedOut: false,
  userCount: 0,
  newUser() {
    const n = ++this.userCount
    return { uid: `uid-${n}`, name: `Player ${n}`, email: `player${n}@example.com`, photo: null }
  },
  notify(id: string) {
    const data = this.docs.get(id)
    const copy = data ? (JSON.parse(JSON.stringify(data)) as unknown) : null
    setTimeout(() => this.listeners.get(id)?.forEach((cb) => cb(copy)))
  },
}))

vi.mock('@/sync/config', () => ({ syncConfigured: true, firebaseConfig: {} }))
vi.mock('@/sync/auth', () => ({
  // Each device (Pinia) loads its own sign-in, signed in as a new person unless `fake.signedOut`.
  getAuthApi: () => {
    type U = ReturnType<typeof fake.newUser> | null
    let user: U = fake.signedOut ? null : fake.newUser()
    const listeners = new Set<(u: U) => void>()
    const set = (u: U) => {
      user = u
      listeners.forEach((cb) => cb(u))
    }
    return Promise.resolve({
      onUser(cb: (u: U) => void) {
        listeners.add(cb)
        cb(user)
        return () => listeners.delete(cb)
      },
      signIn: async () => set(fake.newUser()),
      signOut: async () => set(null),
    })
  },
}))
vi.mock('@/sync/remote', async () => {
  const { applyChanges, checkConflicts } = await import('@/sync/snapshot')
  return {
    getRemote: () =>
      Promise.resolve({
        async create(id: string, doc: object) {
          fake.docs.set(id, JSON.parse(JSON.stringify(doc)) as Record<string, unknown>)
          fake.notify(id)
        },
        // Like the rules: only invited people (or members) can join a run that has members.
        async join(id: string, uid: string, name: string, email: string | null) {
          const doc = fake.docs.get(id)
          if (!doc) throw Object.assign(new Error('No document'), { code: 'not-found' })
          const members = doc.members as Record<string, string> | undefined
          const invites = (doc.invites as string[] | undefined) ?? []
          if (
            !fake.inviteAll &&
            members &&
            !(uid in members) &&
            !(email && invites.includes(email))
          ) {
            throw Object.assign(new Error('Missing permissions'), { code: 'permission-denied' })
          }
          doc.members = { ...members, [uid]: name }
          if (email) doc.memberEmails = { ...(doc.memberEmails as object), [uid]: email }
          fake.notify(id)
        },
        async invite(id: string, email: string) {
          const doc = fake.docs.get(id)!
          doc.invites = [...new Set([...((doc.invites as string[]) ?? []), email])]
          fake.notify(id)
        },
        async removeMember(id: string, uid: string, email: string | null) {
          const doc = fake.docs.get(id)!
          doc.invites = ((doc.invites as string[]) ?? []).filter((e) => e !== email)
          delete (doc.members as Record<string, string>)[uid]
          delete (doc.memberEmails as Record<string, string>)[uid]
          fake.notify(id)
        },
        subscribe(id: string, onData: (data: unknown) => void, onError: (e: Error) => void) {
          if (fake.denied) {
            setTimeout(() =>
              onError(
                Object.assign(new Error('Missing permissions'), { code: 'permission-denied' }),
              ),
            )
            return () => {}
          }
          const set = fake.listeners.get(id) ?? new Set()
          set.add(onData)
          fake.listeners.set(id, set)
          fake.notify(id)
          return () => set.delete(onData)
        },
        async commit(id: string, commits: Commit[]) {
          const held = fake.hold
          fake.hold = null
          if (held) await held
          if (fake.offline) throw new Error('offline')
          fake.commits.push(commits)
          const doc = fake.docs.get(id)!
          const { accepted, rejected } = checkConflicts(doc, commits)
          applyChanges(
            doc,
            accepted.flatMap((c) => c.changes),
          )
          fake.notify(id)
          return { rejected: rejected.map((c) => c.group) }
        },
      }),
  }
})

const pair = (species: string, nickname?: string): Encounter => ({
  ...(nickname ? { nickname } : {}),
  status: 'caught',
  placement: 'box',
  players: [
    { species, speciesId: 1 },
    { species: `${species}-2`, speciesId: 2 },
  ],
})

const devices: { share: { leave(): void } }[] = []

/** A device: its own Pinia (stores). */
function device({ signedOut = false } = {}) {
  const pinia = createPinia()
  const on = <T>(fn: () => T): T => {
    setActivePinia(pinia)
    return fn()
  }
  const d = {
    on,
    share: on(() => useShareStore()),
    auth: on(() => useAuthStore()),
    signIn: () => on(() => useAuthStore().signIn()),
    signOut: () => on(() => useAuthStore().signOut()),
    encounters: on(() => useEncountersStore()),
    settings: on(() => useSettingsStore()),
    save: (slug: string, e: Encounter) => on(() => useEncountersStore().save(slug, e)),
    get: (slug: string) => on(() => useEncountersStore().get(slug)),
    slugs: () => on(() => Object.keys(useEncountersStore().encounters).sort()),
    beaten: () => on(() => [...useProgressStore().beaten].sort()),
    beat: (boss: string) => on(() => useProgressStore().toggle(boss)),
  }
  // Load sign-in now, so `signedOut` applies to this device.
  fake.signedOut = signedOut
  void d.auth.init()
  fake.signedOut = false
  devices.push(d)
  return d
}

const settle = async () => {
  for (let i = 0; i < 8; i++) {
    await flushPromises()
    await new Promise((r) => setTimeout(r))
  }
}

/** Another browser: nothing saved, and no link open. (Devices in a test share one window.) */
function newBrowser() {
  localStorage.clear()
  sessionStorage.clear()
  window.history.replaceState(null, '', '/')
}

beforeEach(() => {
  newBrowser()
  fake.docs.clear()
  fake.listeners.clear()
  fake.commits.length = 0
  fake.offline = false
  fake.hold = null
  fake.denied = false
  fake.inviteAll = true
})

afterEach(() => {
  // Stop retry timers and listeners.
  for (const d of devices.splice(0)) d.share.leave()
})

describe('share IDs', () => {
  it('are random 20-character base62 strings', () => {
    const ids = Array.from({ length: 50 }, randomShareId)
    expect(ids.every(isShareId)).toBe(true)
    expect(new Set(ids).size).toBe(50)
    expect(isShareId('short')).toBe(false)
    expect(isShareId('a'.repeat(19) + '-')).toBe(false)
  })
})

/** A shares its run; B (another browser, with its own data) opens the link. */
async function shareAndJoin() {
  const a = device()
  a.save('route-1', pair('patrat'))
  await a.share.start()
  await settle()
  const id = a.share.shareId!

  newBrowser()
  const b = device()
  b.save('route-9', pair('lillipup'))
  await b.share.join(id)
  await settle()
  fake.commits.length = 0
  return { a, b, id }
}

/** The locations in the browser's own saved tracker. */
const ownSlugs = () => {
  const saved = JSON.parse(localStorage.getItem(ATTEMPTS_STORAGE_KEY) ?? '{}') as Record<
    string,
    object
  >
  return Object.values(saved).flatMap((run) => Object.keys(run))
}

describe('sharing', () => {
  it('links to the encounters page when shared from another page', async () => {
    window.history.replaceState(null, '', '/graveyard')
    const a = device()
    a.save('route-1', pair('patrat'))
    await a.share.start()
    await settle()

    const id = a.share.shareId!
    expect(window.location.pathname).toBe(`/run/${id}/graveyard`)
    expect(a.share.link).toBe(`${window.location.origin}/run/${id}`)
  })

  it('creates a link with a random ID and goes live', async () => {
    const a = device()
    a.save('route-1', pair('patrat'))
    await a.share.start()
    await settle()

    const id = a.share.shareId!
    expect(isShareId(id)).toBe(true)
    expect(a.share.status).toBe('live')
    expect(a.share.link).toBe(`${window.location.origin}/run/${id}`)
    expect(window.location.pathname).toBe(`/run/${id}`)
    expect(sessionStorage.getItem(SHARE_KEY)).toBe(id)
    const user = a.auth.user!
    expect(fake.docs.get(id)).toMatchObject({
      v: 2,
      owner: user.uid,
      members: { [user.uid]: user.name },
      encounters: { 'run-1': { 'route-1': { status: 'caught' } } },
    })
    expect(a.share.members).toEqual([{ uid: user.uid, name: user.name, email: user.email }])
  })

  it("joins from a link: shows the shared run and leaves the joiner's own data alone", async () => {
    const { a, b } = await shareAndJoin()

    expect(b.share.status).toBe('live')
    expect(b.slugs()).toEqual(['route-1'])
    expect(b.share.hasOwnRun()).toBe(true)
    expect(ownSlugs()).toEqual(['route-9'])
    // Joining adds B to the members, and doesn't write anything else back.
    expect(fake.commits).toEqual([])
    expect(b.share.members.map((m) => m.uid)).toEqual([a.auth.user!.uid, b.auth.user!.uid])
    expect(a.share.members).toHaveLength(2)
  })

  it.each(['signed in', 'as a guest'])('opens the latest run %s', async (how) => {
    const guest = how === 'as a guest'
    const a = device()
    a.on(() => useAttemptsStore().add())
    a.on(() => useAttemptsStore().add())
    a.on(() => useAttemptsStore().select('run-1')) // the sharer's own tab doesn't matter
    await a.share.start()
    await settle()
    const id = a.share.shareId!
    expect(a.on(() => useAttemptsStore().activeId)).toBe('run-1')

    newBrowser()
    const b = device({ signedOut: guest })
    await b.share.join(id)
    if (guest) await b.share.viewAsGuest()
    await settle()
    const tab = () => b.on(() => useAttemptsStore().activeId)
    expect(tab()).toBe('run-3')

    // Only on opening: later changes, signing in and reloading keep the picked tab.
    b.on(() => useAttemptsStore().select('run-2'))
    a.on(() => useAttemptsStore().add())
    await settle()
    expect(tab()).toBe('run-2')
    if (guest) await b.signIn()
    await settle()
    expect(tab()).toBe('run-2')
    const reloaded = device()
    await reloaded.share.init()
    await settle()
    expect(reloaded.on(() => useAttemptsStore().activeId)).toBe('run-2')
  })

  it('syncs edits both ways, live', async () => {
    const { a, b } = await shareAndJoin()

    b.save('route-2', pair('snivy'))
    await settle()
    expect(a.slugs()).toEqual(['route-1', 'route-2'])

    a.on(() => (useSettingsStore().runName = 'Our run'))
    await settle()
    expect(b.settings.runName).toBe('Our run')
    expect(a.share.unsaved).toBe(0)
    expect(b.share.conflicts).toEqual([])
  })

  it('writes only the changed field, and never echoes a received change', async () => {
    const { a, b } = await shareAndJoin()

    b.save('route-1', pair('patrat', 'Pat'))
    await settle()

    expect(a.get('route-1')?.nickname).toBe('Pat')
    expect(fake.commits).toHaveLength(1) // B's only; A applying it doesn't write
    expect(fake.commits[0]!.map((c) => c.changes)).toEqual([
      [{ path: ['encounters', 'run-1', 'route-1', 'nickname'], value: 'Pat' }],
    ])
  })
})

describe('editing at the same time', () => {
  it('keeps edits to different routes', async () => {
    const { a, b } = await shareAndJoin()

    a.save('route-3', pair('tepig'))
    b.save('route-4', pair('oshawott'))
    await settle()

    expect(a.slugs()).toEqual(['route-1', 'route-3', 'route-4'])
    expect(b.slugs()).toEqual(['route-1', 'route-3', 'route-4'])
  })

  it('keeps both bosses ticked at once', async () => {
    const { a, b } = await shareAndJoin()

    a.beat('cheren')
    b.beat('roxie')
    await settle()

    expect(a.beaten()).toEqual(['cheren', 'roxie'])
    expect(b.beaten()).toEqual(['cheren', 'roxie'])
  })

  it('keeps simultaneous setting changes to different settings', async () => {
    const { a, b } = await shareAndJoin()

    a.on(() => (useSettingsStore().runName = 'Renamed'))
    b.on(() => (useSettingsStore().randomized = true))
    b.on(() => (useSettingsStore().levelRanking = true))
    await settle()

    for (const d of [a, b]) {
      expect(d.settings.runName).toBe('Renamed')
      expect(d.settings.randomized).toBe(true)
      expect(d.settings.levelRanking).toBe(true)
    }
  })

  it('first edit wins on the same encounter; the other is refused, reverted and reported', async () => {
    const { a, b } = await shareAndJoin()

    a.save('route-1', pair('patrat', 'Alpha'))
    b.save('route-1', pair('patrat', 'Bravo'))
    await settle()

    // A committed first; B's edit was based on the old value, so it can't overwrite A's.
    expect(a.get('route-1')?.nickname).toBe('Alpha')
    expect(b.get('route-1')?.nickname).toBe('Alpha')
    expect(a.share.conflicts).toEqual([])
    expect(b.share.conflicts).toEqual(['Route 1 (Run 1)'])
    expect(b.share.unsaved).toBe(0)

    b.share.dismissConflicts()
    expect(b.share.conflicts).toEqual([])
  })

  it("doesn't flicker: a snapshot arriving before your save keeps your edit showing", async () => {
    const { a, b } = await shareAndJoin()
    let release!: () => void
    fake.hold = new Promise((r) => (release = r))

    b.save('route-1', pair('patrat', 'Pending')) // B's commit is held
    await settle()
    a.save('route-3', pair('tepig')) // A's lands, and its snapshot reaches B
    await settle()

    expect(b.slugs()).toEqual(['route-1', 'route-3'])
    expect(b.get('route-1')?.nickname).toBe('Pending')
    expect(b.share.status).toBe('live')
    expect(b.share.unsaved).toBe(1)

    release()
    await settle()
    expect(a.get('route-1')?.nickname).toBe('Pending')
    expect(b.share.unsaved).toBe(0)
  })
})

describe('offline edits', () => {
  it("can't overwrite a newer change made meanwhile: refused on reconnect", async () => {
    const { a, b } = await shareAndJoin()

    fake.offline = true
    b.save('route-1', pair('patrat', 'Stale'))
    await settle()
    expect(b.share.status).toBe('offline')
    expect(b.share.unsaved).toBe(1)

    fake.offline = false
    a.save('route-1', pair('patrat', 'Newer')) // lands; its snapshot makes B retry
    await settle()

    expect(a.get('route-1')?.nickname).toBe('Newer')
    expect(b.get('route-1')?.nickname).toBe('Newer')
    expect(b.share.conflicts).toEqual(['Route 1 (Run 1)'])
    expect(b.share.status).toBe('live')
  })

  it('saves offline edits to things nobody else touched', async () => {
    const { a, b } = await shareAndJoin()

    fake.offline = true
    b.save('route-2', pair('snivy'))
    await settle()
    expect(b.share.status).toBe('offline')

    fake.offline = false
    a.save('route-3', pair('tepig'))
    await settle()

    expect(a.slugs()).toEqual(['route-1', 'route-2', 'route-3'])
    expect(b.share.conflicts).toEqual([])
    expect(b.share.unsaved).toBe(0)
    expect(b.share.status).toBe('live')
  })
})

describe('leaving and links', () => {
  it("restores the joiner's own data on leaving", async () => {
    const { a, b } = await shareAndJoin()

    b.share.leave()
    await settle()
    expect(b.share.status).toBe('off')
    expect(b.share.shareId).toBeNull()
    expect(b.slugs()).toEqual(['route-9'])
    expect(ownSlugs()).toEqual(['route-9'])
    expect(window.location.pathname).toBe('/')

    // No longer synced, either way.
    a.save('route-5', pair('pidove'))
    b.save('route-6', pair('sewaddle'))
    await settle()
    expect(b.slugs()).toEqual(['route-6', 'route-9'])
    expect(a.slugs()).toEqual(['route-1', 'route-5'])
  })

  it('keeps a copy of the run on leaving without a tracker of your own', async () => {
    const a = device()
    a.save('route-1', pair('patrat'))
    await a.share.start()
    await settle()
    const id = a.share.shareId!

    newBrowser()
    const b = device()
    await b.share.join(id)
    await settle()
    expect(b.share.hasOwnRun()).toBe(false)
    b.share.leave()
    await settle()
    expect(b.slugs()).toEqual(['route-1'])
    expect(ownSlugs()).toEqual(['route-1'])
  })

  it('shows your own tracker without /run/<id>, not the last shared run', async () => {
    const { b, id } = await shareAndJoin()
    b.save('route-2', pair('snivy')) // saved to the shared run only
    await settle()
    expect(ownSlugs()).toEqual(['route-9'])

    window.history.replaceState(null, '', '/')
    const plain = device()
    await plain.share.init()
    await settle()
    expect(plain.share.shareId).toBeNull()
    expect(plain.share.status).toBe('off')
    expect(plain.slugs()).toEqual(['route-9'])

    // The link still opens the run.
    window.history.replaceState(null, '', `/run/${id}`)
    const linked = device()
    await linked.share.init()
    await settle()
    expect(linked.slugs()).toEqual(['route-1', 'route-2'])
  })

  it('shows an empty tracker without /run/<id> after sharing yours', async () => {
    const a = device()
    a.save('route-1', pair('patrat'))
    await a.share.start()
    await settle()

    window.history.replaceState(null, '', '/')
    const plain = device()
    await plain.share.init()
    await settle()
    expect(plain.share.shareId).toBeNull()
    expect(plain.slugs()).toEqual([])
  })

  it('goes back to your own tracker from a bad link', async () => {
    const own = device()
    own.save('route-9', pair('lillipup'))
    await settle()

    for (const id of ['bad', 'x'.repeat(20)]) {
      window.history.replaceState(null, '', `/run/${id}`)
      const b = device()
      await b.share.init()
      await settle()
      expect(b.share.status).toBe('error')
      expect(window.location.pathname).toBe('/')
      expect(b.slugs()).toEqual(['route-9'])
    }
  })

  it("reports a link to a run that doesn't exist, keeping local data", async () => {
    const b = device()
    b.save('route-9', pair('lillipup'))
    await b.share.join('x'.repeat(20))
    await settle()

    expect(b.share.status).toBe('error')
    expect(b.share.error).toMatch(/doesn't exist/)
    expect(b.share.shareId).toBeNull()
    expect(window.location.pathname).toBe('/')
    expect(b.slugs()).toEqual(['route-9'])
  })

  it('rejects a malformed link', async () => {
    const b = device()
    await b.share.join('bad id')
    expect(b.share.status).toBe('error')
    expect(b.share.shareId).toBeNull()
  })

  it('refuses a document from an older version', async () => {
    fake.docs.set('y'.repeat(20), { settings: {} })
    const b = device()
    await b.share.join('y'.repeat(20))
    await settle()
    expect(b.share.status).toBe('error')
    expect(b.share.error).toMatch(/older version/)
  })

  it('upgrades a version-1 run and opens it with its data', async () => {
    const id = 'z'.repeat(20)
    fake.docs.set(id, {
      v: 1,
      settings: { runName: 'Old run', soulLink: true },
      attempts: [{ id: 'run-1', name: 'Run 1' }],
      encounters: { 'run-1': { 'route-1': pair('patrat', 'Pat') } },
      progress: { 'run-1': ['cheren'] },
    })
    const b = device()
    await b.share.join(id)
    await settle()

    expect(b.share.error).toBeNull()
    expect(b.share.status).toBe('live')
    expect(fake.docs.get(id)).toMatchObject({
      v: 2,
      members: { [b.auth.user!.uid]: b.auth.user!.name },
    })
    expect(b.on(() => useSettingsStore().runName)).toBe('Old run')
    expect(b.on(() => useEncountersStore().get('route-1'))?.nickname).toBe('Pat')
    expect(b.on(() => useProgressStore().isBeaten('cheren'))).toBe(true)
  })

  it('asks to sign in before sharing, then shares', async () => {
    const a = device({ signedOut: true })
    await a.share.start()
    expect(a.share.needsSignIn).toBe(true)
    expect(a.share.shareId).toBeNull()
    expect(fake.docs.size).toBe(0)

    await a.signIn()
    await settle()
    expect(a.share.needsSignIn).toBe(false)
    expect(a.share.status).toBe('live')
    expect(fake.docs.size).toBe(1)
  })

  it('opens a link after signing in, keeping the link meanwhile', async () => {
    const a = device()
    a.save('route-1', pair('patrat'))
    await a.share.start()
    await settle()
    const id = a.share.shareId!

    newBrowser()
    window.history.replaceState(null, '', `/run/${id}`)
    const b = device({ signedOut: true })
    await b.share.init()
    await settle()
    expect(b.share.needsSignIn).toBe(true)
    expect(b.share.error).toMatch(/Sign in/)
    expect(b.slugs()).toEqual([])
    expect(window.location.pathname).toBe(`/run/${id}`)

    await b.signIn()
    await settle()
    expect(b.share.status).toBe('live')
    expect(b.slugs()).toEqual(['route-1'])
  })

  it('lets signed-in members leave, but not the owner or guests', async () => {
    const { a, b } = await shareAndJoin()
    expect(a.share.owner).toBe(a.auth.user!.uid)
    expect(a.share.canLeave).toBe(false)
    expect(b.share.owner).toBe(a.auth.user!.uid)
    expect(b.share.canLeave).toBe(true)

    await b.signOut()
    expect(b.share.canLeave).toBe(false)
  })

  it('signing out keeps showing the run, read-only', async () => {
    const { a, b } = await shareAndJoin()
    await b.signOut()
    await settle()
    expect(b.share.shareId).not.toBeNull()
    expect(b.share.guest).toBe(true)
    expect(b.slugs()).toEqual(['route-1'])

    // Still live: A's edits arrive. B's own edits aren't saved, and snap back.
    a.save('route-2', pair('lillipup'))
    await settle()
    expect(b.slugs()).toEqual(['route-1', 'route-2'])
    b.save('route-3', pair('pidove'))
    await settle()
    expect(b.slugs()).toEqual(['route-1', 'route-2'])
    expect(JSON.stringify(fake.commits)).not.toContain('route-3')
  })

  it('views a link as a guest: live, read-only, and own data comes back on leaving', async () => {
    const a = device()
    a.save('route-1', pair('patrat'))
    await a.share.start()
    await settle()
    const id = a.share.shareId!

    newBrowser()
    const b = device({ signedOut: true })
    b.save('route-9', pair('lillipup'))
    await b.share.join(id)
    expect(b.share.pendingRunId).toBe(id)
    await b.share.viewAsGuest()
    await settle()

    expect(b.share.status).toBe('live')
    expect(b.share.guest).toBe(true)
    expect(b.share.needsSignIn).toBe(false)
    expect(b.slugs()).toEqual(['route-1'])
    // Viewing doesn't make you a member.
    expect(b.share.members).toHaveLength(1)

    a.beat('cheren')
    await settle()
    expect(b.beaten()).toEqual(['cheren'])

    b.beat('roxie')
    await settle()
    expect(b.beaten()).toEqual(['cheren'])
    expect(a.beaten()).toEqual(['cheren'])

    b.share.leave()
    expect(b.slugs()).toEqual(['route-9'])
  })

  it('a guest who signs in becomes a member and can edit', async () => {
    const a = device()
    await a.share.start()
    await settle()
    const id = a.share.shareId!

    newBrowser()
    const b = device({ signedOut: true })
    await b.share.join(id)
    await b.share.viewAsGuest()
    await settle()
    expect(b.share.guest).toBe(true)

    await b.signIn()
    await settle()
    expect(b.share.guest).toBe(false)
    expect(b.share.members).toHaveLength(2)
    b.save('route-4', pair('pidove'))
    await settle()
    expect(a.slugs()).toEqual(['route-4'])
  })

  it('reconnects as a guest after a reload while signed out', async () => {
    const a = device()
    a.save('route-1', pair('patrat'))
    await a.share.start()
    await settle()
    const id = a.share.shareId!

    newBrowser()
    const b = device({ signedOut: true })
    await b.share.join(id)
    await b.share.viewAsGuest()
    await settle()

    const reloaded = device({ signedOut: true })
    await reloaded.share.init()
    await settle()
    expect(reloaded.share.status).toBe('live')
    expect(reloaded.share.guest).toBe(true)
    expect(reloaded.share.needsSignIn).toBe(false)
    expect(reloaded.slugs()).toEqual(['route-1'])
  })

  it("says so when you're not allowed to see a run", async () => {
    const { id } = await shareAndJoin()
    fake.denied = true
    const c = device()
    await c.share.join(id)
    await settle()
    expect(c.share.status).toBe('error')
    expect(c.share.error).toBe("You don't have access to this shared run.")
  })

  it('joins from /run/<id> on startup, and reconnects after a reload', async () => {
    const a = device()
    a.save('route-1', pair('patrat'))
    await a.share.start()
    await settle()
    const id = a.share.shareId!

    newBrowser()
    window.history.replaceState(null, '', `/run/${id}`)
    const b = device()
    await b.share.init()
    await settle()
    expect(b.share.status).toBe('live')
    expect(b.slugs()).toEqual(['route-1'])

    // "Reload": a fresh device reading the same storage shows the run straight away, and reconnects.
    const reloaded = device()
    expect(reloaded.share.shareId).toBe(id)
    expect(reloaded.slugs()).toEqual(['route-1'])
    await reloaded.share.init()
    await settle()
    expect(reloaded.share.status).toBe('live')
    expect(window.location.pathname).toBe(`/run/${id}`)
  })
})

describe('invites', () => {
  beforeEach(() => {
    fake.inviteAll = false
  })

  /** A shares a run with B invited (or not); B (another browser, signed in) opens the link. */
  async function shareWith({ invited }: { invited: boolean }) {
    const a = device()
    a.save('route-1', pair('patrat'))
    newBrowser()
    const b = device()
    await settle() // both signed in
    window.history.replaceState(null, '', '/')
    const email = b.auth.user!.email!
    await a.share.start(invited ? [email] : [])
    await settle()
    const id = a.share.shareId!
    await b.share.join(id)
    await settle()
    return { a, b, id, email }
  }

  it('saves the invited emails, tidied up, with the run', async () => {
    const a = device()
    await settle()
    const own = a.auth.user!.email!
    await a.share.start([' Friend@Example.com ', 'friend@example.com', 'not an email', own])
    await settle()
    expect(fake.docs.get(a.share.shareId!)?.invites).toEqual(['friend@example.com'])
    expect(a.share.invites).toEqual([{ email: 'friend@example.com', joined: false }])
    expect(a.share.isOwner).toBe(true)
  })

  it('an invited player joins and can edit', async () => {
    const { a, b, email } = await shareWith({ invited: true })
    expect(b.share.guest).toBe(false)
    expect(b.share.notInvited).toBe(false)
    expect(a.share.invites).toEqual([{ email, joined: true }])

    b.save('route-2', pair('snivy'))
    await settle()
    expect(a.slugs()).toEqual(['route-1', 'route-2'])
  })

  it('someone signed in but not invited watches as a guest, and is told why', async () => {
    const { a, b } = await shareWith({ invited: false })
    expect(b.share.status).toBe('live')
    expect(b.share.error).toBeNull()
    expect(b.share.guest).toBe(true)
    expect(b.share.spectator).toBe(true)
    expect(b.share.notInvited).toBe(true)
    expect(b.share.canLeave).toBe(false)
    expect(a.share.members).toHaveLength(1)

    // Live, but B's edits snap back.
    a.save('route-2', pair('snivy'))
    b.save('route-3', pair('pidove'))
    await settle()
    expect(b.slugs()).toEqual(['route-1', 'route-2'])
    expect(JSON.stringify(fake.commits)).not.toContain('route-3')

    b.share.dismissNotInvited()
    expect(b.share.notInvited).toBe(false)
    expect(b.share.spectator).toBe(true)
  })

  it('a guest who signs in without an invite keeps watching', async () => {
    const a = device()
    await a.share.start([])
    await settle()
    newBrowser()
    const b = device({ signedOut: true })
    await b.share.join(a.share.shareId!)
    await b.share.viewAsGuest()
    await settle()

    await b.signIn()
    await settle()
    expect(b.share.spectator).toBe(true)
    expect(b.share.notInvited).toBe(true)
    expect(b.share.error).toBeNull()
  })

  it('inviting someone who is watching lets them edit, without reloading', async () => {
    const { a, b, email } = await shareWith({ invited: false })
    expect(await a.share.addInvite(email.toUpperCase())).toBe(true)
    await settle()
    expect(b.share.guest).toBe(false)
    expect(b.share.notInvited).toBe(false)
    expect(a.share.invites).toEqual([{ email, joined: true }])

    b.save('route-2', pair('snivy'))
    await settle()
    expect(a.slugs()).toEqual(['route-1', 'route-2'])
  })

  it('removing a player makes them a guest, and drops their unsaved edits', async () => {
    const { a, b } = await shareWith({ invited: true })
    fake.offline = true
    b.save('route-2', pair('snivy'))
    await settle()
    expect(b.share.unsaved).toBe(1)
    fake.offline = false

    await a.share.removeMember(b.auth.user!.uid)
    await settle()
    expect(a.share.invites).toEqual([])
    expect(a.share.members).toHaveLength(1)
    expect(b.share.guest).toBe(true)
    expect(b.share.unsaved).toBe(0)
    expect(b.slugs()).toEqual(['route-1'])
  })

  it('only the owner can invite', async () => {
    const { b } = await shareWith({ invited: true })
    expect(b.share.isOwner).toBe(false)
    expect(await b.share.addInvite('someone@example.com')).toBe(false)
  })
})
