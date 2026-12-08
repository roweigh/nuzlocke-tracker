<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { mdiAlert, mdiShimmer } from '@mdi/js'
import { iconUrl, spriteUrl } from '@/api/pokeapi'
import BaseIcon from './base/BaseIcon.vue'
import BaseTooltip from './base/BaseTooltip.vue'
import TypeChips from './TypeChips.vue'

/** A dupe-type clash: the shared primary type and the *other* party Pokémon that have it. */
export interface Clash {
  type: string
  others: { player: string; nickname?: string; species: string }[]
}

/**
 * A Pokémon's sprite. Shiny Pokémon use the shiny sprite; if there isn't one, the normal sprite is
 * shown with a shiny marker instead. Fills its container.
 */
const props = defineProps<{
  id: number
  shiny?: boolean
  /** The small menu icon (40×30) instead. There are no shiny ones: leave `shiny` off. */
  menu?: boolean
  /** Intrinsic size hint for the img (layout comes from the container). */
  size?: number
  /** Don't show the fallback shiny mark (the caller shows its own shiny indicator). */
  hideMark?: boolean
  /** Dead (fainted) Pokémon are shown in grayscale. */
  dead?: boolean
  /** Set when this Pokémon breaks the dupe-type clause: shows a warning badge with a tooltip. */
  clash?: Clash | null
  /** Which side of the badge the clash tooltip opens on. */
  tipSide?: 'left' | 'right'
}>()

const shinyMissing = ref(false)
watch(
  () => [props.id, props.shiny],
  () => {
    shinyMissing.value = false
  },
)

const clashTypes = computed(() => (props.clash ? [{ name: props.clash.type, id: 0 }] : []))

const src = computed(() =>
  props.menu ? iconUrl(props.id) : spriteUrl(props.id, props.shiny && !shinyMissing.value),
)

function onError() {
  if (props.shiny && !shinyMissing.value) shinyMissing.value = true
}
</script>

<template>
  <span class="pokemon-sprite" :class="{ dead }">
    <img
      :src="src"
      alt=""
      :width="menu ? 40 : (size ?? 96)"
      :height="menu ? 30 : (size ?? 96)"
      @error="onError"
    />
    <span
      v-if="shiny && shinyMissing && !hideMark"
      class="badge shiny-mark"
      title="Shiny"
      role="img"
      aria-label="Shiny"
    >
      <BaseIcon :icon="mdiShimmer" />
    </span>

    <BaseTooltip v-if="clash" :side="tipSide">
      <template #trigger="{ trigger }">
        <BaseIcon class="badge dupe-badge" v-bind="trigger" :icon="mdiAlert" @click.stop />
      </template>

      <div class="tip-head">
        <BaseIcon class="tip-icon" :icon="mdiAlert" />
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
    </BaseTooltip>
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

/* Icon in the sprite's top-right corner. */
.badge {
  position: absolute;
  z-index: 1;
  top: 4%;
  right: 4%;
  width: auto;
  height: max(0.9rem, 22%);
  aspect-ratio: 1;
  filter: drop-shadow(0 0 1px rgb(0 0 0 / 0.8));
}

/* Shown when a shiny Pokémon has no shiny sprite. */
.shiny-mark {
  color: hsl(45, 100%, 50%);
}

.shiny-mark svg {
  display: block;
  width: 100%;
  height: 100%;
}

/* Dupe-type clause: warning triangle (MDI `mdiAlert`). */
.dupe-badge {
  color: hsl(38, 95%, 50%);
  cursor: help;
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
  font-weight: 600;
}

.tip-sub {
  margin: 0.4rem 0 0.25rem;
  font-size: var(--text-xs);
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
  font-size: var(--text-xs);
  opacity: 0.65;
}

.tip-species {
  margin-left: 0.25rem;
  opacity: 0.65;
}
</style>
