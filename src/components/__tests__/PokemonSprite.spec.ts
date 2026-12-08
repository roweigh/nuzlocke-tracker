import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import PokemonSprite from '../PokemonSprite.vue'

describe('PokemonSprite', () => {
  it('shows the normal sprite with no shiny mark', () => {
    const wrapper = mount(PokemonSprite, { props: { id: 504 } })

    expect(wrapper.get('img').attributes('src')).toMatch(/\/pokemon\/504\.png$/)
    expect(wrapper.find('.shiny-mark').exists()).toBe(false)
  })

  it('uses the shiny sprite for a shiny Pokémon', () => {
    const wrapper = mount(PokemonSprite, { props: { id: 504, shiny: true } })

    expect(wrapper.get('img').attributes('src')).toMatch(/\/pokemon\/shiny\/504\.png$/)
    expect(wrapper.find('.shiny-mark').exists()).toBe(false)
  })

  it('falls back to the normal sprite plus a shiny mark when there is no shiny sprite', async () => {
    const wrapper = mount(PokemonSprite, { props: { id: 504, shiny: true } })
    await wrapper.get('img').trigger('error')

    expect(wrapper.get('img').attributes('src')).toMatch(/\/pokemon\/504\.png$/)
    expect(wrapper.get('.shiny-mark').attributes('title')).toBe('Shiny')

    // A different Pokémon tries its shiny sprite again.
    await wrapper.setProps({ id: 509 })
    expect(wrapper.get('img').attributes('src')).toMatch(/\/pokemon\/shiny\/509\.png$/)
    expect(wrapper.find('.shiny-mark').exists()).toBe(false)
  })
})

describe('PokemonSprite menu', () => {
  it('uses the menu icon', () => {
    const wrapper = mount(PokemonSprite, { props: { id: 504, menu: true } })
    expect(wrapper.get('img').attributes('src')).toContain('/icons/504.png')
  })
})

describe('PokemonSprite hideMark', () => {
  it('falls back without a mark when the caller shows its own', async () => {
    const wrapper = mount(PokemonSprite, { props: { id: 504, shiny: true, hideMark: true } })
    await wrapper.get('img').trigger('error')

    expect(wrapper.get('img').attributes('src')).toMatch(/\/pokemon\/504\.png$/)
    expect(wrapper.find('.shiny-mark').exists()).toBe(false)
  })
})

describe('PokemonSprite dead', () => {
  it('is grayscale (dead class) only when dead', async () => {
    const wrapper = mount(PokemonSprite, { props: { id: 504 } })
    expect(wrapper.get('.pokemon-sprite').classes()).not.toContain('dead')

    await wrapper.setProps({ dead: true })
    expect(wrapper.get('.pokemon-sprite').classes()).toContain('dead')
  })
})
