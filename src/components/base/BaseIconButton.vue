<script setup lang="ts">
import BaseIcon from './BaseIcon.vue'

withDefaults(
  defineProps<{
    icon: string
    /** Says what the button does: for screen readers, and shown on hover. */
    label: string
    /** Used on hover, and as the fill when `aria-pressed` is true. */
    color?: string
  }>(),
  {
    color: 'var(--color-text)',
  },
)
</script>

<template>
  <button type="button" class="icon-button" :aria-label="label" :title="label">
    <BaseIcon :icon="icon" />
  </button>
</template>

<style scoped>
.icon-button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 2rem;
  height: 2rem;
  padding: 0.35rem;
  border: 1px solid var(--color-border);
  border-radius: 50%;
  background: var(--color-background);
  color: var(--color-text);
  cursor: pointer;
}

.icon-button svg {
  width: 100%;
  height: 100%;
}

.icon-button:hover:not(:disabled) {
  border-color: v-bind(color);
  color: v-bind(color);
}

.icon-button[aria-pressed='true'],
.icon-button[aria-pressed='true']:hover:not(:disabled) {
  border-color: v-bind(color);
  background: v-bind(color);
  color: #fff;
}

.icon-button:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}
</style>
