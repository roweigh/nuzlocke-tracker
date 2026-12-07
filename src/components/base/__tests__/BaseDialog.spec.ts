import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import BaseDialog from '../BaseDialog.vue'

describe('BaseDialog', () => {
  const mountDialog = () =>
    mount(BaseDialog, { props: { title: 'Hello' }, slots: { default: '<p>Contents</p>' } })

  it('opens with its title and contents', () => {
    const wrapper = mountDialog()
    const dialog = wrapper.get('dialog')
    expect(dialog.element.open).toBe(true)
    expect(wrapper.get('h3').text()).toBe('Hello')
    expect(dialog.attributes('aria-labelledby')).toBe(wrapper.get('h3').attributes('id'))
    expect(wrapper.get('p').text()).toBe('Contents')
  })

  it('has a Close button by default', async () => {
    const wrapper = mountDialog()
    await wrapper.get('.actions button').trigger('click')
    expect(wrapper.emitted('close')).toHaveLength(1)
  })

  it('shows the given actions instead', () => {
    const wrapper = mount(BaseDialog, {
      props: { title: 'Hello' },
      slots: { actions: '<button>Save</button>' },
    })
    expect(wrapper.findAll('.actions button').map((b) => b.text())).toEqual(['Save'])
  })

  it('emits close once when the dialog closes (e.g. Escape)', () => {
    const wrapper = mountDialog()
    wrapper.get('dialog').element.close()
    expect(wrapper.emitted('close')).toHaveLength(1)
  })
})
