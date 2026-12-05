import { describe, expect, it } from 'vitest'
import { B2W2_LEVEL_CAPS } from '../b2w2LevelCaps'
import { B2W2_PROGRESSION } from '../b2w2'

describe('B2W2_LEVEL_CAPS', () => {
  it('has 8 gyms, the Elite Four and the Champion, with unique ids', () => {
    expect(B2W2_LEVEL_CAPS.map((c) => c.label)).toEqual([
      ...Array.from({ length: 8 }, (_, i) => `Gym ${i + 1}`),
      'Elite Four',
      'Elite Four',
      'Elite Four',
      'Elite Four',
      'Champion',
    ])
    expect(new Set(B2W2_LEVEL_CAPS.map((c) => c.id)).size).toBe(B2W2_LEVEL_CAPS.length)
  })

  it('places every milestone after a story location, in story order', () => {
    const positions = B2W2_LEVEL_CAPS.map((c) => B2W2_PROGRESSION.story.indexOf(c.after))
    expect(positions.every((p) => p >= 0)).toBe(true)
    expect([...positions].sort((a, b) => a - b)).toEqual(positions)
  })

  it('never lowers the cap', () => {
    const levels = B2W2_LEVEL_CAPS.map((c) => c.level)
    expect([...levels].sort((a, b) => a - b)).toEqual(levels)
    expect(levels[0]).toBe(13)
    expect(levels.slice(-1)[0]).toBe(59)
  })

  it('derives each cap from the team, which is all Gen V Pokémon', () => {
    expect(B2W2_LEVEL_CAPS.map((c) => c.team.length)).toEqual([
      2, 2, 3, 3, 3, 3, 3, 3, 4, 4, 4, 4, 6,
    ])
    for (const c of B2W2_LEVEL_CAPS) {
      expect(c.level).toBe(Math.max(...c.team.map((m) => m.level)))
      for (const m of c.team) {
        expect(m.speciesId).toBeGreaterThan(0)
        expect(m.speciesId).toBeLessThanOrEqual(649)
        expect(m.level).toBeGreaterThanOrEqual(1)
        expect(m.level).toBeLessThanOrEqual(100)
      }
    }
  })

  it('names where each boss is fought and their trainer sprite', () => {
    for (const c of B2W2_LEVEL_CAPS) expect(c.trainerSprite).toMatch(/^[a-z0-9-]+$/)
    const gyms = B2W2_LEVEL_CAPS.filter((c) => c.label.startsWith('Gym'))
    const league = B2W2_LEVEL_CAPS.filter((c) => !c.label.startsWith('Gym'))
    for (const c of gyms) expect(c.place).toMatch(/City Gym$/)
    for (const c of league) expect(c.place).toMatch(/^Pokémon League/)
  })
})
