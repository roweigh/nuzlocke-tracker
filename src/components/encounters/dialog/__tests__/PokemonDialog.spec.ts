import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia, type Pinia } from 'pinia'
import PokemonDialog from '../PokemonDialog.vue'
import PokemonCombobox from '../../../PokemonCombobox.vue'
import { getLocationSpecies, getNextEvolutions, getPokemonTypes, listSpecies } from '@/api/pokeapi'
import type { PlayerPokemon } from '@/stores/encounters'

vi.mock('@/api/pokeapi', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/api/pokeapi')>()
  return {
    ...actual,
    listSpecies: vi.fn<typeof actual.listSpecies>(),
    getLocationSpecies: vi.fn<typeof actual.getLocationSpecies>(),
    getPokemonTypes: vi.fn<typeof actual.getPokemonTypes>(),
    getNextEvolutions: vi.fn<typeof actual.getNextEvolutions>(),
  }
})

const species = (name: string, id: number) => ({
  name,
  url: `https://pokeapi.co/api/v2/pokemon-species/${id}/`,
})

const TYPES: Record<number, { name: string; id: number }[]> = {
  504: [{ name: 'normal', id: 1 }],
  509: [{ name: 'dark', id: 17 }],
  510: [{ name: 'dark', id: 17 }],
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
  vi.mocked(listSpecies).mockResolvedValue([
    species('patrat', 504),
    species('purrloin', 509),
    species('frillish', 592),
    species('liepard', 510),
  ])
  vi.mocked(getLocationSpecies).mockResolvedValue([
    { name: 'purrloin', url: 'https://pokeapi.co/api/v2/pokemon/509/' },
  ])
  vi.mocked(getPokemonTypes).mockImplementation((id) => Promise.resolve(TYPES[id] ?? []))
  vi.mocked(getNextEvolutions).mockImplementation((id) =>
    Promise.resolve(id === 509 ? [species('liepard', 510)] : []),
  )
})

async function mountDialog(initial: PlayerPokemon | null = null, nickname?: string) {
  const wrapper = mount(PokemonDialog, {
    props: {
      locationSlug: 'unova-route-19',
      locationName: 'Route 19',
      player: 'Sam',
      initial,
      nickname,
    },
    global: { plugins: [pinia] },
  })
  await flushPromises()
  return wrapper
}

async function pick(wrapper: VueWrapper, label: string) {
  await wrapper.get('input[role="combobox"]').trigger('click')
  await wrapper
    .findAll('[role="option"]')
    .find((o) => o.text().includes(label))!
    .trigger('mousedown')
  await flushPromises()
}

async function submit(wrapper: VueWrapper) {
  await wrapper.get('form').trigger('submit')
  await flushPromises()
}

describe('PokemonDialog', () => {
  it("opens as a modal titled with the player's name, location species first", async () => {
    const wrapper = await mountDialog()

    expect(wrapper.get('dialog').element.open).toBe(true)
    expect(wrapper.get('h3').text()).toBe("Sam's Pokémon — Route 19")
    const box = wrapper.getComponent(PokemonCombobox)
    expect(box.props('suggested').map((o) => o.label)).toEqual(['Purrloin'])
    expect(box.props('all')).toHaveLength(4)
  })

  it('prefills from the current Pokémon, with no sprite or type preview', async () => {
    const wrapper = await mountDialog({
      species: 'frillish',
      speciesId: 592,
      level: 22,
      nature: 'Calm',
    })

    expect((wrapper.get('input[name="species"]').element as HTMLInputElement).value).toBe(
      'Frillish',
    )
    expect((wrapper.get('input[name="level"]').element as HTMLInputElement).value).toBe('22')
    expect((wrapper.get('select[name="nature"]').element as HTMLSelectElement).value).toBe('Calm')
    expect(wrapper.find('.preview').exists()).toBe(false)
    expect(wrapper.find('.type').exists()).toBe(false)
    // The picker stays closed until the user opens it (focus goes to the dialog, not the input).
    expect(wrapper.get('input[role="combobox"]').attributes('aria-expanded')).toBe('false')
    // Frillish → Jellicent isn't mocked here, so no evolution shortcut.
    expect(wrapper.find('.evolutions').exists()).toBe(false)
  })

  it("edits the pair's nickname, following a rename by the other player", async () => {
    const wrapper = await mountDialog({ species: 'patrat', speciesId: 504 }, 'Twin')
    const input = wrapper.get<HTMLInputElement>('input[name="nickname"]')
    expect(input.element.value).toBe('Twin')

    await wrapper.setProps({ nickname: 'Pair' })
    expect(input.element.value).toBe('Pair')
    await submit(wrapper)
    expect(wrapper.emitted('save')?.[0]?.[1]).toBe('Pair')

    await input.setValue('  Pat ')
    await submit(wrapper)
    expect(wrapper.emitted('save')?.[1]?.[1]).toBe('Pat')
    await input.setValue(' ')
    await submit(wrapper)
    expect(wrapper.emitted('save')?.[2]?.[1]).toBeUndefined()
  })

  it('prefills and saves the shiny flag', async () => {
    const wrapper = await mountDialog({ species: 'patrat', speciesId: 504, shiny: true })
    const box = wrapper.get('input[name="shiny"]').element as HTMLInputElement
    expect(box.checked).toBe(true)
    await submit(wrapper)
    expect(wrapper.emitted('save')?.[0]?.[0]).toMatchObject({ species: 'patrat', shiny: true })

    await wrapper.get('input[name="shiny"]').setValue(false)
    await submit(wrapper)
    expect(wrapper.emitted('save')?.[1]?.[0]).not.toHaveProperty('shiny')
  })

  it('evolves in one click, keeping level, nature and shiny', async () => {
    const wrapper = await mountDialog({
      species: 'purrloin',
      speciesId: 509,
      level: 19,
      nature: 'Jolly',
      shiny: true,
    })

    const evolve = wrapper.get('.evolutions button.evolution')
    expect(evolve.text()).toBe('Liepard')
    expect(evolve.attributes('aria-label')).toBe('Evolve into Liepard')
    expect(evolve.get('img').attributes('src')).toContain('/icons/510.png')

    await evolve.trigger('click')
    await flushPromises()

    expect(wrapper.emitted('save')?.[0]).toEqual([
      {
        species: 'liepard',
        speciesId: 510,
        level: 19,
        nature: 'Jolly',
        primaryType: 'dark',
        shiny: true,
      },
      undefined, // no nickname
    ])
    expect(getNextEvolutions).toHaveBeenCalledWith(509)
  })

  it('requires a Pokémon and a valid level', async () => {
    const wrapper = await mountDialog()
    await submit(wrapper)
    expect(wrapper.text()).toContain('Pick a Pokémon.')

    await pick(wrapper, 'Patrat')
    await wrapper.get('input[name="level"]').setValue(0)
    await submit(wrapper)
    expect(wrapper.text()).toContain('Level must be between 1 and 100.')
    expect(wrapper.emitted('save')).toBeUndefined()
  })

  it('emits the edited Pokémon with its primary type', async () => {
    const wrapper = await mountDialog({ species: 'patrat', speciesId: 504, level: 4 })
    await pick(wrapper, 'Purrloin')
    await wrapper.get('input[name="level"]').setValue(12)
    await wrapper.get('select[name="nature"]').setValue('Jolly')
    await submit(wrapper)

    expect(wrapper.emitted('save')?.[0]).toEqual([
      { species: 'purrloin', speciesId: 509, level: 12, nature: 'Jolly', primaryType: 'dark' },
      undefined,
    ])
  })

  it('never grays out the picker or evolution chips', async () => {
    const wrapper = await mountDialog({ species: 'purrloin', speciesId: 509 })

    expect(wrapper.find('.pokemon-sprite.dead').exists()).toBe(false)
    expect(wrapper.get('.evolution img').classes()).not.toContain('dead')
  })

  it('emits close on cancel', async () => {
    const wrapper = await mountDialog()
    await wrapper
      .findAll('button')
      .find((b) => b.text() === 'Cancel')!
      .trigger('click')

    expect(wrapper.emitted('close')).toHaveLength(1)
  })
})
