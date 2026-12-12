<script setup lang="ts">
import { formatSlug } from '@/api/pokeapi'
import { TYPE_COLORS } from '@/data/typeColors'

defineProps<{
  /** Type names, e.g. `water`. */
  types: string[]
  /** A type that breaks the dupe-type clause; its chip gets a thicker border. */
  clashType?: string | null
}>()
</script>

<template>
  <span class="types">
    <span
      v-for="t in types"
      :key="t"
      class="type"
      :class="{ clash: clashType === t }"
      :style="{ '--type': TYPE_COLORS[t] ?? '#888' }"
    >
      {{ formatSlug(t) }}
    </span>
  </span>
</template>

<style scoped>
.types {
  display: inline-flex;
  flex-wrap: wrap;
  gap: 0.2rem;
}

/* Outlined type chip; --type is set per chip from TYPE_COLORS. */
.type {
  padding: 0 0.4rem;
  border: 1px solid var(--type);
  border-radius: 999px;
  background: color-mix(in srgb, var(--type) 18%, transparent);
  color: var(--color-text);
  font-size: var(--text-2xs);
  font-weight: 700;
  line-height: 1.5;
  letter-spacing: 0.02em;
  text-transform: uppercase;
  white-space: nowrap;
}

/* The type that breaks the dupe-type clause: same colour, slightly thicker border
   (box-shadow adds a second pixel without changing the chip's size). */
.type.clash {
  box-shadow: 0 0 0 1px var(--type);
}
</style>
