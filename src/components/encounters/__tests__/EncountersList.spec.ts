import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia, type Pinia } from 'pinia'
import { nextTick } from 'vue'
import EncountersList from '../EncountersList.vue'
import { B2W2_LEVEL_CAPS } from '@/data/progression/b2w2LevelCaps'
import { useAttemptsStore } from '@/stores/attempts'
import { useProgressStore } from '@/stores/progress'

vi.mock('@/api/pokeapi', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/api/pokeapi')>()
  return {
    ...actual,
    getPokemonTypes: vi.fn<typeof actual.getPokemonTypes>().mockResolvedValue([]),
  }
})

const locations = [...new Set(B2W2_LEVEL_CAPS.map((c) => c.after))].map((name, i) => ({
  name,
  url: `https://pokeapi.co/api/v2/location/${i + 1}/`,
}))

let pinia: Pinia
let wrapper: VueWrapper
/** The trainers scrolled to, in order. */
let scrolledTo: (string | undefined)[]

beforeEach(() => {
  localStorage.clear()
  pinia = createPinia()
  setActivePinia(pinia)
  scrolledTo = []
  vi.spyOn(Element.prototype, 'scrollIntoView').mockImplementation(function (this: Element) {
    scrolledTo.push((this as HTMLElement).dataset.cap)
  })
})

afterEach(() => {
  wrapper.unmount()
  vi.restoreAllMocks()
})

const mountList = () => {
  wrapper = mount(EncountersList, { props: { locations }, global: { plugins: [pinia] } })
}

describe('EncountersList: scrolling to the upcoming trainer', () => {
  it('centres them when the page loads, but not when one is beaten', async () => {
    useProgressStore().toggle('cheren')
    mountList()
    expect(scrolledTo).toEqual(['roxie'])
    expect(Element.prototype.scrollIntoView).toHaveBeenCalledWith({ block: 'center' })

    useProgressStore().toggle('roxie')
    await nextTick()
    expect(scrolledTo).toEqual(['roxie'])
  })

  it('stays put when switching to another run', async () => {
    useProgressStore().toggle('cheren')
    mountList()
    useAttemptsStore().add()
    await nextTick()
    useAttemptsStore().select('run-1')
    await nextTick()
    expect(scrolledTo).toEqual(['roxie'])
  })

  it('stays put when every trainer is beaten', () => {
    B2W2_LEVEL_CAPS.forEach((c) => useProgressStore().toggle(c.id))
    mountList()
    expect(scrolledTo).toEqual([])
  })
})
