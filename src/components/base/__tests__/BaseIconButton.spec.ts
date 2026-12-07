import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import { mdiDelete } from '@mdi/js'
import BaseIconButton from '../BaseIconButton.vue'

describe('BaseIconButton', () => {
  it('shows the icon, with its label for screen readers and on hover', () => {
    const wrapper = mount(BaseIconButton, { props: { icon: mdiDelete, label: 'Delete' } })
    expect(wrapper.get('svg path').attributes('d')).toBe(mdiDelete)
    expect(wrapper.attributes()).toMatchObject({
      type: 'button',
      'aria-label': 'Delete',
      title: 'Delete',
    })
  })

  it('can show a different title from its label', () => {
    const wrapper = mount(BaseIconButton, {
      props: { icon: mdiDelete, label: 'Delete' },
      attrs: { title: 'Nothing to delete' },
    })
    expect(wrapper.attributes()).toMatchObject({
      'aria-label': 'Delete',
      title: 'Nothing to delete',
    })
  })
})
