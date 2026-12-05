import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia, type Pinia } from 'pinia'
import RunSettingsDialog from '../RunSettingsDialog.vue'
import { useEncountersStore } from '@/stores/encounters'
import { useSettingsStore } from '@/stores/settings'

let pinia: Pinia

beforeEach(() => {
  localStorage.clear()
  pinia = createPinia()
  setActivePinia(pinia)
  const settings = useSettingsStore()
  settings.playerNames = ['Roy', 'Sam']
  useEncountersStore().save('unova-route-19', {
    status: 'caught',
    placement: 'box',
    players: [
      { species: 'patrat', speciesId: 504 },
      { species: 'purrloin', speciesId: 509 },
    ],
  })
})

afterEach(() => {
  vi.unstubAllGlobals()
})

const mountDialog = () => mount(RunSettingsDialog, { global: { plugins: [pinia] } })
const input = (w: ReturnType<typeof mountDialog>, name: string) =>
  w.get(`input[name="${name}"]`).element as HTMLInputElement

describe('RunSettingsDialog', () => {
  it('opens prefilled with the current settings', () => {
    const wrapper = mountDialog()

    expect(wrapper.get('dialog').element.open).toBe(true)
    expect(input(wrapper, 'soul-link').checked).toBe(true)
    expect(input(wrapper, 'run-name').value).toBe('Unova — Black 2 / White 2')
    expect(input(wrapper, 'player-0').value).toBe('Roy')
    expect(input(wrapper, 'player-1').value).toBe('Sam')
  })

  it('hides Player 2 while Soul Link is off', async () => {
    const wrapper = mountDialog()
    await wrapper.get('input[name="soul-link"]').setValue(false)
    expect(wrapper.find('input[name="player-1"]').exists()).toBe(false)
  })

  it('requires a run name', async () => {
    const wrapper = mountDialog()
    await wrapper.get('input[name="run-name"]').setValue('   ')

    expect(wrapper.get('button[type="submit"]').attributes('disabled')).toBeDefined()
    expect(wrapper.text()).toContain('Name your run.')
    await wrapper.get('form').trigger('submit')
    expect(useSettingsStore().runName).toBe('Unova — Black 2 / White 2')
    expect(wrapper.emitted('close')).toBeUndefined()
  })

  it('applies changes on Save', async () => {
    const wrapper = mountDialog()
    await wrapper.get('input[name="run-name"]').setValue('  Roy & Sam  ')
    await wrapper.get('input[name="player-1"]').setValue('Samantha')
    await wrapper.get('form').trigger('submit')

    const settings = useSettingsStore()
    expect(settings.runName).toBe('Roy & Sam')
    expect(settings.playerNames).toEqual(['Roy', 'Samantha'])
    expect(wrapper.emitted('close')).toHaveLength(1)
  })

  it('turns Randomized on and off', async () => {
    const wrapper = mountDialog()
    expect(input(wrapper, 'randomized').checked).toBe(false)

    await wrapper.get('input[name="randomized"]').setValue(true)
    await wrapper.get('form').trigger('submit')
    expect(useSettingsStore().randomized).toBe(true)
  })

  it('chooses how team suggestions are ranked', async () => {
    const wrapper = mountDialog()
    const radio = (v: string) =>
      wrapper.get(`input[name="team-ranking"][value="${v}"]`).element as HTMLInputElement
    expect(radio('level').checked).toBe(true)

    await wrapper.get('input[name="team-ranking"][value="closest"]').setValue()
    await wrapper.get('button.cancel').trigger('click')
    expect(useSettingsStore().teamRanking).toBe('level') // cancelled

    const again = mountDialog()
    await again.get('input[name="team-ranking"][value="closest"]').setValue()
    await again.get('form').trigger('submit')
    expect(useSettingsStore().teamRanking).toBe('closest')
  })

  it('discards changes on Cancel', async () => {
    const wrapper = mountDialog()
    await wrapper.get('input[name="run-name"]').setValue('Nope')
    await wrapper.get('input[name="soul-link"]').setValue(false)
    await wrapper.get('button.cancel').trigger('click')

    const settings = useSettingsStore()
    expect(settings.runName).toBe('Unova — Black 2 / White 2')
    expect(settings.soulLink).toBe(true)
    expect(wrapper.emitted('close')).toHaveLength(1)
  })

  describe('turning Soul Link off', () => {
    it('asks first, and keeps everything if you say no', async () => {
      const confirm = vi.fn<(msg?: string) => boolean>().mockReturnValue(false)
      vi.stubGlobal('confirm', confirm)
      const wrapper = mountDialog()
      await wrapper.get('input[name="soul-link"]').setValue(false)
      await wrapper.get('form').trigger('submit')

      expect(confirm).toHaveBeenCalledWith(
        "Turning off Soul Link removes Sam's Pokémon from 1 encounter. Continue?",
      )
      expect(useSettingsStore().soulLink).toBe(true)
      expect(useEncountersStore().get('unova-route-19')?.players[1]?.species).toBe('purrloin')
      expect(wrapper.emitted('close')).toBeUndefined()
    })

    it("wipes player 2's Pokémon when confirmed", async () => {
      vi.stubGlobal('confirm', vi.fn<(msg?: string) => boolean>().mockReturnValue(true))
      const wrapper = mountDialog()
      await wrapper.get('input[name="soul-link"]').setValue(false)
      await wrapper.get('form').trigger('submit')

      expect(useSettingsStore().soulLink).toBe(false)
      const e = useEncountersStore().get('unova-route-19')!
      expect(e.players).toEqual([{ species: 'patrat', speciesId: 504 }, null])
      expect(e.placement).toBe('box')
      expect(wrapper.emitted('close')).toHaveLength(1)
    })

    it("doesn't ask when there's nothing to wipe", async () => {
      useEncountersStore().clearPlayerTwo()
      const confirm = vi.fn<(msg?: string) => boolean>()
      vi.stubGlobal('confirm', confirm)
      const wrapper = mountDialog()
      await wrapper.get('input[name="soul-link"]').setValue(false)
      await wrapper.get('form').trigger('submit')

      expect(confirm).not.toHaveBeenCalled()
      expect(useSettingsStore().soulLink).toBe(false)
    })
  })
})
