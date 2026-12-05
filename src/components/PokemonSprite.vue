<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { mdiShimmer } from '@mdi/js'
import { spriteUrl } from '@/api/pokeapi'

/**
 * A Pokémon's sprite. Shiny Pokémon use the shiny sprite; if there isn't one, the normal sprite is
 * shown with a shiny marker instead. Fills its container.
 */
const props = defineProps<{
  id: number
  shiny?: boolean
  /** Intrinsic size hint for the img (layout comes from the container). */
  size?: number
  /** Don't show the fallback shiny mark (the caller shows its own shiny indicator). */
  hideMark?: boolean
  /** Dead (fainted) Pokémon are shown in grayscale. */
  dead?: boolean
}>()

const shinyMissing = ref(false)
watch(
  () => [props.id, props.shiny],
  () => {
    shinyMissing.value = false
  },
)

const src = computed(() => spriteUrl(props.id, props.shiny && !shinyMissing.value))

function onError() {
  if (props.shiny && !shinyMissing.value) shinyMissing.value = true
}
</script>

<template>
  <span class="pokemon-sprite" :class="{ dead }">
    <img :src="src" alt="" :width="size ?? 96" :height="size ?? 96" @error="onError" />
    <span
      v-if="shiny && shinyMissing && !hideMark"
      class="shiny-mark"
      title="Shiny"
      role="img"
      aria-label="Shiny"
    >
      <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        <path :d="mdiShimmer" fill="currentColor" />
      </svg>
    </span>
  </span>
</template>

<style scoped>
.pokemon-sprite {
  position: relative;
  display: inline-block;
  width: 100%;
  height: 100%;
}

img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: contain;
  image-rendering: pixelated;
}

/* Dead (fainted): grayscale sprite; shiny marks keep their colour. */
.dead img {
  filter: grayscale(1);
}

/* Shown when a shiny Pokémon has no shiny sprite (top-left, clear of the dupe-type badge). */
.shiny-mark {
  position: absolute;
  top: 0;
  left: 0;
  width: max(0.9rem, 22%);
  height: max(0.9rem, 22%);
  color: hsl(45, 100%, 50%);
  filter: drop-shadow(0 0 1px rgb(0 0 0 / 0.8));
}

.shiny-mark svg {
  display: block;
  width: 100%;
  height: 100%;
}
</style>
