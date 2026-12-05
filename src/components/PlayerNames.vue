<script setup lang="ts">
import { useId } from 'vue'
import { useSettingsStore } from '@/stores/settings'

const settings = useSettingsStore()
const uid = useId()
</script>

<template>
  <fieldset class="players">
    <legend>Players</legend>
    <div class="inputs">
      <label v-for="i in [0, 1] as const" :key="i" class="field" :for="`${uid}-p${i}`">
        <span class="sr-only">Player {{ i + 1 }} name</span>
        <input
          :id="`${uid}-p${i}`"
          v-model="settings.playerNames[i]"
          :name="`player-${i}`"
          maxlength="16"
          autocomplete="off"
          :placeholder="`Player ${i + 1}`"
        />
      </label>
    </div>
  </fieldset>
</template>

<style scoped>
.players {
  border: 0;
  padding: 0;
  margin: 0 0 1.5rem;
}

legend {
  font-weight: 600;
  margin-bottom: 0.4rem;
}

.inputs {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
}

.field {
  flex: 1 1 10rem;
}

input {
  width: 100%;
  padding: 0.4rem 0.6rem;
  border: 1px solid var(--color-border);
  border-radius: 6px;
  background: var(--color-background-soft);
  color: var(--color-text);
  font: inherit;
}

.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}
</style>
