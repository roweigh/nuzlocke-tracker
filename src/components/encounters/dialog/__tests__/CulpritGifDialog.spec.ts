import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia, type Pinia } from 'pinia'
import CulpritGifDialog from '../CulpritGifDialog.vue'
import { getSpeciesFlags } from '@/api/pokeapi'
import { culpritGif } from '@/data/jokes'
import type { Encounter } from '@/stores/encounters'
import { useSettingsStore } from '@/stores/settings'

vi.mock('@/api/pokeapi', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/api/pokeapi')>()
  return { ...actual, getSpeciesFlags: vi.fn<typeof actual.getSpeciesFlags>() }
})

/** Raikou (243) is legendary, Victini (494) mythical, the rest regular. */
const FLAGS: Record<number, { legendary: boolean; mythical: boolean }> = {
  243: { legendary: true, mythical: false },
  494: { legendary: false, mythical: true },
}

let pinia: Pinia

beforeEach(() => {
  localStorage.clear()
  pinia = createPinia()
  setActivePinia(pinia)
  useSettingsStore().playerNames = ['Roweigh', 'Sam']
  vi.mocked(getSpeciesFlags).mockReset()
  vi.mocked(getSpeciesFlags).mockImplementation((id) =>
    Promise.resolve(FLAGS[id] ?? { legendary: false, mythical: false }),
  )
})

const pair = (a: [string, number], b: [string, number], nickname?: string): Encounter => ({
  nickname,
  status: 'fainted',
  players: [
    { species: a[0], speciesId: a[1] },
    { species: b[0], speciesId: b[1] },
  ],
})

const mountDialog = async (faintedBy: 0 | 1, e: Encounter) => {
  const wrapper = mount(CulpritGifDialog, {
    props: { encounter: e, faintedBy },
    global: { plugins: [pinia] },
  })
  await flushPromises()
  return wrapper
}

const src = (w: Awaited<ReturnType<typeof mountDialog>>) => w.get('img.gif').attributes('src')

describe('culpritGif', () => {
  it('picks unlucky for Roweigh, then donkey for legendaries, then sandwich', () => {
    expect(culpritGif('Roweigh').src).toMatch(/\/gifs\/unlucky\.gif$/)
    expect(culpritGif('  roWEIGH ', true).src).toMatch(/\/gifs\/unlucky\.gif$/)
    expect(culpritGif('Sam', true).src).toMatch(/\/gifs\/donkey\.gif$/)
    expect(culpritGif('Sam').src).toMatch(/\/gifs\/sandwich\.gif$/)
  })
})

describe('CulpritGifDialog', () => {
  it("shows unlucky for Roweigh's Pokémon, even a legendary, without checking", async () => {
    const wrapper = await mountDialog(0, pair(['raikou', 243], ['patrat', 504], 'Sparky'))

    expect(wrapper.get('dialog').element.open).toBe(true)
    expect(wrapper.get('h3').text()).toBe("Roweigh's Sparky fainted.")
    expect(src(wrapper)).toMatch(/\/gifs\/unlucky\.gif$/)
    expect(getSpeciesFlags).not.toHaveBeenCalled()
  })

  it("shows the donkey for someone else's legendary", async () => {
    const wrapper = await mountDialog(1, pair(['patrat', 504], ['raikou', 243]))

    expect(wrapper.get('h3').text()).toBe("Sam's Raikou fainted.")
    expect(src(wrapper)).toMatch(/\/gifs\/donkey\.gif$/)
    expect(getSpeciesFlags).toHaveBeenCalledWith(243)
  })

  it('counts mythicals as legendary', async () => {
    const wrapper = await mountDialog(1, pair(['patrat', 504], ['victini', 494]))
    expect(src(wrapper)).toMatch(/\/gifs\/donkey\.gif$/)
  })

  it("shows the sandwich for someone else's regular Pokémon", async () => {
    const wrapper = await mountDialog(1, pair(['patrat', 504], ['purrloin', 509]))
    expect(src(wrapper)).toMatch(/\/gifs\/sandwich\.gif$/)
  })

  it("shows the donkey when someone else's regular Pokémon takes Roweigh's legendary down", async () => {
    const wrapper = await mountDialog(1, pair(['raikou', 243], ['patrat', 504]))
    expect(wrapper.get('h3').text()).toBe("Sam's Patrat fainted.")
    expect(src(wrapper)).toMatch(/\/gifs\/donkey\.gif$/)
  })

  it("still shows the donkey if only the culprit's own check fails", async () => {
    vi.mocked(getSpeciesFlags).mockImplementation((id) =>
      id === 243 ? Promise.resolve(FLAGS[243]!) : Promise.reject(new Error('offline')),
    )
    const wrapper = await mountDialog(1, pair(['raikou', 243], ['patrat', 504]))
    expect(src(wrapper)).toMatch(/\/gifs\/donkey\.gif$/)
  })

  it("ignores a linked legendary that isn't Roweigh's", async () => {
    useSettingsStore().playerNames = ['Alex', 'Sam']
    const wrapper = await mountDialog(1, pair(['raikou', 243], ['patrat', 504]))
    expect(src(wrapper)).toMatch(/\/gifs\/sandwich\.gif$/)
  })

  it('waits for the check before showing a GIF, and falls back to sandwich if it fails', async () => {
    const fails: ((e: Error) => void)[] = []
    vi.mocked(getSpeciesFlags).mockImplementation(
      () => new Promise((_, reject) => fails.push(reject)),
    )
    const wrapper = mount(CulpritGifDialog, {
      props: { encounter: pair(['patrat', 504], ['raikou', 243]), faintedBy: 1 },
      global: { plugins: [pinia] },
    })
    await wrapper.vm.$nextTick()
    expect(wrapper.find('img.gif').exists()).toBe(false)
    expect(wrapper.get('.gif.placeholder').text()).toBe('…')

    fails.forEach((fail) => fail(new Error('offline')))
    await flushPromises()
    expect(src(wrapper)).toMatch(/\/gifs\/sandwich\.gif$/)
  })

  it('says which file to add if the GIF is missing', async () => {
    const wrapper = await mountDialog(1, pair(['patrat', 504], ['purrloin', 509]))
    await wrapper.get('img.gif').trigger('error')

    expect(wrapper.find('img.gif').exists()).toBe(false)
    expect(wrapper.get('.gif.placeholder').text()).toBe(
      'GIF goes here: add public/gifs/sandwich.gif',
    )
  })

  it('closes on OK', async () => {
    const wrapper = await mountDialog(0, pair(['patrat', 504], ['purrloin', 509]))
    await wrapper.get('button.primary').trigger('click')
    expect(wrapper.emitted('close')).toHaveLength(1)
  })
})
