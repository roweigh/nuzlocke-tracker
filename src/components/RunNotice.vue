<script setup lang="ts">
/** A notice above the run: what's going on, and optionally something to click (`action` slot). */
defineProps<{
  /** Amber instead of neutral. */
  warning?: boolean
  /** Shows a × that emits `dismiss`. */
  dismissible?: boolean
}>()

const emit = defineEmits<{ dismiss: [] }>()
</script>

<template>
  <p class="notice" :class="{ warning, dismissible }">
    <span class="text"><slot /></span>
    <slot name="action" />
    <button
      v-if="dismissible"
      type="button"
      class="dismiss"
      aria-label="Dismiss"
      @click="emit('dismiss')"
    >
      ×
    </button>
  </p>
</template>

<style scoped>
.notice {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem 0.75rem;
  margin-bottom: 1rem;
  padding: 0.5rem 0.75rem;
  border: 1px solid var(--color-border);
  border-radius: 8px;
  background: var(--color-background-soft);
  font-size: var(--text-sm);
}

/* The × stays beside the first line of a long text. */
.notice.dismissible {
  flex-wrap: nowrap;
  align-items: flex-start;
}

.notice.warning {
  border-color: var(--color-warning);
  background: color-mix(in srgb, var(--color-warning) 12%, transparent);
}

.text {
  flex: 1;
}

.dismiss {
  padding: 0 0.4rem;
  border: 0;
  background: transparent;
  color: var(--color-text);
  font-size: 1.1rem;
  line-height: 1.2;
  cursor: pointer;
}
</style>
