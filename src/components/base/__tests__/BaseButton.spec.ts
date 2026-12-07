import { describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import BaseButton from '../BaseButton.vue'

describe('BaseButton', () => {
  it('is a plain button by default, so it never submits a form by accident', () => {
    const wrapper = mount(BaseButton, { slots: { default: 'Hello' } })
    expect(wrapper.text()).toBe('Hello')
    expect(wrapper.attributes('type')).toBe('button')
    expect(wrapper.classes()).toContain('default')
  })

  it('passes on attributes and clicks', async () => {
    const onClick = vi.fn<() => void>()
    const wrapper = mount(BaseButton, {
      props: { variant: 'primary' },
      attrs: { type: 'submit', form: 'my-form', onClick },
    })
    expect(wrapper.attributes()).toMatchObject({ type: 'submit', form: 'my-form' })
    expect(wrapper.classes()).toContain('primary')
    await wrapper.trigger('click')
    expect(onClick).toHaveBeenCalledTimes(1)
  })
})
