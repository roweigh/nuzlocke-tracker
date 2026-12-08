<script setup lang="ts">
import { computed, ref } from 'vue'

import { useEncountersStore } from '@/stores/encounters'
import { useSettingsStore } from '@/stores/settings'

import BaseDialog from '../../base/BaseDialog.vue'

const settings = useSettingsStore()
const encounters = useEncountersStore()

const emit = defineEmits<{ close: [] }>()

const soulLink = ref(settings.soulLink)
const randomized = ref(settings.randomized)
const levelRanking = ref(settings.levelRanking)
const runName = ref(settings.runName)
const names = ref<[string, string]>([...settings.playerNames])

const nameMissing = computed(() => !runName.value.trim())

function onSave() {
  if (nameMissing.value) return

  const p2HasEncounters = encounters.playerTwoCount > 0
  const removeP2 = settings.soulLink && !soulLink.value

  if (removeP2 && p2HasEncounters) {
    const n = encounters.playerTwoCount
    const ok = window.confirm(
      `Turning off Soul Link removes ${settings.displayName(1)}'s Pokémon from ${n} ` +
        `${n === 1 ? 'encounter' : 'encounters'}. Continue?`,
    )
    if (!ok) return
  }

  settings.runName = runName.value.trim()
  settings.playerNames = [names.value[0], names.value[1]]
  settings.soulLink = soulLink.value
  settings.randomized = randomized.value
  settings.levelRanking = levelRanking.value
  if (removeP2) {
    encounters.clearPlayerTwo()
  }
  emit('close')
}
</script>

<template>
  <BaseDialog
    :confirm-disabled="nameMissing"
    title="Run settings"
    width="26rem"
    confirm-text="Save"
    confirm
    @confirm="onSave"
    @close="emit('close')"
  >
    <label class="field">
      <span>Run name *</span>
      <input
        v-model="runName"
        class="input"
        name="run-name"
        required
        maxlength="60"
        autocomplete="off"
      />
      <span v-if="nameMissing" class="error">Name your run.</span>
    </label>

    <div class="players">
      <label class="field">
        <span>Player 1</span>
        <input v-model="names[0]" class="input" name="player-0" maxlength="20" autocomplete="off" />
      </label>
      <label v-if="soulLink" class="field">
        <span>Player 2</span>
        <input v-model="names[1]" class="input" name="player-1" maxlength="20" autocomplete="off" />
      </label>
    </div>

    <label class="switch-row">
      <span class="switch-text">
        <span class="label-strong">Soul Link</span>
        <span class="muted">Two players, linked encounters</span>
      </span>
      <input v-model="soulLink" type="checkbox" name="soul-link" class="switch" role="switch" />
    </label>

    <label class="switch-row">
      <span class="switch-text">
        <span class="label-strong">Randomized</span>
        <span class="muted">Hides boss teams and the Pokémon found at each location</span>
      </span>
      <input v-model="randomized" type="checkbox" name="randomized" class="switch" role="switch" />
    </label>

    <label class="switch-row">
      <span class="switch-text">
        <span class="label-strong">Highest level teams</span>
        <span class="muted">Adds a highest level ranking to suggested teams (experimental)</span>
      </span>
      <input
        v-model="levelRanking"
        type="checkbox"
        name="level-ranking"
        class="switch"
        role="switch"
      />
    </label>
  </BaseDialog>
</template>

<style scoped>
.error {
  font-size: var(--text-sm);
}

.players {
  display: flex;
  gap: 0.75rem;
}

/* Soul Link: label on the left, switch on the right. */
.switch-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  cursor: pointer;
}

.switch-text {
  display: flex;
  flex-direction: column;
}

.label-strong {
  font-weight: 600;
}

/* Checkbox styled as a switch. */
.switch {
  appearance: none;
  position: relative;
  flex: none;
  width: 2.4rem;
  height: 1.35rem;
  margin: 0;
  border-radius: 999px;
  background: var(--color-border);
  cursor: pointer;
  transition: background-color 0.15s ease;
}

.switch::after {
  content: '';
  position: absolute;
  top: 0.15rem;
  left: 0.15rem;
  width: 1.05rem;
  height: 1.05rem;
  border-radius: 50%;
  background: #fff;
  transition: transform 0.15s ease;
}

.switch:checked {
  background: var(--color-primary);
}

.switch:checked::after {
  transform: translateX(1.05rem);
}

.switch:focus-visible {
  outline: 2px solid var(--color-accent);
  outline-offset: 2px;
}
</style>
