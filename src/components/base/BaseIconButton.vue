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
  padding: 0.3rem;
  border: 0;
  border-radius: 50%;
  background: transparent;
  color: var(--color-text);
  opacity: 0.75;
  cursor: pointer;
}

.icon-button svg {
  width: 100%;
  height: 100%;
}

.icon-button:hover:not(:disabled),
.icon-button:focus-visible {
  background: var(--color-background-mute);
  color: v-bind(color);
  opacity: 1;
}

.icon-button[aria-pressed='true'],
.icon-button[aria-pressed='true']:hover:not(:disabled) {
  background: v-bind(color);
  color: #fff;
  opacity: 1;
}

.icon-button:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}
</style>
