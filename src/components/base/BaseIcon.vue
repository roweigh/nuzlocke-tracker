<script setup lang="ts">
import { computed } from 'vue'

const props = withDefaults(
  defineProps<{
    icon: string
    size?: 'sm' | 'md' | 'lg'
    color?: string
  }>(),
  {
    size: 'sm',
    color: 'currentColor',
  },
)

const sizes = { sm: 24, md: 32, lg: 48 }
const pixelSize = computed(() => sizes[props.size])
</script>

<template>
  <svg viewBox="0 0 24 24" :width="pixelSize" :height="pixelSize">
    <path :d="icon" :fill="color" />
  </svg>
</template>
