<script setup lang="ts">
import { mdiPokeball } from '@mdi/js'

import type { PlayerPokemon } from '@/stores/encounters'

import BaseIcon from '../base/BaseIcon.vue'
import PokemonSprite from '../PokemonSprite.vue'

const props = defineProps<{
  pokemon?: PlayerPokemon | null
  readonly?: boolean
}>()

const emit = defineEmits<{ activate: [] }>()
const activate = () => {
  if (!props.readonly) emit('activate')
}
</script>

<template>
  <div
    class="sprite"
    :class="{ clickable: !readonly }"
    :role="readonly ? undefined : 'button'"
    :tabindex="readonly ? undefined : 0"
    @click="activate"
    @keydown.enter.prevent="activate"
    @keydown.space.prevent="activate"
  >
    <PokemonSprite
      v-if="pokemon"
      class="sprite-fill"
      :id="pokemon.speciesId"
      :shiny="pokemon.shiny"
    />
    <BaseIcon v-else :icon="mdiPokeball" />
  </div>
</template>

<style scoped>
/* The sprite takes all the space the text doesn't need. */
.sprite {
  position: relative;
  flex: 1 1 auto;
  width: 100%;
  min-height: 0;
}

/* Sprites are 96×96 canvases with a wide transparent margin, so the image box bleeds past the
   sprite area to draw the Pokémon itself larger. Tune with --sprite-bleed.
   (`.sprite >` outranks PokemonSprite's own root rule, which would otherwise keep it
   position: relative and shift it up-left instead of growing it.) */
.sprite > .sprite-fill {
  position: absolute;
  inset: calc(-1 * var(--sprite-bleed, 18%));
  display: block;
  width: auto;
  height: auto;
}

/* Empty slot's Poké Ball. Only a direct child: PokemonSprite has its own shiny icon inside. */
.sprite > svg {
  position: absolute;
  inset: 20%;
  width: 60%;
  height: 60%;
  opacity: 0.25;
}

/* The sprite (or empty-slot Poké Ball) is the click target. On hover/focus it brightens only:
   the artwork itself gets brighter and more vivid, with no glow, box or background. */
.sprite.clickable {
  border-radius: 8px;
  cursor: pointer;
}

.sprite.clickable :deep(img),
.sprite.clickable > svg {
  transition:
    filter 0.12s ease,
    opacity 0.12s ease;
}

.sprite.clickable:hover :deep(img),
.sprite.clickable:focus-visible :deep(img) {
  filter: brightness(1.2) saturate(1.4);
}

.sprite.clickable:hover > svg,
.sprite.clickable:focus-visible > svg {
  opacity: 0.5;
}

/* Keyboard focus still gets a visible ring. */
.sprite.clickable:focus-visible {
  outline: 2px solid hsla(160, 100%, 37%, 1);
  outline-offset: -2px;
}
</style>
