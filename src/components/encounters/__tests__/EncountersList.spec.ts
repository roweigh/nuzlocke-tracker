import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia, type Pinia } from 'pinia'
import { nextTick } from 'vue'
import EncountersList from '../EncountersList.vue'
import { B2W2_LEVEL_CAPS } from '@/data/progression/b2w2LevelCaps'
import { useNextCapScroll } from '@/composables/useNextCapScroll'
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
let wrapper: VueWrapper<InstanceType<typeof EncountersList>>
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

/** Clicking the next-cap button (in the run header). */
const askToScroll = () => {
  useNextCapScroll().request()
  return nextTick()
}

describe('EncountersList: scrolling to the upcoming trainer', () => {
  it('stays put on loading, beating a trainer, and switching runs', async () => {
    useProgressStore().toggle('cheren')
    mountList()
    useProgressStore().toggle('roxie')
    await nextTick()
    useAttemptsStore().add()
    await nextTick()
    useAttemptsStore().select('run-1')
    await nextTick()
    expect(scrolledTo).toEqual([])
  })

  it('centres them when asked, following progress and the selected run', async () => {
    useProgressStore().toggle('cheren')
    mountList()
    await askToScroll()
    expect(scrolledTo).toEqual(['roxie'])
    expect(Element.prototype.scrollIntoView).toHaveBeenCalledWith({
      block: 'center',
      behavior: 'smooth',
    })

    useAttemptsStore().add()
    await nextTick()
    await askToScroll()
    expect(scrolledTo).toEqual(['roxie', 'cheren'])
  })

  it('jumps instead of animating when reduced motion is preferred', async () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }))
    mountList()
    await askToScroll()
    expect(Element.prototype.scrollIntoView).toHaveBeenCalledWith({
      block: 'center',
      behavior: 'auto',
    })
    vi.unstubAllGlobals()
  })

  it('stays put when every trainer is beaten', async () => {
    B2W2_LEVEL_CAPS.forEach((c) => useProgressStore().toggle(c.id))
    mountList()
    await askToScroll()
    expect(scrolledTo).toEqual([])
  })
})
