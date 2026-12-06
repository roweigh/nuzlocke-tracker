<script setup lang="ts">
import { computed, ref, useId } from 'vue'

import { useFixedPopup } from '@/composables/useFixedPopup'

const props = withDefaults(defineProps<{ side?: 'left' | 'right' }>(), { side: 'right' })

const id = useId()
const open = ref(false)
const anchor = ref<HTMLElement | null>(null)
const { style } = useFixedPopup(anchor, open, () => props.side)

function show(e: Event) {
  anchor.value = e.currentTarget as HTMLElement
  open.value = true
}

function hide() {
  open.value = false
}

/** Goes on the trigger element with `v-bind`: opens on hover or focus; Escape closes. */
const trigger = computed(() => ({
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

  <div v-if="open" :id="id" role="tooltip" class="tooltip" :style="style">
    <slot />
  </div>
</template>

<style scoped>
/* Position comes from useFixedPopup (fixed, beside the trigger). */
.tooltip {
  z-index: 1000;
  width: max-content;
  max-width: 16rem;
  padding: 0.55rem 0.7rem;
  border: 1px solid var(--color-border);
  border-radius: 8px;
  background: var(--color-background);
  box-shadow: 0 8px 24px rgb(0 0 0 / 0.35);
  color: var(--color-text);
  font-size: 0.85rem;
  line-height: 1.35;
  text-align: left;
  pointer-events: none;
}
</style>
