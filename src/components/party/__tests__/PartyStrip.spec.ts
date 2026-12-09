import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia, type Pinia } from 'pinia'
import CurrentParty from '../CurrentParty.vue'
import BoxPickerDialog from '../BoxPickerDialog.vue'
import TeamSuggestDialog from '@/components/config/dialog/TeamSuggestDialog.vue'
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
  mount(CurrentParty, { props: { player }, global: { plugins: [pinia] } })

describe('CurrentParty', () => {
  it('shows the player name (small, no count) and six slots', () => {
    const wrapper = mountStrip(0)

    expect(wrapper.get('.strip-name').text()).toBe('Roy')
    // No trainer backdrop.
    expect(wrapper.find('.backdrop').exists()).toBe(false)
    expect(wrapper.find('aside img').exists()).toBe(false)
    // No header or party count on the strip any more.
    expect(wrapper.find('.strip-header').exists()).toBe(false)
    expect(wrapper.find('.count').exists()).toBe(false)
    expect(wrapper.findAll('li')).toHaveLength(6)
    expect(wrapper.findAll('.slot.empty')).toHaveLength(6)
    // Empty slots show a Poké Ball placeholder.
    expect(wrapper.findAll('.slot.empty svg')).toHaveLength(6)
  })

  it('opens suggested teams from the button at the end of the name row', async () => {
    const wrapper = mountStrip(1)
    const head = wrapper.get('.strip-head')
    expect(head.get('.strip-name').text()).toBe('Sam')
    expect(head.element.lastElementChild!.classList.contains('suggest-team')).toBe(true)
    expect(wrapper.findComponent(TeamSuggestDialog).exists()).toBe(false)

    await head.get('button.suggest-team').trigger('click')
    expect(wrapper.findComponent(TeamSuggestDialog).exists()).toBe(true)
    wrapper.unmount()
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
    expect(leftSlots[0]!.attributes('title')).toBe('Twin (Patrat)')
    // Slot 2: no nickname, species shown as the name.
    expect(leftSlots[1]!.get('.name').text()).toBe('Mr Mime')
    expect(leftSlots[1]!.attributes('title')).toBe('Mr Mime')
    expect(left.findAll('.slot.empty')).toHaveLength(4)
    expect(left.findAll('.slot.empty svg')).toHaveLength(4)
    expect(leftSlots[0]!.find('svg').exists()).toBe(false)

    // Same pairs, same slots, other player's side.
    const rightSlots = right.findAll('li')
    expect(rightSlots[0]!.get('.name').text()).toBe('Twin')
    expect(rightSlots[0]!.attributes('title')).toBe('Twin (Purrloin)')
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

      await left.findAll('li')[0]!.get('.clickable').trigger('click')
      expect(store.get('unova-route-19')?.placement).toBe('box')
      // Mr Mime's pair moves up into the first slot on both strips.
      expect(left.findAll('li')[0]!.get('.name').text()).toBe('Mr Mime')
      expect(right.findAll('li')[0]!.get('.name').text()).toBe('Patrat')
      expect(store.partyCount).toBe(1)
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

      await wrapper.get('.slot.empty .clickable').trigger('click')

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
      await dialog.get('form').trigger('submit')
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
      await wrapper.get('.slot.empty .clickable').trigger('click')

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
      await wrapper.get('.slot.empty .clickable').trigger('click')
      const dialog = wrapper.getComponent(BoxPickerDialog)
      await dialog.get('button.pair').trigger('click')
      await dialog.get('button.close').trigger('click')

      expect(wrapper.findComponent(BoxPickerDialog).exists()).toBe(false)
      expect(useEncountersStore().get('unova-route-4')?.placement).toBe('box')
    })

    it('says so when the box is empty, and closes on cancel', async () => {
      const wrapper = mountStrip(0)
      await wrapper.get('.slot.empty .clickable').trigger('click')

      const dialog = wrapper.getComponent(BoxPickerDialog)
      expect(dialog.text()).toContain('No Pokémon in the box.')
      expect(dialog.find('button.confirm').exists()).toBe(false)
      await dialog.get('button.close').trigger('click')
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

      expect(slot(left, 0).find('.dupe-badge').exists()).toBe(true)
      expect(slot(right, 1).find('.dupe-badge').exists()).toBe(true)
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
      expect(slot(left, 0).attributes('title')).toBe('Fishy (Frillish)')
    })

    describe('custom tooltip', () => {
      /** Each row as "Player Name (Species)", built from its parts. */
      const rows = (w: ReturnType<typeof mountStrip>) =>
        w.findAll('.tooltip .tip-list li').map((li) =>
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
        expect(left.find('.tooltip').exists()).toBe(false)

        await badge.trigger('mouseenter')
        const tip = left.get('.tooltip')
        expect(tip.attributes('role')).toBe('tooltip')
        expect(badge.attributes('aria-describedby')).toBe(tip.attributes('id'))
        expect(tip.classes()).toContain('right') // opens towards the page content
        expect(tip.get('.tip-title').text()).toBe('Duplicate type')
        expect(tip.get('.type').text()).toBe('Water')
        // Roy's Fishy isn't listed in its own tooltip.
        expect(rows(left)).toEqual(['Sam Basculin'])

        await badge.trigger('mouseleave')
        expect(left.find('.tooltip').exists()).toBe(false)

        // And Sam's Basculin lists only Roy's Fishy (nickname plus species).
        const other = slot(right, 1).get('.dupe-badge')
        await other.trigger('focus')
        expect(rows(right)).toEqual(['Roy Fishy (Frillish)'])
        expect(right.get('.tooltip').classes()).toContain('left')
        await other.trigger('blur')
        expect(right.find('.tooltip').exists()).toBe(false)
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

    it('only boxes the Pokémon when its sprite is clicked, not the badge or text', async () => {
      typed('a', 1000, ['frillish', 592, 'water'], ['basculin', 550, 'water'])
      const left = mountStrip(0)
      await flushPromises()
      const store = useEncountersStore()

      await slot(left, 0).get('.dupe-badge').trigger('click')
      expect(store.get('a')?.placement).toBe('party')

      await slot(left, 0).get('.info').trigger('click')
      expect(store.get('a')?.placement).toBe('party')

      await slot(left, 0).get('img').trigger('click')
      expect(store.get('a')?.placement).toBe('box')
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
      const list = wrapper.get('.tooltip .tip-list')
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
