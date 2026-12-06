<script setup lang="ts">
import { computed, ref, useId } from 'vue'
import { mdiAlert, mdiPokeball } from '@mdi/js'

import { formatSlug } from '@/api/pokeapi'
import { useFixedPopup } from '@/composables/useFixedPopup'
import { usePokemonTypes } from '@/composables/usePokemonTypes'
import type { PlayerPokemon } from '@/stores/encounters'

import PokemonSprite from '../PokemonSprite.vue'
import TypeChips from '../TypeChips.vue'

/** A dupe-type clash: the shared primary type and the *other* party Pokémon that have it. */
export interface Clash {
  type: string
  others: { player: string; nickname?: string; species: string }[]
}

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
const activate = () => {
  if (!props.readonly) emit('activate')
}

const tooltip = computed(() =>
  props.nickname ? `${props.nickname} (${species.value})` : species.value,
)

// --- Dupe-type tooltip (custom, floating beside the badge) ------------------------------------
const tipId = useId()
const badge = ref<HTMLElement | null>(null)
const showTip = ref(false)
const { style: tipStyle } = useFixedPopup(badge, showTip, () => props.tipSide ?? 'right')
const clashTypes = computed(() => (props.clash ? [{ name: props.clash.type, id: 0 }] : []))

const species = computed(() => (props.pokemon ? formatSlug(props.pokemon.species) : ''))
/** Nickname if set, otherwise the species (shown once). */
const name = computed(() => props.nickname || species.value)

// Types are a nice-to-have; they're left out if PokéAPI is unavailable.
const { types } = usePokemonTypes(() => props.pokemon?.speciesId)
</script>

<template>
  <div v-if="pokemon" class="slot filled" :title="tooltip">
    <button
      v-if="clash"
      ref="badge"
      type="button"
      class="dupe-badge"
      title=""
      :aria-label="`Duplicate type: ${formatSlug(clash.type)}`"
      :aria-describedby="showTip ? tipId : undefined"
      @mouseenter="showTip = true"
      @mouseleave="showTip = false"
      @focus="showTip = true"
      @blur="showTip = false"
      @keydown.esc="showTip = false"
    >
      <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        <path :d="mdiAlert" fill="currentColor" />
      </svg>
    </button>

    <div v-if="clash && showTip" :id="tipId" role="tooltip" class="clash-tip" :style="tipStyle">
      <div class="tip-head">
        <svg class="tip-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <path :d="mdiAlert" fill="currentColor" />
        </svg>
        <span class="tip-title">Duplicate type</span>
        <TypeChips :types="clashTypes" />
      </div>
      <p class="tip-sub">Also in the party:</p>
      <ul class="tip-list" :class="{ 'no-player': clash.others.every((o) => !o.player) }">
        <li v-for="(o, i) in clash.others" :key="i">
          <span v-if="o.player" class="tip-player">{{ o.player }}</span>
          <span class="tip-mon">
            <strong>{{ o.nickname || o.species }}</strong>
            <span v-if="o.nickname" class="tip-species">({{ o.species }})</span>
          </span>
        </li>
      </ul>
    </div>

    <div
      class="sprite"
      :class="{ clickable: !readonly }"
      :role="readonly ? undefined : 'button'"
      :tabindex="readonly ? undefined : 0"
      :aria-label="readonly ? undefined : `Move ${name} to the box`"
      @click="activate"
      @keydown.enter.prevent="activate"
      @keydown.space.prevent="activate"
    >
      <PokemonSprite class="sprite-fill" :id="pokemon.speciesId" :shiny="pokemon.shiny" />
    </div>

    <div class="info">
      <span class="name">{{ name }}</span>
      <TypeChips v-if="types.length" class="slot-types" :types :clash-type="clash?.type" />
    </div>
  </div>

  <div v-else class="slot empty">
    <div
      class="sprite"
      :class="{ clickable: !readonly }"
      :role="readonly ? undefined : 'button'"
      :tabindex="readonly ? undefined : 0"
      :aria-label="readonly ? undefined : 'Add a Pokémon from the box'"
      :title="readonly ? undefined : 'Add from the box'"
      @click="activate"
      @keydown.enter.prevent="activate"
      @keydown.space.prevent="activate"
    >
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
  gap: 0.1rem;
  height: 100%;
  /* Breathing room between stacked Pokémon; none at the sides, so sprites stay big. */
  padding: 0.35rem 0;
  /* No card: sprites and text sit directly on the strip's background. */
  position: relative;
  text-align: center;
}

/* The sprite (or empty-slot Poké Ball) is the click target. On hover/focus it brightens only:
   the artwork itself gets brighter and more vivid, with no glow, box or background. */
.sprite.clickable {
  border-radius: 8px;
  cursor: pointer;
}

.sprite.clickable :deep(img),
.sprite.clickable svg {
  transition:
    filter 0.12s ease,
    opacity 0.12s ease;
}

.sprite.clickable:hover :deep(img),
.sprite.clickable:focus-visible :deep(img) {
  filter: brightness(1.2) saturate(1.4);
}

.empty .sprite.clickable:hover svg,
.empty .sprite.clickable:focus-visible svg {
  opacity: 0.5;
}

/* Keyboard focus still gets a visible ring. */
.sprite.clickable:focus-visible {
  outline: 2px solid hsla(160, 100%, 37%, 1);
  outline-offset: -2px;
}

/* Dupe-type clause: warning triangle (MDI `mdiAlert`) in the top-right corner. */
.dupe-badge {
  position: absolute;
  z-index: 1;
  top: 0.25rem;
  right: 0.25rem;
  width: 1.25rem;
  height: 1.25rem;
  padding: 0;
  border: 0;
  background: none;
  color: hsl(38, 95%, 50%);
  filter: drop-shadow(0 0 1px rgb(0 0 0 / 0.8));
  cursor: help;
}

.dupe-badge:focus-visible {
  outline: 2px solid currentColor;
  outline-offset: 1px;
  border-radius: 3px;
}

/* Custom tooltip card; position comes from useFixedPopup (fixed, beside the badge). */
.clash-tip {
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

.tip-head {
  display: flex;
  align-items: center;
  gap: 0.4rem;
  padding-bottom: 0.4rem;
  border-bottom: 1px solid var(--color-border);
}

.tip-icon {
  flex: none;
  width: 1rem;
  height: 1rem;
  color: hsl(38, 95%, 50%);
}

.tip-title {
  font-weight: 700;
}

.tip-sub {
  margin: 0.4rem 0 0.25rem;
  font-size: 0.75rem;
  opacity: 0.7;
}

.tip-list {
  display: grid;
  grid-template-columns: auto 1fr;
  gap: 0.2rem 0.75rem;
  margin: 0;
  padding: 0;
  list-style: none;
}

/* Single-player run: just the names, one column. */
.tip-list.no-player {
  grid-template-columns: 1fr;
}

.tip-list li {
  display: contents;
}

.tip-player {
  font-size: 0.8rem;
  opacity: 0.65;
}

.tip-species {
  margin-left: 0.25rem;
  opacity: 0.65;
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
