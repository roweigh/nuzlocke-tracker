import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import PokemonCombobox, { type PokemonOption } from '../PokemonCombobox.vue'

const opt = (name: string, id: number, label = name[0]!.toUpperCase() + name.slice(1)) => ({
  name,
  id,
  label,
})

const suggested: PokemonOption[] = [opt('poliwag', 60), opt('patrat', 504), opt('purrloin', 509)]
// Deliberately unsorted, and overlapping with `suggested`.
const all: PokemonOption[] = [
  opt('purrloin', 509),
  opt('ivysaur', 2),
  opt('patrat', 504),
  opt('bulbasaur', 1),
  opt('poliwag', 60),
  opt('mr-mime', 122, 'Mr Mime'),
]

const groupNames = (w: ReturnType<typeof mount>, key: string) =>
  w.findAll(`[data-group="${key}"] .label`).map((l) => l.text())

describe('PokemonCombobox', () => {
  it('floats the list (position: fixed) so it never scrolls its container', async () => {
    const wrapper = mount(PokemonCombobox, { props: { suggested, all } })
    await wrapper.get('input').trigger('click')

    expect(wrapper.get('[role="listbox"]').attributes('style')).toContain('position: fixed')
  })

  it('does not open on focus alone (e.g. when a dialog opens), only on click, ↓ or typing', async () => {
    const wrapper = mount(PokemonCombobox, { props: { suggested, all } })
    const input = wrapper.get('input')
    const expanded = () => input.attributes('aria-expanded')

    await input.trigger('focus')
    expect(expanded()).toBe('false')

    await input.trigger('click')
    expect(expanded()).toBe('true')
    await input.trigger('keydown', { key: 'Escape' })
    expect(expanded()).toBe('false')

    await input.trigger('keydown', { key: 'ArrowDown' })
    expect(expanded()).toBe('true')
    await input.trigger('keydown', { key: 'Escape' })

    await input.setValue('pat')
    expect(expanded()).toBe('true')
  })

  it('lists location species first, then the rest in dex order without duplicates', async () => {
    const wrapper = mount(PokemonCombobox, { props: { suggested, all } })
    await wrapper.get('input').trigger('click')

    expect(groupNames(wrapper, 'found')).toEqual(['Poliwag', 'Patrat', 'Purrloin'])
    expect(groupNames(wrapper, 'all')).toEqual(['Bulbasaur', 'Ivysaur', 'Mr Mime'])
  })

  it('filters both groups by name or dex number and hides empty groups', async () => {
    const wrapper = mount(PokemonCombobox, { props: { suggested, all } })
    const input = wrapper.get('input')

    await input.setValue('p')
    expect(groupNames(wrapper, 'found')).toEqual(['Poliwag', 'Patrat', 'Purrloin'])
    expect(wrapper.find('[data-group="all"]').exists()).toBe(false)

    await input.setValue('#002')
    expect(wrapper.find('[data-group="found"]').exists()).toBe(false)
    expect(groupNames(wrapper, 'all')).toEqual(['Ivysaur'])

    await input.setValue('zzz')
    expect(wrapper.text()).toContain('No matches')
  })

  it('picks an option on click', async () => {
    const wrapper = mount(PokemonCombobox, { props: { suggested, all } })
    await wrapper.get('input').trigger('click')
    await wrapper.findAll('[role="option"]')[1]!.trigger('mousedown')

    expect(wrapper.emitted('update:modelValue')?.slice(-1)[0]).toEqual(['patrat'])
    expect((wrapper.get('input').element as HTMLInputElement).value).toBe('Patrat')
    expect(wrapper.get('input').attributes('aria-expanded')).toBe('false')
  })

  it('picks with the keyboard', async () => {
    const wrapper = mount(PokemonCombobox, { props: { suggested, all } })
    const input = wrapper.get('input')

    await input.trigger('click') // opens with the first option active
    await input.trigger('keydown', { key: 'ArrowDown' })
    await input.trigger('keydown', { key: 'ArrowDown' })
    await input.trigger('keydown', { key: 'ArrowDown' }) // first of "All Pokémon"
    await input.trigger('keydown', { key: 'Enter' })

    expect(wrapper.emitted('update:modelValue')?.slice(-1)[0]).toEqual(['bulbasaur'])
  })

  it('closes the list on Escape without letting it reach the dialog', async () => {
    const wrapper = mount(PokemonCombobox, { props: { suggested, all } })
    const input = wrapper.get('input')
    await input.trigger('click')

    const event = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })
    input.element.dispatchEvent(event)
    await wrapper.vm.$nextTick()

    expect(input.attributes('aria-expanded')).toBe('false')
    expect(event.defaultPrevented).toBe(true)
  })

  it('auto-picks an exact name typed without choosing from the list', async () => {
    const wrapper = mount(PokemonCombobox, { props: { suggested, all } })
    const input = wrapper.get('input')

    await input.setValue('mr-mime')
    await input.trigger('blur')

    expect(wrapper.emitted('update:modelValue')?.slice(-1)[0]).toEqual(['mr-mime'])
  })

  it('shows the label of a preselected species', () => {
    const wrapper = mount(PokemonCombobox, {
      props: { suggested, all, modelValue: 'purrloin' },
    })
    expect((wrapper.get('input').element as HTMLInputElement).value).toBe('Purrloin')
  })
})
