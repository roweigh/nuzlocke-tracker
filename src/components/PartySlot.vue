<script setup lang="ts">
import { computed } from 'vue'
import { formatSlug } from '@/api/pokeapi'
import { usePokemonTypes } from '@/composables/usePokemonTypes'
import type { PlayerPokemon } from '@/stores/encounters'
import PokemonSprite from './PokemonSprite.vue'
import TypeChips from './TypeChips.vue'
import { mdiAlert, mdiPokeball } from '@mdi/js'

const props = defineProps<{
  pokemon: PlayerPokemon | null
  /** The pair's shared nickname. */
  nickname?: string
  /**
   * Set when this Pokémon breaks the dupe-type clause: the shared primary type and one line per
   * party Pokémon with it ("Player, Nickname (Species)").
   */
  clash?: { type: string; lines: string[] } | null
}>()

const tooltip = computed(() =>
  props.nickname ? `${props.nickname} (${species.value})` : species.value,
)

/** Badge tooltip, e.g. "Duplicate Type: Water\nRoy, Fishy (Basculin)\nSam, Basculin". */
const clashText = computed(() =>
  props.clash
    ? [`Duplicate Type: ${formatSlug(props.clash.type)}`, ...props.clash.lines].join('\n')
    : '',
)

const species = computed(() => (props.pokemon ? formatSlug(props.pokemon.species) : ''))
/** Nickname if set, otherwise the species (shown once). */
const name = computed(() => props.nickname || species.value)

// Types are a nice-to-have; they're left out if PokéAPI is unavailable.
const { types } = usePokemonTypes(() => props.pokemon?.speciesId)
</script>

<template>
  <div v-if="pokemon" class="slot filled" :title="tooltip">
    <span v-if="clash" class="dupe-badge" role="img" :aria-label="clashText" :title="clashText">
      <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        <path :d="mdiAlert" fill="currentColor" />
      </svg>
    </span>
    <div class="sprite">
      <PokemonSprite class="sprite-fill" :id="pokemon.speciesId" :shiny="pokemon.shiny" />
    </div>
    <div class="info">
      <span class="name">{{ name }}</span>
      <TypeChips v-if="types.length" class="slot-types" :types :clash-type="clash?.type" />
    </div>
  </div>
  <div v-else class="slot empty">
    <div class="sprite">
      <svg class="pokeball" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        <path :d="mdiPokeball" fill="currentColor" />
      </svg>
    </div>
    <span class="sr-only">Empty</span>
  </div>
</template>

<style scoped>
/* Every slot (filled or empty) fills the box its parent gives it, content centred. */
.slot {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 0.25rem;
  height: 100%;
  padding: 0.4rem;
  /* No card: sprites and text sit directly on the strip's background. */
  position: relative;
  text-align: center;
}

/* Dupe-type clause: warning triangle (MDI `mdiAlert`) in the top-right corner. */
.dupe-badge {
  position: absolute;
  z-index: 1;
  top: 0.25rem;
  right: 0.25rem;
  width: 1.25rem;
  height: 1.25rem;
  color: hsl(38, 95%, 50%);
  filter: drop-shadow(0 0 1px rgb(0 0 0 / 0.8));
  cursor: help;
}

.dupe-badge svg {
  display: block;
  width: 100%;
  height: 100%;
}

/* The sprite takes all the space the text doesn't need. */
.sprite {
  position: relative;
  flex: 1 1 auto;
  width: 100%;
  min-height: 0;
}

.sprite-fill {
  position: absolute;
  inset: 0;
}

/* Empty slot: a faint flat Poké Ball, smaller than a sprite so it reads as a placeholder. */
.empty {
  color: var(--color-text);
}

/* Poké Ball icon: Material Design Icons `mdiPokeball` (Apache-2.0). */
.empty .sprite svg {
  position: absolute;
  inset: 20%;
  width: 60%;
  height: 60%;
  opacity: 0.25;
}

.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}

.info {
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
