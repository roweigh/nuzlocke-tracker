<script setup lang="ts">
import { computed, onMounted, ref, useId } from 'vue'
import { useEncountersStore } from '@/stores/encounters'
import { useSettingsStore } from '@/stores/settings'

/** Run settings: soul link on/off, run name and player names. Changes apply on Save. */
const emit = defineEmits<{ close: [] }>()

const settings = useSettingsStore()
const encounters = useEncountersStore()
const dialog = ref<HTMLDialogElement | null>(null)
const uid = useId()

// Draft (applied on Save, discarded on Cancel).
const soulLink = ref(settings.soulLink)
const randomized = ref(settings.randomized)
const teamRanking = ref(settings.teamRanking)
const RANKINGS = [
  { value: 'level', label: 'Highest level' },
  { value: 'closest', label: 'Closest to party' },
] as const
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
  settings.teamRanking = teamRanking.value
  if (turningOff) encounters.clearPlayerTwo()
  emit('close')
}

onMounted(() => dialog.value?.showModal())
</script>

<template>
  <dialog ref="dialog" class="dialog" :aria-labelledby="`${uid}-title`" @close="emit('close')">
    <form class="form" @submit.prevent="onSave">
      <h3 :id="`${uid}-title`">Run settings</h3>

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

      <fieldset class="ranking">
        <legend class="label-strong">Team suggestions</legend>
        <span class="muted">How Suggest team orders valid teams</span>
        <div class="toggle">
          <label v-for="r in RANKINGS" :key="r.value" :class="{ checked: teamRanking === r.value }">
            <input v-model="teamRanking" type="radio" name="team-ranking" :value="r.value" />
            {{ r.label }}
          </label>
        </div>
      </fieldset>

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

      <div class="actions">
        <button type="button" class="cancel" @click="emit('close')">Cancel</button>
        <button type="submit" class="primary" :disabled="nameMissing">Save</button>
      </div>
    </form>
  </dialog>
</template>

<style scoped>
.dialog {
  width: min(26rem, calc(100vw - 2rem));
  max-height: calc(100dvh - 2rem);
  margin: auto; /* base.css resets margin to 0, which would undo the browser's centering */
  overflow-y: auto;
  padding: 0;
  border: 1px solid var(--color-border);
  border-radius: 10px;
  background: var(--color-background);
  color: var(--color-text);
}

.dialog::backdrop {
  background: rgb(0 0 0 / 0.5);
}

.form {
  display: flex;
  flex-direction: column;
  gap: 1rem;
  padding: 1.25rem;
}

h3 {
  font-size: 1.1rem;
  font-weight: 600;
}

.field {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  flex: 1;
  min-width: 0;
}

.field > span:first-child {
  font-size: 0.85rem;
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
  font-size: 0.8rem;
  color: #d33;
}

/* Team suggestions: segmented toggle. */
.ranking {
  display: flex;
  flex-direction: column;
  gap: 0.3rem;
  margin: 0;
  padding: 0;
  border: 0;
}

.toggle {
  display: flex;
  margin-top: 0.15rem;
}

.toggle label {
  flex: 1;
  position: relative;
  padding: 0.35rem 0.75rem;
  border: 1px solid var(--color-border);
  background: var(--color-background-soft);
  font-size: 0.9rem;
  text-align: center;
  cursor: pointer;
  user-select: none;
}

.toggle label + label {
  border-left: 0;
}

.toggle label:first-child {
  border-radius: 6px 0 0 6px;
}

.toggle label:last-child {
  border-radius: 0 6px 6px 0;
}

.toggle label.checked {
  background: hsla(160, 100%, 30%, 1);
  color: #fff;
  font-weight: 600;
}

.toggle label:has(input:focus-visible) {
  outline: 2px solid hsla(160, 100%, 37%, 1);
  outline-offset: 2px;
}

.toggle input {
  position: absolute;
  opacity: 0;
  pointer-events: none;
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
  font-size: 0.8rem;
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

.actions {
  display: flex;
  justify-content: flex-end;
  gap: 0.5rem;
}

button {
  padding: 0.4rem 0.9rem;
  border: 1px solid var(--color-border);
  border-radius: 6px;
  background: var(--color-background-soft);
  color: var(--color-text);
  font: inherit;
  cursor: pointer;
}

.primary {
  border-color: transparent;
  background: hsla(160, 100%, 30%, 1);
  color: #fff;
}

.primary:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}
</style>
