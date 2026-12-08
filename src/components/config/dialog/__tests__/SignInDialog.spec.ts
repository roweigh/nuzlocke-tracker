import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia, type Pinia } from 'pinia'
import SignInDialog from '../SignInDialog.vue'
import { useShareStore } from '@/stores/share'

const signIn = vi.hoisted(() => vi.fn<() => Promise<void>>())
vi.mock('@/sync/config', () => ({ syncConfigured: true, firebaseConfig: {} }))
vi.mock('@/sync/auth', () => ({
  getAuthApi: () =>
    Promise.resolve({
      onUser: (cb: (u: null) => void) => {
        cb(null)
        return () => {}
      },
      signIn,
      signOut: () => Promise.resolve(),
    }),
}))

let pinia: Pinia

beforeEach(() => {
  localStorage.clear()
  signIn.mockReset().mockResolvedValue()
  pinia = createPinia()
  setActivePinia(pinia)
})

const mountDialog = async () => {
  const wrapper = mount(SignInDialog, { global: { plugins: [pinia] } })
  await flushPromises()
  return wrapper
}

/** The dialog's footer buttons, cancel first. */
const actions = (wrapper: Awaited<ReturnType<typeof mountDialog>>) =>
  wrapper.findAll('.actions button').map((b) => b.text())

describe('SignInDialog', () => {
  it('asks to sign in to share your own run', async () => {
    const wrapper = await mountDialog()

    expect(actions(wrapper)).toEqual(['Cancel', 'Sign in with Google'])
    await wrapper.get('form').trigger('submit')
    await flushPromises()
    expect(signIn).toHaveBeenCalledOnce()
    await wrapper.get('button.close').trigger('click')
    expect(wrapper.emitted('close')).toHaveLength(1)
  })

  it('offers to view a linked run as a guest', async () => {
    const share = useShareStore()
    share.pendingRunId = 'B'.repeat(20)
    const viewAsGuest = vi.spyOn(share, 'viewAsGuest').mockResolvedValue()
    const wrapper = await mountDialog()

    expect(actions(wrapper)).toEqual(['View as guest', 'Sign in with Google'])
    await wrapper.get('button.close').trigger('click')
    expect(viewAsGuest).toHaveBeenCalledOnce()
    expect(wrapper.emitted('close')).toHaveLength(1)
  })

  it('views a linked run as a guest on Esc too', async () => {
    const share = useShareStore()
    share.pendingRunId = 'B'.repeat(20)
    const viewAsGuest = vi.spyOn(share, 'viewAsGuest').mockResolvedValue()
    const wrapper = await mountDialog()

    wrapper.get('dialog').element.close() // what the browser does on Esc
    expect(viewAsGuest).toHaveBeenCalledOnce()
    expect(wrapper.emitted('close')).toHaveLength(1)
  })

  it("is the same for someone already viewing as a guest, who can't share or leave", async () => {
    const share = useShareStore()
    share.shareId = 'A'.repeat(20)
    share.status = 'live'
    const viewAsGuest = vi.spyOn(share, 'viewAsGuest').mockResolvedValue()
    const wrapper = await mountDialog()

    expect(actions(wrapper)).toEqual(['View as guest', 'Sign in with Google'])
    expect(wrapper.find('input.link').exists()).toBe(false)
    expect(wrapper.find('button.leave').exists()).toBe(false)
    // Already viewing: just closes.
    await wrapper.get('button.close').trigger('click')
    expect(viewAsGuest).not.toHaveBeenCalled()
    expect(wrapper.emitted('close')).toHaveLength(1)
  })

  it('shows why signing in failed', async () => {
    signIn.mockRejectedValue(new Error('no network'))
    const wrapper = await mountDialog()
    await wrapper.get('form').trigger('submit')
    await flushPromises()
    expect(wrapper.get('[role="alert"]').text()).toContain('no network')
  })
})
