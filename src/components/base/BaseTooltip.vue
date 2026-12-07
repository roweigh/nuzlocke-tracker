<script setup lang="ts">
import { computed, ref, useId } from 'vue'

/** `side` is the preferred side: the tooltip moves if it doesn't fit there. */
withDefaults(defineProps<{ side?: 'left' | 'right' }>(), { side: 'right' })

const id = useId()
const anchorName = `--${id}` // links the tooltip to its trigger in CSS
const open = ref(false)

function show() {
  open.value = true
}

function hide() {
  open.value = false
}

/** Goes on the trigger element with `v-bind`: opens on hover or focus; Escape closes. */
const trigger = computed(() => ({
  style: { anchorName },
  'aria-describedby': open.value ? id : undefined,
  onMouseenter: show,
  onMouseleave: hide,
  onFocus: show,
  onBlur: hide,
  onKeydown: (e: KeyboardEvent) => {
    if (e.key === 'Escape') hide()
  },
}))
</script>

<template>
  <slot name="trigger" :trigger="trigger" />

  <div
    v-if="open"
    :id="id"
    role="tooltip"
    class="tooltip"
    :class="side"
    :style="{ positionAnchor: anchorName }"
  >
    <slot />
  </div>
</template>

<style scoped>
/* Sits beside its trigger. If it doesn't fit: try the other side, then below, then above. */
.tooltip {
  position: fixed;
  position-try-fallbacks: flip-inline, bottom, top;
  z-index: 1000;
  width: max-content;
  max-width: 16rem;
  margin: 8px;
  padding: 0.55rem 0.7rem;
  border: 1px solid var(--color-border);
  border-radius: 8px;
  background: var(--color-background);
  box-shadow: 0 8px 24px rgb(0 0 0 / 0.35);
  color: var(--color-text);
  font-size: var(--text-sm);
  line-height: 1.35;
  text-align: left;
  pointer-events: none;
}

.tooltip.right {
  position-area: right;
}

.tooltip.left {
  position-area: left;
}
</style>
