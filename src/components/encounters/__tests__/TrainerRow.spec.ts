import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia, type Pinia } from 'pinia'
import TrainerRow from '../TrainerRow.vue'
import { getPokemonTypes } from '@/api/pokeapi'
import { B2W2_LEVEL_CAPS } from '@/data/progression/b2w2LevelCaps'
import { useProgressStore } from '@/stores/progress'
import { useSettingsStore } from '@/stores/settings'

vi.mock('@/api/pokeapi', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/api/pokeapi')>()
  return { ...actual, getPokemonTypes: vi.fn<typeof actual.getPokemonTypes>() }
})

let pinia: Pinia

beforeEach(() => {
  localStorage.clear()
  pinia = createPinia()
  setActivePinia(pinia)
  vi.mocked(getPokemonTypes).mockResolvedValue([{ name: 'normal', id: 1 }])
})

const byId = (id: string) => B2W2_LEVEL_CAPS.find((c) => c.id === id)!
const mountRow = (id = 'cheren') =>
  mount(TrainerRow, { props: { cap: byId(id) }, global: { plugins: [pinia] } })
const dexIds = (w: ReturnType<typeof mountRow>) =>
  w.findAll('.team .team-mon img').map((i) => Number(i.attributes('src')!.match(/(\d+)\.png$/)![1]))

describe('TrainerRow', () => {
  it('shows [trainer] [name + type / place] … [team] [Lvl Cap N]', async () => {
    const wrapper = mountRow()
    await flushPromises()

    expect(wrapper.get('.trainer img').attributes('src')).toBe(
      'https://play.pokemonshowdown.com/sprites/trainers/cheren-gen5bw2.png',
    )
    expect(wrapper.get('.info .name').text()).toBe('Cheren')
    expect(wrapper.get('.info .specialty .type').text()).toBe('Normal')
    expect(wrapper.get('.info .place').text()).toBe('Aspertia City Gym')
    expect(wrapper.get('.cap-label').text()).toBe('Lvl Cap')
    expect(wrapper.get('.cap-level').text()).toBe('13')

    // Order of the cells.
    expect([...wrapper.element.children].map((el) => el.className.split(' ')[0])).toEqual([
      'trainer',
      'info',
      'spacer',
      'team',
      'cap',
    ])
  })

  it('lists the team weakest first (ace last), without visible levels', async () => {
    const wrapper = mountRow()
    await flushPromises()

    expect(dexIds(wrapper)).toEqual([504, 506]) // Patrat 11, Lillipup 13
    expect(wrapper.find('.team .level').exists()).toBe(false)
    // Level and types (from PokéAPI) are in the tooltip.
    expect(wrapper.findAll('.team-mon').map((m) => m.attributes('title'))).toEqual([
      'Patrat · Lv 11 · Normal',
      'Lillipup · Lv 13 · Normal',
    ])

    // Ties keep battle order: Iris's Lv 57s as listed, then her Haxorus (59) last.
    expect(dexIds(mountRow('iris'))).toEqual([635, 621, 306, 567, 131, 612])
  })

  it('toggles beaten on click and with the keyboard', async () => {
    const wrapper = mountRow()
    const progress = useProgressStore()
    expect(wrapper.attributes('role')).toBe('button')
    expect(wrapper.attributes('aria-pressed')).toBe('false')
    expect(wrapper.find('.beaten-overlay').exists()).toBe(false)

    await wrapper.trigger('click')
    expect(progress.isBeaten('cheren')).toBe(true)
    expect(wrapper.attributes('aria-pressed')).toBe('true')
    expect(wrapper.classes()).toContain('beaten')
    expect(wrapper.find('.trainer .beaten-overlay').exists()).toBe(true)

    await wrapper.trigger('click')
    expect(progress.isBeaten('cheren')).toBe(false)

    await wrapper.trigger('keydown', { key: 'Enter' })
    expect(progress.isBeaten('cheren')).toBe(true)
    await wrapper.trigger('keydown', { key: ' ' })
    expect(progress.isBeaten('cheren')).toBe(false)
  })

  it('highlights only the next cap', async () => {
    const first = mountRow('cheren')
    const second = mountRow('roxie')
    expect(first.classes()).toContain('next')
    expect(second.classes()).not.toContain('next')

    useProgressStore().toggle('cheren')
    await first.vm.$nextTick()
    expect(first.classes()).not.toContain('next')
    expect(second.classes()).toContain('next')
  })

  it('hides the team in a randomized run, keeping the level cap', () => {
    useSettingsStore().randomized = true
    const wrapper = mountRow()

    expect(wrapper.find('.team').exists()).toBe(false)
    expect(wrapper.find('.specialty').exists()).toBe(false) // the type doesn't hold either
    expect(wrapper.get('.cap-level').text()).toBe('13')
    expect(wrapper.get('.info .name').text()).toBe('Cheren')
  })

  it("shows the boss's type specialty in a normal run", () => {
    expect(mountRow().find('.specialty').exists()).toBe(true)
  })

  it('hides the trainer sprite if it fails to load', async () => {
    const wrapper = mountRow()
    await wrapper.get('.trainer img').trigger('error')
    expect(wrapper.find('.trainer img').exists()).toBe(false)
  })

  it('leaves types out of the tooltips if PokéAPI fails', async () => {
    vi.mocked(getPokemonTypes).mockRejectedValue(new Error('offline'))
    const wrapper = mountRow()
    await flushPromises()

    expect(wrapper.findAll('.team-mon').map((m) => m.attributes('title'))).toEqual([
      'Patrat · Lv 11',
      'Lillipup · Lv 13',
    ])
  })
})
