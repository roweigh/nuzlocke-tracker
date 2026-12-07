<script setup lang="ts">
withDefaults(
  defineProps<{
    variant?: 'default' | 'primary' | 'danger'
  }>(),
  {
    variant: 'default',
  },
)
</script>

<template>
  <button type="button" class="button" :class="variant">
    <slot />
  </button>
</template>

<style scoped>
.button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
  padding: 0.4rem 0.9rem;
  border: 1px solid var(--color-border);
  border-radius: 6px;
  background: var(--color-background-soft);
  color: var(--color-text);
  font: inherit;
  white-space: nowrap;
  cursor: pointer;
}

.button.primary {
  border-color: transparent;
  background: var(--color-primary);
  color: #fff;
}

.button.danger {
  border-color: var(--color-error);
  color: var(--color-error);
}

.button:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}
</style>
