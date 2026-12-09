import { describe, expect, it } from 'vitest'
import {
  defensiveCoverage,
  stackedWeaknesses,
  suggestTypes,
  type CoverageCell,
} from '../defensiveCoverage'
import { TYPES } from '../typeChart'

describe('defensiveCoverage', () => {
  it('sorts each Pokémon into weak, resisting or immune, per attacking type', () => {
    const c = defensiveCoverage([
      { name: 'Gyarados', types: ['water', 'flying'] },
      { name: 'Excadrill', types: ['ground', 'steel'] },
    ])
    expect(Object.keys(c)).toEqual([...TYPES])

    // 4× and 2× both count as weak.
    expect(c.electric).toEqual({
      weak: ['Gyarados'],
      quad: ['Gyarados'],
      resist: [],
      immune: ['Excadrill'],
    })
    expect(c.ground).toEqual({ weak: ['Excadrill'], quad: [], resist: [], immune: ['Gyarados'] })
    expect(c.fire).toEqual({ weak: ['Excadrill'], quad: [], resist: ['Gyarados'], immune: [] })
    // ¼× is a resist; neutral is nowhere.
    expect(c.bug).toEqual({ weak: [], quad: [], resist: ['Gyarados', 'Excadrill'], immune: [] })
    expect(c.normal).toEqual({ weak: [], quad: [], resist: ['Excadrill'], immune: [] })
    expect(c.dragon).toEqual({ weak: [], quad: [], resist: ['Excadrill'], immune: [] })
    expect(c.psychic).toEqual({ weak: [], quad: [], resist: ['Excadrill'], immune: [] })
    expect(c.dark).toEqual({ weak: [], quad: [], resist: ['Excadrill'], immune: [] })
    expect(c.poison).toEqual({ weak: [], quad: [], resist: [], immune: ['Excadrill'] })
  })

  it('suggests types that fill more holes than they open, best first', () => {
    // Ground blocks Electric but is weak to Grass: no better off, so not suggested.
    expect(suggestTypes(['grass', 'electric', 'fighting'])).toEqual(['grass', 'poison', 'bug'])
    expect(suggestTypes(['grass', 'electric', 'fighting'])).not.toContain('ground')
    expect(suggestTypes([])).toEqual([])
  })

  it('warns of types hitting 2+ with pressure (4× counting double) beating cover by 2+', () => {
    const fire = { name: 'Charmander', types: ['fire'] }
    const geodude = { name: 'Geodude', types: ['rock', 'ground'] }

    // Geodude takes 4× from Water and 2× from Ground: worst first. Rock hits both Charmander but
    // Geodude resists it (2 − 1): not enough.
    const three = defensiveCoverage([fire, fire, geodude])
    expect(stackedWeaknesses(three)).toEqual(['water', 'ground'])

    // The thresholds, with Fire attacks only.
    const names = (n: number, prefix = 'mon') =>
      Array.from({ length: n }, (_, i) => `${prefix}${i}`)
    const cell = (weak: number, quad: number, cover: number): CoverageCell => ({
      weak: names(weak),
      quad: names(quad),
      resist: names(cover, 'r'),
      immune: [],
    })
    const warns = (weak: number, quad: number, cover: number) =>
      stackedWeaknesses({ ...defensiveCoverage([]), fire: cell(weak, quad, cover) }).length > 0
    expect(warns(2, 0, 0)).toBe(true) // 2 − 0
    expect(warns(3, 0, 1)).toBe(true) // 3 − 1
    expect(warns(2, 0, 1)).toBe(false) // 2 − 1
    expect(warns(1, 1, 0)).toBe(false) // a single Pokémon, even at 4×
    expect(warns(2, 1, 1)).toBe(true) // 4× + 2× − 1 = 2
    expect(warns(4, 0, 3)).toBe(false) // well covered

    // The worst three at most, by margin then pressure.
    const many = {
      ...defensiveCoverage([]),
      fire: cell(2, 0, 0), // 2
      water: cell(3, 0, 0), // 3
      grass: cell(3, 0, 1), // 2, pressure 3
      ice: cell(2, 2, 0), // 4
    }
    expect(stackedWeaknesses(many)).toEqual(['ice', 'water', 'grass'])
  })

  it('leaves out Pokémon whose types are unknown', () => {
    const c = defensiveCoverage([{ name: 'Missingno', types: [] }])
    expect(Object.values(c).every((cell) => !cell.weak.length && !cell.resist.length)).toBe(true)
  })
})
