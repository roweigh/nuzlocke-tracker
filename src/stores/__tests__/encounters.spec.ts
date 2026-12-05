import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import {
  ATTEMPTS_STORAGE_KEY,
  LEGACY_STORAGE_KEY,
  PARTY_LIMIT,
  placementOf,
  STORAGE_KEY,
  useEncountersStore,
  type Encounter,
} from '../encounters'
import { getPokemonTypes } from '@/api/pokeapi'
import { useSettingsStore } from '../settings'
import { useAttemptsStore } from '../attempts'

vi.mock('@/api/pokeapi', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/api/pokeapi')>()
  return { ...actual, getPokemonTypes: vi.fn<typeof actual.getPokemonTypes>() }
})

const pair: Encounter = {
  nickname: 'Twin',
  status: 'caught',
  players: [
    { species: 'patrat', speciesId: 504, level: 4 },
    { species: 'purrloin', speciesId: 509, nature: 'Timid' },
  ],
}

beforeEach(() => {
  localStorage.clear()
  setActivePinia(createPinia())
})

describe('encounters store', () => {
  it('saves, gets and removes a soul-link encounter', () => {
    const store = useEncountersStore()
    expect(store.get('unova-route-19')).toBeUndefined()

    store.save('unova-route-19', pair)
    expect(store.get('unova-route-19')).toEqual(pair)

    store.remove('unova-route-19')
    expect(store.get('unova-route-19')).toBeUndefined()
  })

  it('persists to localStorage', async () => {
    const store = useEncountersStore()
    store.save('unova-route-19', pair)
    await nextTick()

    expect(JSON.parse(localStorage.getItem(ATTEMPTS_STORAGE_KEY) ?? '{}')).toEqual({
      'run-1': { 'unova-route-19': pair },
    })
  })

  it('loads saved encounters', () => {
    localStorage.setItem(
      ATTEMPTS_STORAGE_KEY,
      JSON.stringify({ 'run-1': { 'unova-route-19': pair } }),
    )
    expect(useEncountersStore().get('unova-route-19')).toEqual(pair)
  })

  it('moves older single-attempt data into Run 1', () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ 'unova-route-19': pair }))
    expect(useEncountersStore().get('unova-route-19')).toEqual(pair)
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull()
  })

  it('keeps each attempt separate', () => {
    const store = useEncountersStore()
    const attempts = useAttemptsStore()
    store.save('unova-route-19', { ...pair, placement: 'party' })
    expect(store.partyCount).toBe(1)

    attempts.add() // Run 2, selected
    expect(store.get('unova-route-19')).toBeUndefined()
    expect(store.partyCount).toBe(0)
    store.save('unova-route-20', pair)

    attempts.select('run-1')
    expect(store.get('unova-route-19')?.nickname).toBe('Twin')
    expect(store.get('unova-route-20')).toBeUndefined()
    expect(store.partyCount).toBe(1)
  })

  it("drops a deleted attempt's encounters", async () => {
    const store = useEncountersStore()
    const attempts = useAttemptsStore()
    store.save('a', pair)
    attempts.add()
    store.save('b', pair)

    attempts.remove('run-2')
    await nextTick()
    const saved = JSON.parse(localStorage.getItem(ATTEMPTS_STORAGE_KEY) ?? '{}')
    expect(Object.keys(saved)).toEqual(['run-1'])
    expect(store.get('a')?.nickname).toBe('Twin')
  })

  it("clears player 2's Pokémon in every attempt", () => {
    const store = useEncountersStore()
    const attempts = useAttemptsStore()
    store.save('a', pair)
    attempts.add()
    store.save('b', pair)
    expect(store.playerTwoCount).toBe(2)

    store.clearPlayerTwo()
    expect(store.playerTwoCount).toBe(0)
    expect(store.get('b')?.players[1]).toBeNull()
    attempts.select('run-1')
    expect(store.get('a')?.players[1]).toBeNull()
  })

  it('discards pre-soul-link data', () => {
    localStorage.setItem(
      LEGACY_STORAGE_KEY,
      JSON.stringify({ 'unova-route-19': { species: 'patrat', speciesId: 504, status: 'caught' } }),
    )

    expect(useEncountersStore().encounters).toEqual({})
    expect(localStorage.getItem(LEGACY_STORAGE_KEY)).toBeNull()
  })

  it('drops malformed entries', () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        'unova-route-19': pair,
        'unova-route-20': { species: 'patrat', status: 'caught' },
        'unova-route-4': { status: 'caught', players: [null] },
      }),
    )
    expect(Object.keys(useEncountersStore().encounters)).toEqual(['unova-route-19'])
  })

  it('ignores corrupt saved data', () => {
    localStorage.setItem(STORAGE_KEY, '{not json')
    expect(useEncountersStore().encounters).toEqual({})
  })
})

describe('party / box', () => {
  const caught = (placement?: 'party' | 'box'): Encounter => ({
    status: 'caught',
    players: [
      { species: 'patrat', speciesId: 504 },
      { species: 'purrloin', speciesId: 509 },
    ],
    ...(placement ? { placement } : {}),
  })

  function fillParty(store: ReturnType<typeof useEncountersStore>, n = PARTY_LIMIT) {
    for (let i = 0; i < n; i++) store.save(`slot-${i}`, caught('party'))
  }

  it('counts only caught pairs in the party', () => {
    const store = useEncountersStore()
    store.save('a', caught('party'))
    store.save('b', caught('box'))
    store.save('c', { ...caught('party'), status: 'fainted' })

    expect(store.partyCount).toBe(1)
  })

  it('drops placement for pairs that are not caught', () => {
    const store = useEncountersStore()
    store.save('a', { ...caught('party'), status: 'fainted' })

    expect(store.get('a')).not.toHaveProperty('placement')
  })

  it('treats a caught pair without placement as boxed', () => {
    const store = useEncountersStore()
    store.save('a', caught())

    expect(placementOf(store.get('a'))).toBe('box')
    expect(store.partyCount).toBe(0)
  })

  it('moves pairs between party and box', () => {
    const store = useEncountersStore()
    store.save('a', caught('box'))

    expect(store.setPlacement('a', 'party')).toBe(true)
    expect(store.partyCount).toBe(1)
    expect(store.setPlacement('a', 'box')).toBe(true)
    expect(store.partyCount).toBe(0)
  })

  it('refuses a 7th pair in the party', () => {
    const store = useEncountersStore()
    fillParty(store)
    store.save('extra', caught('box'))

    expect(store.partyHasRoom()).toBe(false)
    expect(store.setPlacement('extra', 'party')).toBe(false)
    expect(placementOf(store.get('extra'))).toBe('box')
  })

  it('does not count a pair against itself', () => {
    const store = useEncountersStore()
    fillParty(store)

    expect(store.partyHasRoom('slot-0')).toBe(true)
    expect(store.setPlacement('slot-0', 'party')).toBe(true)
  })

  it('refuses to place pairs that are not caught', () => {
    const store = useEncountersStore()
    store.save('a', { ...caught(), status: 'missed' })

    expect(store.setPlacement('a', 'party')).toBe(false)
    expect(store.setPlacement('missing', 'box')).toBe(false)
  })

  it('lists boxed pairs (caught, not in the party)', () => {
    const store = useEncountersStore()
    store.save('a', caught('box'))
    store.save('b', caught('party'))
    store.save('c', caught())
    store.save('d', { ...caught('box'), status: 'fainted' })

    expect(store.boxMembers.map((m) => m.slug)).toEqual(['a', 'c'])
  })

  describe('setParty', () => {
    it('makes exactly these pairs the party, in order, and boxes the rest', () => {
      const store = useEncountersStore()
      store.save('p1', caught('party'))
      store.save('p2', caught('party'))
      store.save('b1', caught('box'))
      store.save('dead', { ...caught(), status: 'fainted' })

      store.setParty(['b1', 'p2', 'dead'])
      expect(store.partyMembers.map((m) => m.slug)).toEqual(['b1', 'p2'])
      expect(placementOf(store.get('p1'))).toBe('box')
      expect(store.get('p1')).not.toHaveProperty('partySince')
      expect(store.get('dead')?.status).toBe('fainted')
    })
  })

  describe('addToParty', () => {
    it('adds boxed pairs in the given order', () => {
      const store = useEncountersStore()
      store.save('z', caught('box'))
      store.save('a', caught('box'))
      store.save('m', caught('box'))

      expect(store.addToParty(['z', 'a'])).toBe(2)
      // Selection order, not slug order.
      expect(store.partyMembers.map((m) => m.slug)).toEqual(['z', 'a'])
      expect(placementOf(store.get('m'))).toBe('box')
    })

    it('stops at the party limit and skips pairs that are not boxed', () => {
      const store = useEncountersStore()
      fillParty(store, PARTY_LIMIT - 1)
      store.save('b1', caught('box'))
      store.save('b2', caught('box'))
      store.save('dead', { ...caught(), status: 'fainted' })

      expect(store.addToParty(['dead', 'b1', 'b2'])).toBe(1)
      expect(store.partyCount).toBe(PARTY_LIMIT)
      expect(placementOf(store.get('b2'))).toBe('box')
      expect(store.get('dead')?.status).toBe('fainted')
    })
  })

  describe('setOutcome', () => {
    it('kills a pair, dropping its party slot', () => {
      const store = useEncountersStore()
      store.save('a', caught('party'))

      expect(store.setOutcome('a', 'fainted')).toBe(true)
      expect(store.get('a')?.status).toBe('fainted')
      expect(store.get('a')).not.toHaveProperty('placement')
      expect(store.get('a')).not.toHaveProperty('partySince')
    })

    it('revives a fainted or missed pair into the box or party', () => {
      const store = useEncountersStore()
      store.save('a', { ...caught(), status: 'fainted' })
      store.save('b', { ...caught(), status: 'missed' })

      expect(store.setOutcome('a', 'box')).toBe(true)
      expect(store.get('a')).toMatchObject({ status: 'caught', placement: 'box' })
      expect(store.setOutcome('b', 'party')).toBe(true)
      expect(store.get('b')).toMatchObject({ status: 'caught', placement: 'party' })
      expect(store.partyCount).toBe(1)
    })

    it('refuses the party when full, but keeps a member in its slot', () => {
      const store = useEncountersStore()
      fillParty(store)
      store.save('extra', { ...caught(), status: 'fainted' })
      const since = store.get('slot-0')?.partySince

      expect(store.setOutcome('extra', 'party')).toBe(false)
      expect(store.get('extra')?.status).toBe('fainted')
      expect(store.setOutcome('slot-0', 'party')).toBe(true)
      expect(store.get('slot-0')?.partySince).toBe(since)
    })

    it('refuses a pair with a blank side, or no encounter', () => {
      const store = useEncountersStore()
      store.save('a', { status: 'missed', players: [{ species: 'patrat', speciesId: 504 }, null] })

      expect(store.setOutcome('a', 'fainted')).toBe(false)
      expect(store.setOutcome('a', 'box')).toBe(false)
      expect(store.get('a')?.status).toBe('missed')
      expect(store.setOutcome('missing', 'box')).toBe(false)
    })

    it('only needs player 1 when not a soul link', () => {
      useSettingsStore().soulLink = false
      const store = useEncountersStore()
      store.save('a', { status: 'missed', players: [{ species: 'patrat', speciesId: 504 }, null] })

      expect(store.setOutcome('a', 'box')).toBe(true)
      expect(store.get('a')).toMatchObject({ status: 'caught', placement: 'box' })
    })
  })

  describe('who fainted', () => {
    it('records who fainted on a kill, and forgets it on revival', () => {
      const store = useEncountersStore()
      store.save('a', caught('party'))

      expect(store.setOutcome('a', 'fainted', 1)).toBe(true)
      expect(store.get('a')).toMatchObject({ status: 'fainted', faintedBy: 1 })

      store.setOutcome('a', 'box')
      expect(store.get('a')).not.toHaveProperty('faintedBy')
    })

    it('drops it from pairs that are not fainted', () => {
      const store = useEncountersStore()
      store.save('a', { ...caught('box'), faintedBy: 'shared' })
      expect(store.get('a')).not.toHaveProperty('faintedBy')
    })
  })

  describe('player 2 data', () => {
    it("counts and clears player 2's Pokémon", () => {
      const store = useEncountersStore()
      store.save('a', caught('party'))
      store.save('b', { status: 'missed', players: [{ species: 'patrat', speciesId: 504 }, null] })
      const since = store.get('a')?.partySince
      expect(store.playerTwoCount).toBe(1)

      store.clearPlayerTwo()
      expect(store.playerTwoCount).toBe(0)
      expect(store.get('a')?.players[1]).toBeNull()
      expect(store.get('a')?.players[0]?.species).toBe('patrat')
      // Placement and party slot are untouched.
      expect(store.get('a')?.placement).toBe('party')
      expect(store.get('a')?.partySince).toBe(since)
    })
  })
})

describe('party order', () => {
  const inParty = (nickname: string): Encounter => ({
    nickname,
    status: 'caught',
    placement: 'party',
    players: [
      { species: 'patrat', speciesId: 504 },
      { species: 'purrloin', speciesId: 509 },
    ],
  })
  const order = (store: ReturnType<typeof useEncountersStore>) =>
    store.partyMembers.map((m) => m.slug)

  afterEach(() => {
    vi.useRealTimers()
  })

  it('orders party pairs by when they joined', () => {
    vi.useFakeTimers()
    const store = useEncountersStore()
    vi.setSystemTime(3000)
    store.save('c', inParty('C'))
    vi.setSystemTime(1000) // earlier timestamp, but saved later — order follows join time
    store.save('a', inParty('A'))
    vi.setSystemTime(2000)
    store.save('b', inParty('B'))

    expect(order(store)).toEqual(['a', 'b', 'c'])
  })

  it('keeps a pair in its slot when it is edited', () => {
    vi.useFakeTimers()
    const store = useEncountersStore()
    vi.setSystemTime(1000)
    store.save('a', inParty('A'))
    vi.setSystemTime(2000)
    store.save('b', inParty('B'))
    vi.setSystemTime(3000)
    store.save('a', inParty('A renamed'))

    expect(order(store)).toEqual(['a', 'b'])
    expect(store.get('a')?.partySince).toBe(1000)
  })

  it('moves a pair to the end when it leaves and rejoins the party', () => {
    vi.useFakeTimers()
    const store = useEncountersStore()
    vi.setSystemTime(1000)
    store.save('a', inParty('A'))
    vi.setSystemTime(2000)
    store.save('b', inParty('B'))

    vi.setSystemTime(3000)
    store.setPlacement('a', 'box')
    expect(store.get('a')).not.toHaveProperty('partySince')
    expect(order(store)).toEqual(['b'])

    vi.setSystemTime(4000)
    store.setPlacement('a', 'party')
    expect(order(store)).toEqual(['b', 'a'])
  })

  it('has no join time for pairs outside the party', () => {
    const store = useEncountersStore()
    store.save('a', { ...inParty('A'), placement: 'box' })
    store.save('b', { ...inParty('B'), status: 'fainted' })

    expect(store.get('a')).not.toHaveProperty('partySince')
    expect(store.get('b')).not.toHaveProperty('partySince')
  })

  it('puts older party entries without a join time last', () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        old: inParty('Old'),
        new: { ...inParty('New'), partySince: 5000 },
      }),
    )
    expect(order(useEncountersStore())).toEqual(['new', 'old'])
  })
})

describe('dupe-type clause', () => {
  const mon = (species: string, speciesId: number, primaryType?: string) => ({
    species,
    speciesId,
    ...(primaryType ? { primaryType } : {}),
  })
  const pairOf = (
    a: ReturnType<typeof mon> | null,
    b: ReturnType<typeof mon> | null,
    extra: Partial<Encounter> = {},
  ): Encounter => ({ status: 'caught', placement: 'party', players: [a, b], ...extra })

  const basculin = mon('basculin', 550, 'water')
  const patrat = mon('patrat', 504, 'normal')
  const lillipup = mon('lillipup', 506, 'normal')
  const purrloin = mon('purrloin', 509, 'dark')
  const mrMime = mon('mr-mime', 122, 'psychic')

  it('only blocks the party when it is full', () => {
    const store = useEncountersStore()
    expect(store.partyBlockReason('new')).toBeNull()

    const types = ['fire', 'grass', 'bug', 'rock', 'ice', 'ghost']
    types.forEach((t, i) => store.save(`p${i}`, pairOf(mon('x', i + 1, t), null)))
    expect(store.partyBlockReason('new')).toBe('Party is full (6/6)')
    // A pair already in the full party doesn't count against itself.
    expect(store.partyBlockReason('p0')).toBeNull()
  })

  it('allows a clashing pair into the party and flags the clash', () => {
    const store = useEncountersStore()
    store.save('fishy', pairOf(basculin, mrMime, { nickname: 'Fishy' }))
    store.save('boxed', pairOf(patrat, mon('frillish', 592, 'water'), { placement: 'box' }))

    expect(store.partyBlockReason('boxed')).toBeNull()
    expect(store.setPlacement('boxed', 'party')).toBe(true)
    expect(placementOf(store.get('boxed'))).toBe('party')
    expect([...store.partyTypeDuplicates.keys()]).toEqual(['water'])
  })

  it('allows a pair whose two Pokémon share a primary type', () => {
    const store = useEncountersStore()
    store.save('twins', pairOf(patrat, lillipup))

    expect(placementOf(store.get('twins'))).toBe('party')
    expect(store.partyTypeDuplicates.get('normal')).toEqual([
      { slug: 'twins', player: 0 },
      { slug: 'twins', player: 1 },
    ])
  })

  it('finds primary types duplicated across the current party', () => {
    const store = useEncountersStore()
    store.save('a', pairOf(basculin, patrat))
    store.save('b', pairOf(purrloin, mon('frillish', 592, 'water')))
    store.save('c', pairOf(mrMime, lillipup, { placement: 'box' }))

    expect([...store.partyTypeDuplicates.keys()]).toEqual(['water'])
    expect(store.partyTypeDuplicates.get('water')).toEqual([
      { slug: 'a', player: 0 },
      { slug: 'b', player: 1 },
    ])
  })

  it('back-fills missing primary types', async () => {
    vi.mocked(getPokemonTypes).mockImplementation((id) =>
      Promise.resolve(id === 504 ? [{ name: 'normal', id: 1 }] : [{ name: 'dark', id: 17 }]),
    )
    const store = useEncountersStore()
    store.save('a', pairOf(mon('patrat', 504), mon('purrloin', 509)))

    await store.fillMissingTypes()

    expect(store.get('a')?.players.map((p) => p?.primaryType)).toEqual(['normal', 'dark'])
  })
})
