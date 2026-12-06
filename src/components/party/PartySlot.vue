<script setup lang="ts">
import { computed } from 'vue'
import { mdiPokeball } from '@mdi/js'

import { formatSlug } from '@/api/pokeapi'
import { usePokemonTypes } from '@/composables/usePokemonTypes'
import type { PlayerPokemon } from '@/stores/encounters'

import BaseIcon from '../base/BaseIcon.vue'
import PokemonSprite, { type Clash } from '../PokemonSprite.vue'
import TypeChips from '../TypeChips.vue'

const props = defineProps<{
  pokemon: PlayerPokemon | null
  /** The pair's shared nickname. */
  nickname?: string
  /** Set when this Pokémon breaks the dupe-type clause. */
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
  <div class="slot" :class="pokemon ? 'filled' : 'empty'" :title="tooltip">
    <div class="sprite" :class="{ clickable: !readonly }" @click="handleClick">
      <PokemonSprite
        v-if="pokemon"
        class="sprite-fill"
        :id="pokemon.speciesId"
        :shiny="pokemon.shiny"
        :clash="clash"
        :tip-side="tipSide"
      />
      <BaseIcon v-else :icon="mdiPokeball" />
    </div>

    <div v-if="pokemon" class="info">
      <span class="name">{{ name }}</span>
      <TypeChips v-if="types.length" class="slot-types" :types :clash-type="clash?.type" />
    </div>
  </div>
</template>

<style scoped>
/* Every slot (filled or empty) fills the box its parent gives it, content centred. */
.slot {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 0.1rem;
  height: 100%;
  /* Breathing room between stacked Pokémon; none at the sides, so sprites stay big. */
  padding: 0.35rem 0;
  /* No card: sprites and text sit directly on the strip's background. */
  position: relative;
  text-align: center;
}

/* The sprite takes all the space the text doesn't need. */
.sprite {
  position: relative;
  display: flex;
  justify-content: center;
  flex: 1 1 auto;
  width: 100%;
  min-height: 0;
}

/* Sprites are 96×96 canvases with a wide transparent margin, so the image box bleeds past the
   sprite area to draw the Pokémon itself larger. Tune with --sprite-bleed.
   It's a centred square like the image, so badges sit at the image's corner. Centred by the
   parent's flex: a transform here would break the tooltip's fixed position.
   (`.sprite >` outranks PokemonSprite's own root rule, which would otherwise keep it
   position: relative and shift it up-left instead of growing it.) */
.sprite > .sprite-fill {
  --bleed: var(--sprite-bleed, 18%);
  position: absolute;
  top: calc(-1 * var(--bleed));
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

/* The sprite (or empty-slot Poké Ball) is the click target. On hover it brightens only:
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

.sprite.clickable:hover :deep(img) {
  filter: brightness(1.2) saturate(1.4);
}

.sprite.clickable:hover > svg {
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
