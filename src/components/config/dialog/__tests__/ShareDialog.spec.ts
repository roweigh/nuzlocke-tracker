import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia, type Pinia } from 'pinia'
import ShareDialog from '../ShareDialog.vue'
import { useAuthStore } from '@/stores/auth'
import { useSettingsStore } from '@/stores/settings'
import { useShareStore } from '@/stores/share'

const config = vi.hoisted(() => ({ syncConfigured: true, firebaseConfig: {} }))
vi.mock('@/sync/config', () => config)

const ME = { uid: 'me', name: 'Roy', email: 'roy@example.com', photo: null }
const authFake = vi.hoisted(() => ({
  user: null as typeof ME | null,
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
  it("asks for the other player's email before creating a link", async () => {
    const share = useShareStore()
    const start = vi.spyOn(share, 'start').mockResolvedValue()
    const wrapper = await mountDialog()

    expect(wrapper.get('dialog').element.open).toBe(true)
    expect(wrapper.text()).toContain('Invited players can edit it')
    expect(wrapper.text()).toContain("Other player's Google email")
    expect(actions(wrapper)).toEqual(['Sign out', 'Close'])
    expect(wrapper.get('button.create').attributes('disabled')).toBeDefined()

    // Your own email, or not an email: refused.
    for (const bad of ['nope', ME.email]) {
      await wrapper.get('input[type=email]').setValue(bad)
      await wrapper.get('form').trigger('submit')
      expect(wrapper.get('[role=alert]').text()).toBe("Enter someone else's email address.")
    }
    expect(start).not.toHaveBeenCalled()

    await wrapper.get('input[type=email]').setValue(' Sam@Example.com ')
    await wrapper.get('form').trigger('submit')
    expect(start).toHaveBeenCalledWith(['sam@example.com'])
  })

  it('a solo run can be shared without inviting anyone', async () => {
    useSettingsStore().soulLink = false
    const share = useShareStore()
    const start = vi.spyOn(share, 'start').mockResolvedValue()
    const wrapper = await mountDialog()
    expect(wrapper.text()).toContain('Invite a player (optional)')
    expect(wrapper.get('button.create').attributes('disabled')).toBeUndefined()
    await wrapper.get('form').trigger('submit')
    expect(start).toHaveBeenCalledWith([])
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
    share.owner = 'sam'
    share.members = [
      { uid: 'me', name: 'Roy', email: ME.email },
      { uid: 'sam', name: 'Sam', email: null },
    ]
    const wrapper = await mountDialog()
    expect(wrapper.findAll('.members:not(.invited) li').map((li) => li.text())).toEqual([
      'Roy',
      'Sam (owner)',
    ])
  })

  it('lets the owner invite players from next to the link', async () => {
    const share = useShareStore()
    share.shareId = 'A'.repeat(20)
    share.status = 'live'
    share.owner = ME.uid
    const addInvite = vi.spyOn(share, 'addInvite').mockResolvedValue(true)
    const wrapper = await mountDialog()

    const rows = wrapper.findAll('.link-row')
    expect(rows).toHaveLength(2)
    expect(rows[1]!.find('input[type=email]').exists()).toBe(true)

    await wrapper.get('input[type=email]').setValue(ME.email)
    await wrapper.get('form').trigger('submit')
    expect(wrapper.get('[role=alert]').text()).toBe("Enter someone else's email address.")
    expect(addInvite).not.toHaveBeenCalled()

    await wrapper.get('input[type=email]').setValue('Kim@Example.com')
    await wrapper.get('form').trigger('submit')
    await flushPromises()
    expect(addInvite).toHaveBeenCalledWith('kim@example.com')
    expect(wrapper.get<HTMLInputElement>('input[type=email]').element.value).toBe('')
    expect(wrapper.get('button.invite').text()).toBe('Invited!')
  })

  it('lets the owner remove players, after confirming', async () => {
    const share = useShareStore()
    share.shareId = 'A'.repeat(20)
    share.status = 'live'
    share.owner = ME.uid
    share.members = [
      { uid: 'me', name: 'Roy', email: ME.email },
      { uid: 'sam', name: 'Sam', email: 'sam@example.com' },
    ]
    const removeMember = vi.spyOn(share, 'removeMember').mockResolvedValue()
    const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true)
    const wrapper = await mountDialog()

    // Not yourself.
    expect(
      wrapper.findAll('.members button.remove').map((b) => b.attributes('aria-label')),
    ).toEqual(['Remove Sam'])
    await wrapper.get('button.remove').trigger('click')
    expect(removeMember).not.toHaveBeenCalled()
    await wrapper.get('button.remove').trigger('click')
    expect(removeMember).toHaveBeenCalledWith('sam')
    confirm.mockRestore()
  })

  it("doesn't offer inviting or removing to players who aren't the owner", async () => {
    const share = useShareStore()
    share.shareId = 'A'.repeat(20)
    share.status = 'live'
    share.owner = 'sam'
    share.members = [
      { uid: 'me', name: 'Roy', email: ME.email },
      { uid: 'sam', name: 'Sam', email: 'sam@example.com' },
    ]
    const wrapper = await mountDialog()
    expect(wrapper.find('input[type=email]').exists()).toBe(false)
    expect(wrapper.find('button.remove').exists()).toBe(false)
  })

  it('leaves after confirming', async () => {
    const share = useShareStore()
    share.shareId = 'A'.repeat(20)
    share.status = 'live'
    share.members = [{ uid: 'me', name: 'Roy', email: ME.email }]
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
