import { beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import {
  apply,
  applyChanges,
  capture,
  changedGroups,
  checkConflicts,
  DELETE,
  fromDoc,
  groupChanges,
  isEmpty,
  docLeaves,
  pathKey,
  signature,
  stableJson,
  stateLeaves,
  subtree,
  toDoc,
  type Commit,
  type Path,
  type Stores,
} from '../snapshot'
import { useAttemptsStore } from '@/stores/attempts'
import { useEncountersStore, type Encounter } from '@/stores/encounters'
import { useProgressStore } from '@/stores/progress'
import { useSettingsStore } from '@/stores/settings'

const pair: Encounter = {
  status: 'caught',
  placement: 'box',
  players: [
    { species: 'patrat', speciesId: 504 },
    { species: 'purrloin', speciesId: 509 },
  ],
}

let stores: Stores

beforeEach(() => {
  localStorage.clear()
  setActivePinia(createPinia())
  stores = {
    settings: useSettingsStore(),
    attempts: useAttemptsStore(),
    encounters: useEncountersStore(),
    progress: useProgressStore(),
  }
})

/** A commit for one group, from the leaves before and after an edit. */
function commitFor(group: Path, before: ReturnType<typeof stateLeaves>, after: typeof before) {
  const base = subtree(before, group)
  const target = subtree(after, group)
  return {
    group,
    base: signature(base),
    target: signature(target),
    changes: groupChanges(group, base, target),
  } satisfies Commit
}

describe('capture', () => {
  it('collects settings, tabs, encounters and progress as plain JSON', () => {
    stores.encounters.save('route-1', { ...pair, nickname: undefined })
    stores.progress.toggle('cheren')
    const state = capture(stores)

    expect(state.settings.runName).toBe('Unova — Black 2 / White 2')
    expect(state.attempts).toEqual([{ id: 'run-1', name: 'Run 1' }])
    expect(state.encounters['run-1']!['route-1']).toEqual(pair)
    expect('nickname' in state.encounters['run-1']!['route-1']!).toBe(false) // no undefined
    expect(state.progress).toEqual({ 'run-1': ['cheren'] })
    expect(isEmpty(state)).toBe(false)
    expect(isEmpty({ ...state, encounters: {}, progress: {} })).toBe(true)
  })
})

describe('shared document', () => {
  it('round-trips the state', () => {
    stores.attempts.add()
    stores.encounters.save('route-1', pair)
    stores.progress.toggle('roxie')
    const state = capture(stores)
    expect(fromDoc(JSON.parse(JSON.stringify(toDoc(state))))).toEqual(state)
  })

  it('stores one field per setting, tab field, encounter field, Pokémon and boss', () => {
    stores.encounters.save('route-1', { ...pair, nickname: 'Pat' })
    stores.progress.toggle('cheren')
    const keys = [...stateLeaves(capture(stores)).values()].map((l) => l.path.join('.'))

    expect(keys).toEqual(
      expect.arrayContaining([
        'settings.runName',
        'settings.soulLink',
        'attempts.run-1.name',
        'attempts.run-1.order',
        'encounters.run-1.route-1.status',
        'encounters.run-1.route-1.nickname',
        'encounters.run-1.route-1.placement',
        'encounters.run-1.route-1.players.0',
        'encounters.run-1.route-1.players.1',
        'progress.run-1.cheren',
      ]),
    )
  })

  it('compares values regardless of key order', () => {
    expect(stableJson({ b: 1, a: { d: 2, c: 3 } })).toBe(stableJson({ a: { c: 3, d: 2 }, b: 1 }))
  })
})

describe('changes', () => {
  it('groups changes by encounter, setting and boss', () => {
    stores.encounters.save('route-1', pair)
    const before = stateLeaves(capture(stores))
    stores.encounters.save('route-1', { ...pair, nickname: 'Pat' })
    stores.progress.toggle('cheren')
    stores.settings.runName = 'Renamed'
    const after = stateLeaves(capture(stores))

    expect(changedGroups(before, after).map((g) => g.join('.'))).toEqual(
      expect.arrayContaining([
        'encounters.run-1.route-1',
        'progress.run-1.cheren',
        'settings.runName',
      ]),
    )
    expect(changedGroups(before, after)).toHaveLength(3)
    expect(commitFor(['encounters', 'run-1', 'route-1'], before, after).changes).toEqual([
      { path: ['encounters', 'run-1', 'route-1', 'nickname'], value: 'Pat' },
    ])
  })

  it('deletes a cleared encounter as one write', () => {
    stores.encounters.save('route-1', pair)
    const before = stateLeaves(capture(stores))
    stores.encounters.remove('route-1')
    const after = stateLeaves(capture(stores))

    expect(commitFor(['encounters', 'run-1', 'route-1'], before, after).changes).toEqual([
      { path: ['encounters', 'run-1', 'route-1'], value: DELETE },
    ])
  })
})

describe('checkConflicts (compare-and-set)', () => {
  const group = ['encounters', 'run-1', 'route-1']

  /** The server document and a commit made from an older view of it. */
  function setup() {
    stores.encounters.save('route-1', pair)
    const seen = stateLeaves(capture(stores))
    const server = toDoc(capture(stores))
    return { seen, server }
  }

  it('accepts an edit to what the editor saw', () => {
    const { seen, server } = setup()
    stores.encounters.save('route-1', { ...pair, nickname: 'Mine' })
    const commit = commitFor(group, seen, stateLeaves(capture(stores)))

    expect(checkConflicts(server, [commit]).accepted).toEqual([commit])
  })

  it('refuses an edit when someone else changed the encounter first', () => {
    const { seen, server } = setup()
    applyChanges(server, [{ path: [...group, 'nickname'], value: 'Theirs' }])
    stores.encounters.save('route-1', { ...pair, nickname: 'Mine' })
    const commit = commitFor(group, seen, stateLeaves(capture(stores)))

    expect(checkConflicts(server, [commit]).rejected).toEqual([commit])
  })

  it('refuses editing an encounter someone else just cleared', () => {
    const { seen, server } = setup()
    applyChanges(server, [{ path: group, value: DELETE }])
    stores.encounters.save('route-1', { ...pair, nickname: 'Mine' })
    const commit = commitFor(group, seen, stateLeaves(capture(stores)))

    expect(checkConflicts(server, [commit]).rejected).toEqual([commit])
  })

  it('refuses clearing an encounter someone else just edited', () => {
    const { seen, server } = setup()
    applyChanges(server, [{ path: [...group, 'nickname'], value: 'Theirs' }])
    stores.encounters.remove('route-1')
    const commit = commitFor(group, seen, stateLeaves(capture(stores)))

    expect(checkConflicts(server, [commit]).rejected).toEqual([commit])
  })

  it('accepts when the server already has the same result', () => {
    const { seen, server } = setup()
    applyChanges(server, [{ path: [...group, 'nickname'], value: 'Same' }])
    stores.encounters.save('route-1', { ...pair, nickname: 'Same' })
    const commit = commitFor(group, seen, stateLeaves(capture(stores)))

    expect(checkConflicts(server, [commit]).accepted).toEqual([commit])
  })

  it('only checks the edited group: other changes on the server are fine', () => {
    const { seen, server } = setup()
    applyChanges(server, [{ path: ['encounters', 'run-1', 'route-2', 'status'], value: 'missed' }])
    stores.encounters.save('route-1', { ...pair, nickname: 'Mine' })
    const commit = commitFor(group, seen, stateLeaves(capture(stores)))

    expect(checkConflicts(server, [commit]).accepted).toEqual([commit])
    expect(docLeaves(server).has(pathKey(['encounters', 'run-1', 'route-2', 'status']))).toBe(true)
  })
})

describe('apply', () => {
  it('replaces the shared state but keeps the selected tab when it still exists', () => {
    stores.attempts.add() // run-2, selected
    apply(stores, {
      settings: { runName: 'Shared run', soulLink: false },
      attempts: [
        { id: 'run-1', name: 'Run 1' },
        { id: 'run-2', name: 'Second' },
      ],
      encounters: { 'run-2': { 'route-1': pair }, gone: { 'route-9': pair } },
      progress: { 'run-1': ['cheren'] },
    })

    expect(stores.settings.runName).toBe('Shared run')
    expect(stores.settings.soulLink).toBe(false)
    expect(stores.attempts.activeId).toBe('run-2')
    expect(stores.attempts.attempts[1]!.name).toBe('Second')
    expect(stores.encounters.get('route-1')).toEqual(pair)
    expect(Object.keys(stores.encounters.all).sort()).toEqual(['run-1', 'run-2']) // no "gone"
    expect(stores.progress.all).toEqual({ 'run-1': ['cheren'] })
  })

  it('selects the first tab when the selected one no longer exists', () => {
    stores.attempts.add() // run-2
    apply(stores, { attempts: [{ id: 'run-1', name: 'Run 1' }] })
    expect(stores.attempts.activeId).toBe('run-1')
    expect(stores.encounters.encounters).toEqual({})
  })

  it('drops half-written encounters (no status)', () => {
    apply(stores, {
      encounters: { 'run-1': { bad: { nickname: 'x', players: [null, null] }, good: pair } },
    })
    expect(Object.keys(stores.encounters.encounters)).toEqual(['good'])
  })
})
