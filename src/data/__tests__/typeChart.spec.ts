import { describe, expect, it } from 'vitest'
import { bitCount, defenseMasks, effectiveness, TYPES, typesIn } from '../typeChart'

describe('type chart (Gen V)', () => {
  it('has the 17 Gen V types, no Fairy', () => {
    expect(TYPES).toHaveLength(17)
    expect(TYPES).not.toContain('fairy')
  })

  it('knows single-type matchups', () => {
    expect(effectiveness('water', ['fire'])).toBe(2)
    expect(effectiveness('fire', ['water'])).toBe(0.5)
    expect(effectiveness('ground', ['flying'])).toBe(0)
    expect(effectiveness('normal', ['ghost'])).toBe(0)
    expect(effectiveness('ghost', ['steel'])).toBe(0.5) // Steel still resists Ghost in Gen V
    expect(effectiveness('dark', ['steel'])).toBe(0.5)
  })

  it('stacks dual types', () => {
    expect(effectiveness('ice', ['dragon', 'flying'])).toBe(4)
    expect(effectiveness('fire', ['water', 'ground'])).toBe(0.5)
    expect(effectiveness('grass', ['fire', 'flying'])).toBe(0.25)
    expect(effectiveness('electric', ['water', 'ground'])).toBe(0)
  })

  it('builds resist and weakness masks', () => {
    const water = defenseMasks(['water'])
    expect(typesIn(water.resists).sort()).toEqual(['fire', 'ice', 'steel', 'water'])
    expect(typesIn(water.weak).sort()).toEqual(['electric', 'grass'])
    expect(bitCount(defenseMasks(['steel']).resists)).toBe(12) // 11 resists + Poison immunity
    expect(defenseMasks([])).toEqual({ resists: 0, weak: 0 })
  })
})
