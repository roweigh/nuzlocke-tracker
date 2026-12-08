<script setup lang="ts">
import { nextTick, ref } from 'vue'
import { mdiSkull, mdiStarFourPoints } from '@mdi/js'
import { formatSlug } from '@/api/pokeapi'
import { usePokemonTypes } from '@/composables/usePokemonTypes'
import type { PlayerPokemon } from '@/stores/encounters'
import BaseIcon from '../base/BaseIcon.vue'
import PokemonSprite from '../PokemonSprite.vue'
import TypeChips from '../TypeChips.vue'

/** One side of the expanded location row: a big sprite (click to edit) and its details. */
const props = defineProps<{
  pokemon: PlayerPokemon | null
  /** The pair's nickname (click to edit). */
  nickname?: string
  /** Display name of the player this side belongs to. */
  player: string
  side: 0 | 1
  /** Fainted: grayscale sprite. */
  dead?: boolean
  /** Soul link: this is the one that actually fainted (skull badge). */
  culprit?: boolean
  /** Viewing only (a guest): the sprite and nickname can't be edited. */
  readonly?: boolean
}>()

const emit = defineEmits<{ edit: []; rename: [nickname: string | undefined] }>()

const { types, loading } = usePokemonTypes(() => props.pokemon?.speciesId)

// --- Inline nickname editing --------------------------------------------------------------------
const editing = ref(false)
const draft = ref('')
const input = ref<HTMLInputElement | null>(null)

async function startRename() {
  draft.value = props.nickname ?? ''
  editing.value = true
  await nextTick()
  input.value?.focus()
  input.value?.select()
}

function commitRename() {
  if (!editing.value) return // already committed/cancelled (blur after Enter/Escape)
  editing.value = false
  const nickname = draft.value.trim() || undefined
  if (nickname !== props.nickname) emit('rename', nickname)
}
</script>

<template>
  <component
    :is="readonly ? 'div' : 'button'"
    :type="readonly ? undefined : 'button'"
    class="mon-sprite"
    :class="[`side-${side}`, { readonly }]"
    :aria-label="readonly ? undefined : `Edit ${player}'s Pokémon`"
    :title="readonly ? undefined : 'Edit Pokémon'"
    @click="readonly || emit('edit')"
  >
    <PokemonSprite
      v-if="pokemon"
      :id="pokemon.speciesId"
      :shiny="pokemon.shiny"
      :dead="dead"
      hide-mark
    />
    <span v-else class="no-mon" aria-hidden="true">—</span>
    <span
      v-if="pokemon && culprit"
      class="culprit-overlay"
      title="Fainted in battle"
      role="img"
      aria-label="Fainted in battle"
    >
      <BaseIcon :icon="mdiSkull" />
    </span>
    <span v-if="pokemon?.shiny" class="shiny-star" title="Shiny" role="img" aria-label="Shiny">
      <BaseIcon :icon="mdiStarFourPoints" />
    </span>
  </component>

  <div class="mon-info" :class="`side-${side}`" :data-player="side">
    <template v-if="pokemon">
      <input
        v-if="editing"
        ref="input"
        v-model="draft"
        class="nickname-input"
        name="nickname"
        maxlength="12"
        autocomplete="off"
        aria-label="Nickname"
        @keydown.enter.prevent.stop="commitRename"
        @keydown.esc.prevent.stop="editing = false"
        @blur="commitRename"
      />
      <component
        :is="readonly ? 'span' : 'button'"
        v-else
        :type="readonly ? undefined : 'button'"
        class="nickname"
        :class="{ readonly, placeholder: !nickname }"
        :title="readonly ? undefined : 'Click to edit nickname'"
        :aria-label="readonly ? undefined : `Edit nickname: ${nickname ?? 'none'}`"
        @click="readonly || startRename()"
      >
        {{ nickname || 'No nickname' }}
      </component>
    </template>
    <span class="species" :class="{ placeholder: !pokemon }">
      {{ pokemon ? formatSlug(pokemon.species) : 'No Pokémon' }}
    </span>
    <template v-if="pokemon">
      <TypeChips v-if="types.length" class="mon-types" :types />
      <span v-else class="mon-types placeholder">{{
        loading ? 'Loading type…' : 'Type unknown'
      }}</span>
      <span class="level" :class="{ placeholder: !pokemon.level }">
        {{ pokemon.level ? `Lv ${pokemon.level}` : 'No level' }}
      </span>
      <span class="nature" :class="{ placeholder: !pokemon.nature }">
        {{ pokemon.nature || 'No nature' }}
      </span>
    </template>
  </div>
</template>

<style scoped>
.mon-sprite.side-0 {
  grid-area: s0;
}
.mon-info.side-0 {
  grid-area: i0;
}
.mon-info.side-1 {
  grid-area: i1;
}
.mon-sprite.side-1 {
  grid-area: s1;
}

/* Big sprite; clicking it opens the Pokémon editor. */
.mon-sprite {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 144px;
  height: 144px;
  padding: 0;
  border: 1px solid transparent;
  border-radius: 10px;
  background: transparent;
  color: var(--color-text);
  cursor: pointer;
}

.mon-sprite {
  position: relative;
}

/* Shiny Pokémon: yellow four-point star (MDI `mdiStarFourPoints`) in the sprite's top-right. */
.shiny-star {
  position: absolute;
  top: 0.35rem;
  right: 0.35rem;
  width: 1.4rem;
  height: 1.4rem;
  color: hsl(48, 100%, 50%);
  filter: drop-shadow(0 0 1px rgb(0 0 0 / 0.8));
}

/* The Pokémon that actually fainted: a translucent red skull laid over its sprite (clicks pass
   through to the sprite button). */
.culprit-overlay {
  position: absolute;
  inset: 22%;
  color: hsl(0, 65%, 48%);
  opacity: var(--culprit-opacity);
  filter: drop-shadow(0 0 2px rgb(0 0 0 / 0.35));
  pointer-events: none;
}

.culprit-overlay svg,
.shiny-star svg {
  display: block;
  width: 100%;
  height: 100%;
}

.mon-sprite:not(.readonly):hover {
  border-color: var(--color-border);
  background: var(--color-background-mute);
}

.mon-sprite.readonly {
  cursor: default;
}

.mon-sprite:focus-visible {
  outline: 2px solid hsla(160, 100%, 37%, 1);
  outline-offset: 2px;
}

.no-mon {
  font-size: 2rem;
  opacity: 0.4;
}

.mon-info {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 0.15rem;
  min-width: 0;
  line-height: 1.35;
}

/* Player 2's info hugs its sprite on the right, mirroring player 1. */
.mon-info.side-1 {
  align-items: flex-end;
  text-align: right;
}

/* Inline-editable nickname: plain text until clicked. */
.nickname {
  max-width: 100%;
  overflow: hidden;
  padding: 0.15rem 0;
  border: 0;
  border-bottom: 1px dotted transparent;
  border-radius: 0;
  background: none;
  color: var(--color-text);
  font: inherit;
  font-size: var(--text-lg);
  font-weight: 600;
  text-overflow: ellipsis;
  white-space: nowrap;
  cursor: text;
}

.nickname.readonly {
  cursor: default;
}

.nickname:not(.readonly):hover,
.nickname:focus-visible {
  border-bottom-color: currentColor;
}

.nickname-input {
  width: 10rem;
  max-width: 100%;
  padding: 0.15rem 0.4rem;
  border: 1px solid var(--color-border);
  border-radius: 6px;
  background: var(--color-background);
  color: var(--color-text);
  font: inherit;
  font-size: var(--text-lg);
  font-weight: 600;
}

.mon-info.side-1 .nickname-input {
  text-align: right;
}

.species {
  font-weight: 600;
}

.mon-types {
  margin-block: 0.1rem;
}

.mon-info.side-1 .mon-types {
  justify-content: flex-end;
}

.level,
.nature,
span.mon-types {
  font-size: var(--text-sm);
  opacity: 0.75;
}

.placeholder {
  font-style: italic;
  font-weight: 400;
  opacity: 0.5;
}

@media (max-width: 560px) {
  .mon-sprite.side-1 {
    justify-self: end;
  }

  .mon-sprite {
    width: 96px;
    height: 96px;
  }
}
</style>
