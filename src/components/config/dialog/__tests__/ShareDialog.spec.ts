import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia, type Pinia } from 'pinia'
import ShareDialog from '../ShareDialog.vue'
import { useAuthStore } from '@/stores/auth'
import { useShareStore } from '@/stores/share'

const config = vi.hoisted(() => ({ syncConfigured: true, firebaseConfig: {} }))
vi.mock('@/sync/config', () => config)

const ME = { uid: 'me', name: 'Roy', photo: null }
const authFake = vi.hoisted(() => ({
  user: null as { uid: string; name: string; photo: null } | null,
  signIn: vi.fn<() => Promise<void>>(),
  signOut: vi.fn<() => Promise<void>>(),
}))
vi.mock('@/sync/auth', () => ({
  getAuthApi: () =>
    Promise.resolve({
      onUser: (cb: (u: unknown) => void) => {
        cb(authFake.user)
        return () => {}
      },
      signIn: authFake.signIn,
      signOut: authFake.signOut,
    }),
}))

let pinia: Pinia

beforeEach(() => {
  localStorage.clear()
  authFake.user = ME
  window.history.replaceState(null, '', '/')
  pinia = createPinia()
  setActivePinia(pinia)
})

const mountDialog = async () => {
  await useAuthStore().init()
  const wrapper = mount(ShareDialog, { global: { plugins: [pinia] } })
  await flushPromises()
  return wrapper
}

/** The dialog's footer buttons, in order. */
const actions = (wrapper: Awaited<ReturnType<typeof mountDialog>>) =>
  wrapper.findAll('.actions button').map((b) => b.text())

describe('ShareDialog', () => {
  it('offers to create a link when not shared', async () => {
    const share = useShareStore()
    const start = vi.spyOn(share, 'start').mockResolvedValue()
    const wrapper = await mountDialog()

    expect(wrapper.get('dialog').element.open).toBe(true)
    expect(wrapper.text()).toContain('Anyone with the link can join after signing in with Google')
    expect(wrapper.get('.account').text()).toContain('Signed in as Roy')
    expect(actions(wrapper)).toEqual(['Sign out', 'Close'])
    await wrapper.get('button.create').trigger('click')
    expect(start).toHaveBeenCalledOnce()
  })

  it('shows the link with a copy button', async () => {
    const share = useShareStore()
    share.shareId = 'A'.repeat(20)
    share.status = 'live'
    const writeText = vi.fn<(text: string) => Promise<void>>().mockResolvedValue()
    vi.stubGlobal('navigator', { clipboard: { writeText } })
    const wrapper = await mountDialog()

    const link = wrapper.get<HTMLInputElement>('input.link').element.value
    expect(link).toBe(`${window.location.origin}/?run=${'A'.repeat(20)}`)

    await wrapper.get('button.copy').trigger('click')
    await flushPromises()
    expect(writeText).toHaveBeenCalledWith(link)
    expect(wrapper.get('button.copy').text()).toBe('Copied!')
    vi.unstubAllGlobals()
  })

  it('only shows the status when there is a problem', async () => {
    const share = useShareStore()
    share.shareId = 'A'.repeat(20)
    share.status = 'live'
    const wrapper = await mountDialog()
    expect(wrapper.find('.status').exists()).toBe(false)

    share.status = 'offline'
    await flushPromises()
    expect(wrapper.get('.status').text()).toContain('Offline: unsaved changes will be sent')

    share.status = 'error'
    await flushPromises()
    expect(wrapper.get('.status').text()).toBe('Not connected')
  })

  it("lists the run's members", async () => {
    const share = useShareStore()
    share.shareId = 'A'.repeat(20)
    share.status = 'live'
    share.members = [
      { uid: 'me', name: 'Roy' },
      { uid: 'sam', name: 'Sam' },
    ]
    const wrapper = await mountDialog()
    expect(wrapper.findAll('.members li').map((li) => li.text())).toEqual(['Roy (you)', 'Sam'])
  })

  it('leaves after confirming', async () => {
    const share = useShareStore()
    share.shareId = 'A'.repeat(20)
    share.status = 'live'
    const leave = vi.spyOn(share, 'leave').mockImplementation(() => {})
    const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true)
    const wrapper = await mountDialog()
    expect(actions(wrapper)).toEqual(['Leave shared run', 'Sign out', 'Close'])

    await wrapper.get('button.leave').trigger('click')
    expect(leave).not.toHaveBeenCalled()
    await wrapper.get('button.leave').trigger('click')
    expect(leave).toHaveBeenCalledOnce()
    confirm.mockRestore()
  })

  it('lets the owner share the link, but not leave', async () => {
    const share = useShareStore()
    share.shareId = 'A'.repeat(20)
    share.status = 'live'
    share.owner = ME.uid
    const wrapper = await mountDialog()

    expect(wrapper.find('button.copy').exists()).toBe(true)
    expect(actions(wrapper)).toEqual(['Sign out', 'Close'])
  })

  it('signs out after confirming, and closes', async () => {
    useShareStore().shareId = 'A'.repeat(20)
    const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true)
    const wrapper = await mountDialog()

    await wrapper.get('button.sign-out').trigger('click')
    expect(authFake.signOut).not.toHaveBeenCalled()
    await wrapper.get('button.sign-out').trigger('click')
    expect(authFake.signOut).toHaveBeenCalledOnce()
    expect(wrapper.emitted('close')).toHaveLength(1)
    confirm.mockRestore()
  })

  it('explains how to set it up when Firebase is not configured', async () => {
    config.syncConfigured = false
    const wrapper = await mountDialog()
    expect(wrapper.text()).toContain("Sharing isn't set up yet")
    expect(wrapper.find('button.create').exists()).toBe(false)
    config.syncConfigured = true
  })
})
