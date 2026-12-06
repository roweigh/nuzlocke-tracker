import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia, type Pinia } from 'pinia'
import ShareDialog from '../ShareDialog.vue'
import { useShareStore } from '@/stores/share'

const config = vi.hoisted(() => ({ syncConfigured: true, firebaseConfig: {} }))
vi.mock('@/sync/config', () => config)

let pinia: Pinia

beforeEach(() => {
  localStorage.clear()
  window.history.replaceState(null, '', '/')
  pinia = createPinia()
  setActivePinia(pinia)
})

const mountDialog = () => mount(ShareDialog, { global: { plugins: [pinia] } })

describe('ShareDialog', () => {
  it('offers to create a link when not shared', async () => {
    const share = useShareStore()
    const start = vi.spyOn(share, 'start').mockResolvedValue()
    const wrapper = mountDialog()

    expect(wrapper.get('dialog').element.open).toBe(true)
    expect(wrapper.text()).toContain('Anyone with the link can view and edit')
    await wrapper.get('button.create').trigger('click')
    expect(start).toHaveBeenCalledOnce()
  })

  it('shows the link with a copy button and the live status', async () => {
    const share = useShareStore()
    share.shareId = 'A'.repeat(20)
    share.status = 'live'
    const writeText = vi.fn<(text: string) => Promise<void>>().mockResolvedValue()
    vi.stubGlobal('navigator', { clipboard: { writeText } })
    const wrapper = mountDialog()

    const link = wrapper.get<HTMLInputElement>('input.link').element.value
    expect(link).toBe(`${window.location.origin}/?run=${'A'.repeat(20)}`)
    expect(wrapper.get('.status').text()).toContain('Live')

    await wrapper.get('button.copy').trigger('click')
    await flushPromises()
    expect(writeText).toHaveBeenCalledWith(link)
    expect(wrapper.get('button.copy').text()).toBe('Copied!')
    vi.unstubAllGlobals()
  })

  it('leaves after confirming', async () => {
    const share = useShareStore()
    share.shareId = 'A'.repeat(20)
    share.status = 'live'
    const leave = vi.spyOn(share, 'leave').mockImplementation(() => {})
    const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true)
    const wrapper = mountDialog()

    await wrapper.get('button.leave').trigger('click')
    expect(leave).not.toHaveBeenCalled()
    await wrapper.get('button.leave').trigger('click')
    expect(leave).toHaveBeenCalledOnce()
    confirm.mockRestore()
  })

  it('explains how to set it up when Firebase is not configured', () => {
    config.syncConfigured = false
    const wrapper = mountDialog()
    expect(wrapper.text()).toContain("Sharing isn't set up yet")
    expect(wrapper.find('button.create').exists()).toBe(false)
    config.syncConfigured = true
  })
})
