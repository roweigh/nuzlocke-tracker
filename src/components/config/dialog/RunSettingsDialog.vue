<script setup lang="ts">
import { computed, ref } from 'vue'

import { useEncountersStore } from '@/stores/encounters'
import { useSettingsStore } from '@/stores/settings'

import { plural } from '@/utils/text'

import BaseDialog from '../../base/BaseDialog.vue'
import BaseSwitch from '../../base/BaseSwitch.vue'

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
        `${plural(n, 'encounter')}. Continue?`,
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
      <span v-if="nameMissing" class="error small">Name your run.</span>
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

    <BaseSwitch
      v-model="soulLink"
      name="soul-link"
      label="Soul Link"
      hint="Two players, linked encounters"
    />
    <BaseSwitch
      v-model="randomized"
      name="randomized"
      label="Randomized"
      hint="Hides boss teams and the Pokémon found at each location"
    />
    <BaseSwitch
      v-model="levelRanking"
      name="level-ranking"
      label="Highest level teams"
      hint="Adds a highest level ranking to suggested teams (experimental)"
    />
  </BaseDialog>
</template>

<style scoped>
.players {
  display: flex;
  gap: 0.75rem;
}
</style>
