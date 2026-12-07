<script setup lang="ts">
import { computed } from 'vue'
import { mdiPokeball } from '@mdi/js'

import { formatSlug } from '@/api/pokeapi'
import { usePokemonTypes } from '@/composables/usePokemonTypes'
import type { PlayerPokemon } from '@/stores/encounters'

import BaseIcon from '../base/BaseIcon.vue'
import TypeChips from '../TypeChips.vue'
import PokemonSprite, { type Clash } from '../PokemonSprite.vue'

const props = defineProps<{
  pokemon: PlayerPokemon | null
  nickname?: string
  clash?: Clash | null
  /** Which side of the badge the clash tooltip opens on (towards the page content). */
  tipSide?: 'left' | 'right'
  /** Viewing only (a guest): the slot can't be clicked. */
  readonly?: boolean
}>()

/** Clicking the sprite: a filled slot moves its pair to the box; an empty one opens the box. */
const emit = defineEmits<{ activate: [] }>()

const handleClick = () => {
  if (!props.readonly) {
    emit('activate')
  }
}

const tooltip = computed(() => {
  if (!props.pokemon) return undefined
  return props.nickname ? `${props.nickname} (${species.value})` : species.value
})

const species = computed(() => (props.pokemon ? formatSlug(props.pokemon.species) : ''))
/** Nickname if set, otherwise the species (shown once). */
const name = computed(() => props.nickname || species.value)

// Types are a nice-to-have; they're left out if PokéAPI is unavailable.
const { types } = usePokemonTypes(() => props.pokemon?.speciesId)
</script>

<template>
  <li class="slot" :class="pokemon ? 'filled' : 'empty'" :title="tooltip">
    <div class="sprite">
      <template v-if="pokemon">
        <PokemonSprite
          class="sprite-fill"
          :class="{ clickable: !readonly }"
          :id="pokemon.speciesId"
          :shiny="pokemon.shiny"
          :clash="clash"
          :tip-side="tipSide"
          @click="handleClick"
        />
        <div class="info">
          <span class="name">{{ name }}</span>
          <TypeChips v-if="types.length" class="slot-types" :types :clash-type="clash?.type" />
        </div>
      </template>

      <BaseIcon v-else :class="{ clickable: !readonly }" :icon="mdiPokeball" @click="handleClick" />
    </div>
  </li>
</template>

<style scoped>
/* Every slot (filled or empty) fills the box its parent gives it, content centred. */
.slot {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  height: 100%;
  /* Breathing room between stacked Pokémon; none at the sides, so sprites stay big. */
  padding: 0.35rem 0;
  /* No card: sprites and text sit directly on the strip's background. */
  position: relative;
  text-align: center;
}

/* Two rows: the text takes what it needs, and the sprite gets the rest. */
.sprite {
  position: relative;
  display: grid;
  grid-template-rows: minmax(0, 1fr) auto;
  grid-template-columns: minmax(0, 1fr);
  place-items: center;
  flex: 1 1 auto;
  width: 100%;
  min-height: 0;
}

/* Sprites are 96×96 canvases with a wide transparent margin, so the image box bleeds past its row
   to draw the Pokémon itself larger. Tune with --sprite-bleed.
   It's a centred square like the image, so badges sit at the image's corner.
   (`.sprite >` outranks PokemonSprite's own width and height.) */
.sprite > .sprite-fill {
  --bleed: var(--sprite-bleed, 18%);
  display: block;
  width: auto;
  max-width: calc(100% + 2 * var(--bleed));
  height: calc(100% + 2 * var(--bleed));
  aspect-ratio: 1;
}

/* Empty slot's Poké Ball. Only a direct child: PokemonSprite has its own shiny icon inside. */
.sprite > svg {
  position: absolute;
  inset: 20%;
  width: 60%;
  height: 60%;
  opacity: 0.25;
}

/* Only the sprite (or empty-slot Poké Ball) is clickable, not the text. On hover it brightens only:
   the artwork itself gets brighter and more vivid, with no glow, box or background. */
.clickable {
  cursor: pointer;
}

.clickable :deep(img),
svg.clickable {
  transition:
    filter 0.12s ease,
    opacity 0.12s ease;
}

.clickable:hover :deep(img) {
  filter: brightness(1.2) saturate(1.4);
}

.sprite > svg.clickable:hover {
  opacity: 0.5;
}

.info {
  /* Above any sprite overspill. */
  position: relative;
  z-index: 1;
  display: flex;
  flex: none;
  flex-direction: column;
  align-items: center;
  width: 100%;
  min-width: 0;
  margin-top: 0.1rem;
  line-height: 1.25;
}

.name {
  max-width: 100%;
  overflow: hidden;
  font-weight: 600;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.slot-types {
  justify-content: center;
  width: 100%;
  margin-top: 0.15rem;
}
</style>
