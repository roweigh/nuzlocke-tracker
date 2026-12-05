import { beforeEach, describe, expect, it } from 'vitest'
import { nextTick } from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import {
  LEGACY_STORAGE_KEY,
  PARTY_LIMIT,
  placementOf,
  STORAGE_KEY,
  useEncountersStore,
  type Encounter,
} from '../encounters'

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

    expect(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}')).toEqual({
      'unova-route-19': pair,
    })
  })

  it('loads saved encounters', () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ 'unova-route-19': pair }))
    expect(useEncountersStore().get('unova-route-19')).toEqual(pair)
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
})
