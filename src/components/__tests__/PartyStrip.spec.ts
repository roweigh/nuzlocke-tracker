import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia, type Pinia } from 'pinia'
import PartyStrip from '../PartyStrip.vue'
import BoxPickerDialog from '../BoxPickerDialog.vue'
import { getPokemonTypes } from '@/api/pokeapi'
import { useEncountersStore, type Encounter } from '@/stores/encounters'
import { useSettingsStore } from '@/stores/settings'

vi.mock('@/api/pokeapi', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/api/pokeapi')>()
  return { ...actual, getPokemonTypes: vi.fn<typeof actual.getPokemonTypes>() }
})

const TYPES: Record<number, { name: string; id: number }[]> = {
  504: [{ name: 'normal', id: 1 }],
  509: [{ name: 'dark', id: 17 }],
  122: [{ name: 'psychic', id: 14 }],
  550: [{ name: 'water', id: 11 }],
  592: [
    { name: 'water', id: 11 },
    { name: 'ghost', id: 8 },
  ],
}

let pinia: Pinia

beforeEach(() => {
  localStorage.clear()
  pinia = createPinia()
  setActivePinia(pinia)
  useSettingsStore().playerNames = ['Roy', 'Sam']
  vi.mocked(getPokemonTypes).mockImplementation((id) => Promise.resolve(TYPES[id] ?? []))
  vi.useFakeTimers()
})

afterEach(() => {
  vi.useRealTimers()
})

const pair = (
  nickname: string | undefined,
  a: [string, number],
  b: [string, number],
): Encounter => ({
  nickname,
  status: 'caught',
  placement: 'party',
  players: [
    { species: a[0], speciesId: a[1] },
    { species: b[0], speciesId: b[1] },
  ],
})

function seedParty() {
  const store = useEncountersStore()
  vi.setSystemTime(2000)
  store.save('unova-route-20', pair(undefined, ['mr-mime', 122], ['patrat', 504]))
  vi.setSystemTime(1000)
  store.save('unova-route-19', pair('Twin', ['patrat', 504], ['purrloin', 509]))
  // Boxed and fainted pairs never appear in the strip.
  store.save('unova-route-4', {
    ...pair('Boxy', ['patrat', 504], ['patrat', 504]),
    placement: 'box',
  })
}

const mountStrip = (player: 0 | 1) =>
  mount(PartyStrip, { props: { player }, global: { plugins: [pinia] } })

describe('PartyStrip', () => {
  it('shows the player name (small, no count) and six slots', () => {
    const wrapper = mountStrip(0)

    expect(wrapper.get('aside').attributes('aria-label')).toBe("Roy's party")
    expect(wrapper.get('.strip-name').text()).toBe('Roy')
    expect(wrapper.get('.strip-name').attributes('aria-hidden')).toBe('true')
    // No trainer backdrop.
    expect(wrapper.find('.backdrop').exists()).toBe(false)
    expect(wrapper.find('aside img').exists()).toBe(false)
    // No header or party count on the strip any more.
    expect(wrapper.find('.strip-header').exists()).toBe(false)
    expect(wrapper.find('.count').exists()).toBe(false)
    expect(wrapper.findAll('li')).toHaveLength(6)
    expect(wrapper.findAll('.slot.empty')).toHaveLength(6)
    // Empty slots show a Poké Ball placeholder (with 'Empty' for screen readers).
    expect(wrapper.findAll('.slot.empty svg.pokeball')).toHaveLength(6)
    expect(wrapper.get('.slot.empty').text()).toBe('Empty')
  })

  it("fills slots in join order with that player's Pokémon", async () => {
    seedParty()
    const left = mountStrip(0)
    const right = mountStrip(1)
    await flushPromises()

    const leftSlots = left.findAll('li')
    // Slot 1: nickname shown; species only in the tooltip (no species line, to give the sprite room).
    expect(leftSlots[0]!.get('.name').text()).toBe('Twin')
    expect(leftSlots[0]!.find('.species').exists()).toBe(false)
    expect(leftSlots[0]!.get('.slot').attributes('title')).toBe('Twin (Patrat)')
    // Slot 2: no nickname, species shown as the name.
    expect(leftSlots[1]!.get('.name').text()).toBe('Mr Mime')
    expect(leftSlots[1]!.get('.slot').attributes('title')).toBe('Mr Mime')
    expect(left.findAll('.slot.empty')).toHaveLength(4)
    expect(left.findAll('svg.pokeball')).toHaveLength(4)
    expect(leftSlots[0]!.find('svg.pokeball').exists()).toBe(false)

    // Same pairs, same slots, other player's side.
    const rightSlots = right.findAll('li')
    expect(rightSlots[0]!.get('.name').text()).toBe('Twin')
    expect(rightSlots[0]!.get('.slot').attributes('title')).toBe('Twin (Purrloin)')
    expect(rightSlots[1]!.get('.name').text()).toBe('Patrat')
  })

  it('shows Gen V types for each Pokémon', async () => {
    seedParty()
    const wrapper = mountStrip(0)
    await flushPromises()

    const slots = wrapper.findAll('li')
    expect(slots[0]!.findAll('.type').map((t) => t.text())).toEqual(['Normal'])
    expect(slots[1]!.findAll('.type').map((t) => t.text())).toEqual(['Psychic'])
    // Outlined chip coloured by type.
    expect(slots[1]!.get('.type').attributes('style')).toContain('--type: #F95587')
    expect(getPokemonTypes).toHaveBeenCalledWith(122)
  })

  it('leaves types out if they fail to load', async () => {
    vi.mocked(getPokemonTypes).mockRejectedValue(new Error('offline'))
    seedParty()
    const wrapper = mountStrip(0)
    await flushPromises()

    expect(wrapper.find('.type').exists()).toBe(false)
    expect(wrapper.findAll('li')[0]!.get('.name').text()).toBe('Twin')
  })

  describe('clicking slots', () => {
    it('moves a clicked Pokémon (and its soul-link partner) to the box', async () => {
      seedParty()
      const left = mountStrip(0)
      const right = mountStrip(1)
      await flushPromises()
      const store = useEncountersStore()

      const sprite = left.findAll('li')[0]!.get('.sprite.clickable')
      expect(sprite.attributes('role')).toBe('button')
      expect(sprite.attributes('aria-label')).toBe('Move Twin to the box')

      await sprite.trigger('click')
      expect(store.get('unova-route-19')?.placement).toBe('box')
      // Mr Mime's pair moves up into the first slot on both strips.
      expect(left.findAll('li')[0]!.get('.name').text()).toBe('Mr Mime')
      expect(right.findAll('li')[0]!.get('.name').text()).toBe('Patrat')
      expect(store.partyCount).toBe(1)
    })

    it('boxes with the keyboard too', async () => {
      seedParty()
      const wrapper = mountStrip(0)
      await wrapper.findAll('li')[0]!.get('.sprite.clickable').trigger('keydown', { key: 'Enter' })
      expect(useEncountersStore().get('unova-route-19')?.placement).toBe('box')
    })

    const boxPair = (slug: string, nickname: string, id: number) =>
      useEncountersStore().save(slug, {
        nickname,
        status: 'caught',
        placement: 'box',
        players: [
          { species: 'patrat', speciesId: id },
          { species: 'purrloin', speciesId: 509 },
        ],
      })

    it('opens the box from an empty slot, multi-selects, and adds on confirm', async () => {
      seedParty() // 2 in the party, "Boxy" (unova-route-4) in the box
      boxPair('unova-route-5', 'Alpha', 504)
      const wrapper = mountStrip(1)
      await flushPromises()
      const store = useEncountersStore()
      expect(wrapper.findComponent(BoxPickerDialog).exists()).toBe(false)

      const empty = wrapper.get('.slot.empty .sprite.clickable')
      expect(empty.attributes('aria-label')).toBe('Add a Pokémon from the box')
      await empty.trigger('click')

      const dialog = wrapper.getComponent(BoxPickerDialog)
      expect(dialog.get('h3').text()).toBe("Add to Sam's party")
      const pairs = dialog.findAll('button.pair')
      expect(pairs.map((p) => p.attributes('aria-label'))).toEqual([
        'Select Boxy (Patrat / Patrat)',
        'Select Alpha (Patrat / Purrloin)',
      ])
      // Menu icons (PokéAPI Gen VII icons), this player's Pokémon first.
      expect(pairs[1]!.findAll('img').map((i) => i.attributes('src'))).toEqual([
        expect.stringContaining('/versions/generation-vii/icons/509.png'),
        expect.stringContaining('/versions/generation-vii/icons/504.png'),
      ])

      const confirm = dialog.get('button.confirm')
      expect(confirm.attributes('disabled')).toBeDefined()
      expect(dialog.get('.count').text()).toBe('0 selected · 4 free slots')

      // Pick Alpha, then Boxy: selected (round highlight), nothing added yet.
      await pairs[1]!.trigger('click')
      await pairs[0]!.trigger('click')
      expect(pairs.map((p) => p.attributes('aria-pressed'))).toEqual(['true', 'true'])
      expect(pairs.every((p) => p.classes().includes('selected'))).toBe(true)
      expect(store.partyCount).toBe(2)
      expect(confirm.text()).toBe('Add 2 to party')
      expect(dialog.get('.count').text()).toBe('2 selected · 4 free slots')

      // Toggle Boxy off and on again: still in click order (Alpha first).
      await pairs[0]!.trigger('click')
      expect(confirm.text()).toBe('Add to party')
      await pairs[0]!.trigger('click')

      vi.setSystemTime(5000) // later than the seeded party (fake timers)
      await confirm.trigger('click')
      expect(wrapper.findComponent(BoxPickerDialog).exists()).toBe(false)
      expect(store.partyMembers.map((m) => m.slug).slice(-2)).toEqual([
        'unova-route-5',
        'unova-route-4',
      ])
      expect(wrapper.findAll('.slot.filled')).toHaveLength(4)
    })

    it('stops selecting at the free party slots', async () => {
      const store = useEncountersStore()
      for (let i = 0; i < 5; i++) {
        store.save(`slot-${i}`, pair(undefined, ['patrat', 504], ['purrloin', 509]))
      }
      boxPair('unova-route-4', 'One', 504)
      boxPair('unova-route-5', 'Two', 504)
      const wrapper = mountStrip(0)
      await wrapper.get('.slot.empty .sprite.clickable').trigger('click')

      const pairs = wrapper.getComponent(BoxPickerDialog).findAll('button.pair')
      await pairs[0]!.trigger('click')
      expect(pairs[1]!.attributes('disabled')).toBeDefined()
      expect(pairs[1]!.attributes('title')).toBe('Party is full')
      // The selected one can still be deselected.
      expect(pairs[0]!.attributes('disabled')).toBeUndefined()
    })

    it('adds nothing on cancel', async () => {
      seedParty()
      const wrapper = mountStrip(0)
      await wrapper.get('.slot.empty .sprite.clickable').trigger('click')
      const dialog = wrapper.getComponent(BoxPickerDialog)
      await dialog.get('button.pair').trigger('click')
      await dialog.get('button.cancel').trigger('click')

      expect(wrapper.findComponent(BoxPickerDialog).exists()).toBe(false)
      expect(useEncountersStore().get('unova-route-4')?.placement).toBe('box')
    })

    it('says so when the box is empty, and closes on cancel', async () => {
      const wrapper = mountStrip(0)
      await wrapper.get('.slot.empty .sprite.clickable').trigger('click')

      const dialog = wrapper.getComponent(BoxPickerDialog)
      expect(dialog.text()).toContain('No Pokémon in the box.')
      expect(dialog.find('button.confirm').exists()).toBe(false)
      await dialog.get('button.cancel').trigger('click')
      expect(wrapper.findComponent(BoxPickerDialog).exists()).toBe(false)
    })
  })

  describe('dupe-type warning', () => {
    const typed = (
      slug: string,
      since: number,
      a: [string, number, string],
      b: [string, number, string],
      nickname?: string,
    ) => {
      vi.setSystemTime(since)
      useEncountersStore().save(slug, {
        nickname,
        status: 'caught',
        placement: 'party',
        players: [
          { species: a[0], speciesId: a[1], primaryType: a[2] },
          { species: b[0], speciesId: b[1], primaryType: b[2] },
        ],
      })
    }
    const slot = (w: ReturnType<typeof mountStrip>, i: number) => w.findAll('li')[i]!

    it('badges each offending Pokémon and outlines the clashing type', async () => {
      // Saved directly to the store (as old data would be): Water on Roy's side of "Fishy"
      // (Frillish, Water/Ghost) and on Sam's side of an un-nicknamed pair (Basculin).
      typed('a', 1000, ['frillish', 592, 'water'], ['patrat', 504, 'normal'], 'Fishy')
      typed('b', 2000, ['purrloin', 509, 'dark'], ['basculin', 550, 'water'])
      const left = mountStrip(0)
      const right = mountStrip(1)
      await flushPromises()

      for (const badge of [slot(left, 0).get('.dupe-badge'), slot(right, 1).get('.dupe-badge')]) {
        expect(badge.element.tagName).toBe('BUTTON')
        expect(badge.attributes('aria-label')).toBe('Duplicate type: Water')
        // No native tooltip (an empty title also hides the slot's own title here).
        expect(badge.attributes('title')).toBe('')
      }
      // Non-clashing Pokémon have no badge.
      expect(slot(left, 1).find('.dupe-badge').exists()).toBe(false)
      expect(slot(right, 0).find('.dupe-badge').exists()).toBe(false)

      // Only the clashing (primary) type chip is outlined in amber.
      const fishyTypes = slot(left, 0).findAll('.type')
      expect(fishyTypes.map((t) => [t.text(), t.classes('clash')])).toEqual([
        ['Water', true],
        ['Ghost', false],
      ])
      // Both chips keep their normal type colour; the clash only thickens the border.
      expect(fishyTypes[0]!.attributes('style')).toContain('--type: #6390F0')
      expect(fishyTypes[1]!.attributes('style')).toContain('--type: #735797')

      // No banner, no red slot border, and the slot's own tooltip is unchanged.
      expect(left.find('.dupe-warning').exists()).toBe(false)
      expect(left.find('.slot.duplicate').exists()).toBe(false)
      expect(slot(left, 0).get('.slot').attributes('title')).toBe('Fishy (Frillish)')
    })

    describe('custom tooltip', () => {
      /** Each row as "Player Name (Species)", built from its parts. */
      const rows = (w: ReturnType<typeof mountStrip>) =>
        w.findAll('.clash-tip .tip-list li').map((li) =>
          ['.tip-player', 'strong', '.tip-species']
            .map((sel) => li.find(sel))
            .filter((el) => el.exists())
            .map((el) => el.text())
            .join(' '),
        )

      it('lists only the other clashing Pokémon, on hover', async () => {
        typed('a', 1000, ['frillish', 592, 'water'], ['patrat', 504, 'normal'], 'Fishy')
        typed('b', 2000, ['purrloin', 509, 'dark'], ['basculin', 550, 'water'])
        const left = mountStrip(0)
        const right = mountStrip(1)
        await flushPromises()

        const badge = slot(left, 0).get('.dupe-badge')
        expect(left.find('.clash-tip').exists()).toBe(false)

        await badge.trigger('mouseenter')
        const tip = left.get('.clash-tip')
        expect(tip.attributes('role')).toBe('tooltip')
        expect(badge.attributes('aria-describedby')).toBe(tip.attributes('id'))
        expect(tip.attributes('style')).toContain('position: fixed')
        expect(tip.get('.tip-title').text()).toBe('Duplicate type')
        expect(tip.get('.type').text()).toBe('Water')
        // Roy's Fishy isn't listed in its own tooltip.
        expect(rows(left)).toEqual(['Sam Basculin'])

        await badge.trigger('mouseleave')
        expect(left.find('.clash-tip').exists()).toBe(false)

        // And Sam's Basculin lists only Roy's Fishy (nickname plus species).
        const other = slot(right, 1).get('.dupe-badge')
        await other.trigger('focus')
        expect(rows(right)).toEqual(['Roy Fishy (Frillish)'])
        await other.trigger('blur')
        expect(right.find('.clash-tip').exists()).toBe(false)
      })

      it('lists every other Pokémon when three share a type', async () => {
        typed('a', 1000, ['frillish', 592, 'water'], ['basculin', 550, 'water'], 'Fishy')
        typed('b', 2000, ['purrloin', 509, 'dark'], ['basculin', 550, 'water'])
        const left = mountStrip(0)
        await flushPromises()

        await slot(left, 0).get('.dupe-badge').trigger('mouseenter')
        expect(rows(left)).toEqual(['Sam Fishy (Basculin)', 'Sam Basculin'])
      })
    })

    it('leaves out the player column when not a soul link', async () => {
      useSettingsStore().soulLink = false
      const store = useEncountersStore()
      vi.setSystemTime(1000)
      store.save('a', {
        nickname: 'Fishy',
        status: 'caught',
        placement: 'party',
        players: [{ species: 'frillish', speciesId: 592, primaryType: 'water' }, null],
      })
      vi.setSystemTime(2000)
      store.save('b', {
        status: 'caught',
        placement: 'party',
        players: [{ species: 'basculin', speciesId: 550, primaryType: 'water' }, null],
      })
      const wrapper = mountStrip(0)
      await flushPromises()

      await slot(wrapper, 0).get('.dupe-badge').trigger('mouseenter')
      const list = wrapper.get('.clash-tip .tip-list')
      expect(list.classes()).toContain('no-player')
      expect(list.find('.tip-player').exists()).toBe(false)
      expect(list.text()).toBe('Basculin')
    })

    it('shows no warning when all primary types differ', async () => {
      typed('a', 1000, ['basculin', 550, 'water'], ['patrat', 504, 'normal'])
      const wrapper = mountStrip(0)
      await flushPromises()

      expect(wrapper.find('.dupe-badge').exists()).toBe(false)
      expect(wrapper.find('.type.clash').exists()).toBe(false)
    })
  })
})
