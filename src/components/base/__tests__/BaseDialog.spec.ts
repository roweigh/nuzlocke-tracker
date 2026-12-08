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

  const buttons = (wrapper: ReturnType<typeof mountDialog>) =>
    wrapper.findAll('.actions button').map((b) => b.text())

  it('has a confirm button only when asked for', async () => {
    const wrapper = mountDialog()
    expect(buttons(wrapper)).toEqual(['Close'])
    expect(wrapper.find('form').exists()).toBe(false)

    await wrapper.setProps({ confirm: true })
    expect(buttons(wrapper)).toEqual(['Cancel', 'Confirm'])
    await wrapper.setProps({ closeText: 'Not now', confirmText: 'Save', confirmIcon: 'M0 0' })
    expect(buttons(wrapper)).toEqual(['Not now', 'Save'])
    expect(wrapper.find('button.confirm svg').exists()).toBe(true)
  })

  it('confirms by submitting a form, leaving closing to the parent', async () => {
    const wrapper = mount(BaseDialog, {
      props: { title: 'Hello', confirm: true },
      slots: { default: '<input required />' },
      attachTo: document.body, // only forms in the page submit
    })
    const button = wrapper.get<HTMLButtonElement>('button.confirm').element

    button.click()
    expect(wrapper.emitted('confirm')).toBeUndefined() // the field is required
    wrapper.get('input').element.value = 'Filled in'
    button.click()
    expect(wrapper.emitted('confirm')).toHaveLength(1)
    expect(wrapper.emitted('close')).toBeUndefined()

    await wrapper.setProps({ confirmDisabled: true })
    button.click()
    expect(wrapper.emitted('confirm')).toHaveLength(1)
    wrapper.unmount()
  })

  it('shows footer text before the buttons', () => {
    const wrapper = mount(BaseDialog, {
      props: { title: 'Hello' },
      slots: { footer: '<span>2 selected</span>' },
    })
    expect(wrapper.get('.actions').element.firstElementChild?.textContent).toBe('2 selected')
    expect(buttons(wrapper)).toEqual(['Close'])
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
