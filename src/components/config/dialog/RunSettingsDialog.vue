<script setup lang="ts">
import { computed, ref, useId } from 'vue'
import { useEncountersStore } from '@/stores/encounters'
import { useSettingsStore } from '@/stores/settings'
import BaseButton from '../../base/BaseButton.vue'
import BaseDialog from '../../base/BaseDialog.vue'

/** Run settings: soul link on/off, run name and player names. Changes apply on Save. */
const emit = defineEmits<{ close: [] }>()

const settings = useSettingsStore()
const uid = useId()
const encounters = useEncountersStore()

// Draft (applied on Save, discarded on Cancel).
const soulLink = ref(settings.soulLink)
const randomized = ref(settings.randomized)
const runName = ref(settings.runName)
const names = ref<[string, string]>([...settings.playerNames])

const nameMissing = computed(() => !runName.value.trim())

function onSave() {
  if (nameMissing.value) return
  const turningOff = settings.soulLink && !soulLink.value
  if (turningOff && encounters.playerTwoCount > 0) {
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
  if (turningOff) encounters.clearPlayerTwo()
  emit('close')
}
</script>

<template>
  <BaseDialog title="Run settings" width="26rem" @close="emit('close')">
    <form :id="`${uid}-form`" class="flex-col form" @submit.prevent="onSave">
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
        <input
          v-model="randomized"
          type="checkbox"
          name="randomized"
          class="switch"
          role="switch"
        />
      </label>

      <label class="field">
        <span>Run name</span>
        <input v-model="runName" name="run-name" required maxlength="60" autocomplete="off" />
        <span v-if="nameMissing" class="hint">Name your run.</span>
      </label>

      <div class="players">
        <label class="field">
          <span>Player 1</span>
          <input v-model="names[0]" name="player-0" maxlength="20" autocomplete="off" />
        </label>
        <label v-if="soulLink" class="field">
          <span>Player 2</span>
          <input v-model="names[1]" name="player-1" maxlength="20" autocomplete="off" />
        </label>
      </div>
    </form>

    <template #actions>
      <BaseButton class="cancel" @click="emit('close')">Cancel</BaseButton>
      <BaseButton type="submit" :form="`${uid}-form`" variant="primary" :disabled="nameMissing">
        Save
      </BaseButton>
    </template>
  </BaseDialog>
</template>

<style scoped>
.form {
  gap: 1rem;
}

.field {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  flex: 1;
  min-width: 0;
}

.field > span:first-child {
  font-size: var(--text-sm);
  opacity: 0.8;
}

input:not([type='checkbox']) {
  padding: 0.4rem 0.6rem;
  border: 1px solid var(--color-border);
  border-radius: 6px;
  background: var(--color-background-soft);
  color: var(--color-text);
  font: inherit;
}

.hint {
  font-size: var(--text-sm);
  color: #d33;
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

.muted {
  font-size: var(--text-sm);
  opacity: 0.65;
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
  background: hsla(160, 100%, 30%, 1);
}

.switch:checked::after {
  transform: translateX(1.05rem);
}

.switch:focus-visible {
  outline: 2px solid hsla(160, 100%, 37%, 1);
  outline-offset: 2px;
}
</style>
