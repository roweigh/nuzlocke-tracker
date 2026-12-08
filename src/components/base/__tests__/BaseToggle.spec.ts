import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import BaseToggle from '../BaseToggle.vue'

const options = [
  { value: 'a', label: 'First' },
  { value: 'b', label: 'Second', color: 'red' },
  { value: 'c', label: 'Third', disabled: true },
]

const mountToggle = (label?: string) =>
  mount(BaseToggle, { props: { modelValue: 'a', name: 'pick', options, label } })

describe('BaseToggle', () => {
  it('is a group of radios with the current value checked', () => {
    const wrapper = mountToggle('Pick one')
    const group = wrapper.get('[role="radiogroup"]')
    expect(group.attributes('aria-label')).toBe('Pick one')
    expect(wrapper.findAll('label').map((l) => l.text())).toEqual(['First', 'Second', 'Third'])

    const radios = wrapper.findAll<HTMLInputElement>('input[type="radio"][name="pick"]')
    expect(radios.map((r) => r.element.checked)).toEqual([true, false, false])
    expect(radios.map((r) => r.element.disabled)).toEqual([false, false, true])
  })

  it('updates the value when another is picked', async () => {
    const wrapper = mountToggle()
    await wrapper.get('input[value="b"]').setValue()
    expect(wrapper.emitted('update:modelValue')).toEqual([['b']])
  })

  it('leaves the group role to a surrounding fieldset when it has no label', () => {
    expect(mountToggle().find('[role="radiogroup"]').exists()).toBe(false)
  })
})
