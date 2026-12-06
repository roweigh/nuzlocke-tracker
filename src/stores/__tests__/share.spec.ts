import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { BACKUP_KEY, isShareId, randomShareId, SHARE_KEY, useShareStore } from '../share'
import { useEncountersStore, type Encounter } from '../encounters'
import { useProgressStore } from '../progress'
import { useSettingsStore } from '../settings'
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
  notify(id: string) {
    const data = this.docs.get(id)
    const copy = data ? (JSON.parse(JSON.stringify(data)) as unknown) : null
    setTimeout(() => this.listeners.get(id)?.forEach((cb) => cb(copy)))
  },
}))

vi.mock('@/sync/config', () => ({ syncConfigured: true, firebaseConfig: {} }))
vi.mock('@/sync/remote', async () => {
  const { applyChanges, checkConflicts } = await import('@/sync/snapshot')
  return {
    getRemote: () =>
      Promise.resolve({
        async create(id: string, doc: object) {
          fake.docs.set(id, JSON.parse(JSON.stringify(doc)) as Record<string, unknown>)
          fake.notify(id)
        },
        subscribe(id: string, onData: (data: unknown) => void) {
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
function device() {
  const pinia = createPinia()
  const on = <T>(fn: () => T): T => {
    setActivePinia(pinia)
    return fn()
  }
  const d = {
    on,
    share: on(() => useShareStore()),
    encounters: on(() => useEncountersStore()),
    settings: on(() => useSettingsStore()),
    save: (slug: string, e: Encounter) => on(() => useEncountersStore().save(slug, e)),
    get: (slug: string) => on(() => useEncountersStore().get(slug)),
    slugs: () => on(() => Object.keys(useEncountersStore().encounters).sort()),
    beaten: () => on(() => [...useProgressStore().beaten].sort()),
    beat: (boss: string) => on(() => useProgressStore().toggle(boss)),
  }
  devices.push(d)
  return d
}

const settle = async () => {
  for (let i = 0; i < 8; i++) {
    await flushPromises()
    await new Promise((r) => setTimeout(r))
  }
}

beforeEach(() => {
  localStorage.clear()
  fake.docs.clear()
  fake.listeners.clear()
  fake.commits.length = 0
  fake.offline = false
  fake.hold = null
  window.history.replaceState(null, '', '/')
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

  localStorage.clear()
  const b = device()
  b.save('route-9', pair('lillipup'))
  await b.share.join(id)
  await settle()
  fake.commits.length = 0
  return { a, b, id }
}

describe('sharing', () => {
  it('creates a link with a random ID and goes live', async () => {
    const a = device()
    a.save('route-1', pair('patrat'))
    await a.share.start()
    await settle()

    const id = a.share.shareId!
    expect(isShareId(id)).toBe(true)
    expect(a.share.status).toBe('live')
    expect(a.share.link).toBe(`${window.location.origin}/?run=${id}`)
    expect(window.location.search).toBe(`?run=${id}`)
    expect(localStorage.getItem(SHARE_KEY)).toBe(id)
    expect(fake.docs.get(id)).toMatchObject({
      v: 2,
      encounters: { 'run-1': { 'route-1': { status: 'caught' } } },
    })
  })

  it("joins from a link: shows the shared run and sets the joiner's own data aside", async () => {
    const { b } = await shareAndJoin()

    expect(b.share.status).toBe('live')
    expect(b.slugs()).toEqual(['route-1'])
    expect(b.share.hasBackup).toBe(true)
    expect(JSON.parse(localStorage.getItem(BACKUP_KEY)!)).toMatchObject({
      encounters: { 'run-1': { 'route-9': { players: [{ species: 'lillipup' }, {}] } } },
    })
    // Joining doesn't write anything back.
    expect(fake.commits).toEqual([])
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
    await settle()

    for (const d of [a, b]) {
      expect(d.settings.runName).toBe('Renamed')
      expect(d.settings.randomized).toBe(true)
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
    expect(localStorage.getItem(BACKUP_KEY)).toBeNull()
    expect(window.location.search).toBe('')

    // No longer synced, either way.
    a.save('route-5', pair('pidove'))
    b.save('route-6', pair('sewaddle'))
    await settle()
    expect(b.slugs()).toEqual(['route-6', 'route-9'])
    expect(a.slugs()).toEqual(['route-1', 'route-5'])
  })

  it("reports a link to a run that doesn't exist, keeping local data", async () => {
    const b = device()
    b.save('route-9', pair('lillipup'))
    await b.share.join('x'.repeat(20))
    await settle()

    expect(b.share.status).toBe('error')
    expect(b.share.error).toMatch(/doesn't exist/)
    expect(b.share.shareId).toBeNull()
    expect(b.share.hasBackup).toBe(false)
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

    expect(b.share.status).toBe('live')
    expect(fake.docs.get(id)!.v).toBe(2)
    expect(b.on(() => useSettingsStore().runName)).toBe('Old run')
    expect(b.on(() => useEncountersStore().get('route-1'))?.nickname).toBe('Pat')
    expect(b.on(() => useProgressStore().isBeaten('cheren'))).toBe(true)
  })

  it('joins from ?run= on startup, and reconnects after a reload', async () => {
    const a = device()
    a.save('route-1', pair('patrat'))
    await a.share.start()
    await settle()
    const id = a.share.shareId!

    localStorage.clear()
    window.history.replaceState(null, '', `/?run=${id}`)
    const b = device()
    await b.share.init()
    await settle()
    expect(b.share.status).toBe('live')
    expect(b.slugs()).toEqual(['route-1'])

    // "Reload": a fresh device reading the same storage reconnects without the link.
    window.history.replaceState(null, '', '/')
    const reloaded = device()
    expect(reloaded.share.shareId).toBe(id)
    await reloaded.share.init()
    await settle()
    expect(reloaded.share.status).toBe('live')
    expect(window.location.search).toBe(`?run=${id}`)
  })
})
