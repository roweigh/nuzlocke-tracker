<script setup lang="ts">
import { computed } from 'vue'

const props = withDefaults(
  defineProps<{
    icon: string
    /** Any CSS colour, including `var(--…)`. */
    color?: string
    /** In pixels, see `sizes`; `fill` takes its container's size. */
    size?: 'xs' | 'sm' | 'md' | 'lg' | 'fill'
  }>(),
  {
    color: 'currentColor',
    size: 'sm',
  },
)

const sizes = { xs: 16, sm: 24, md: 32, lg: 48, fill: '100%' }
const side = computed(() => sizes[props.size])
</script>

<template>
  <svg viewBox="0 0 24 24" :width="side" :height="side">
    <path :d="icon" :style="{ fill: color }" />
  </svg>
</template>

<style scoped>
svg {
  display: block;
}
</style>
