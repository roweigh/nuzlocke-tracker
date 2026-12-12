<script setup lang="ts">
import { formatSlug, iconUrl } from '@/api/pokeapi'
import type { Player } from '@/stores/settings'
import type { Encounter, PairMember } from '@/stores/encounters'
import { fullName, locationName, pokemonName } from '@/utils/names'

/**
 * A tightly packed grid of soul-link pairs, like a PC box: each pair shows both Pokémon as menu
 * icons (`player`'s first) with the name below. With `selected`, the pairs are buttons that emit
 * `toggle`; without it they're just shown, with the location in the tooltip.
 */
const props = defineProps<{
  members: PairMember[]
  /** Whose Pokémon is shown first in each pair. */
  player: Player
  /** Accessible name of the list. */
  listLabel: string
  /** Selected pairs' slugs; makes the pairs selectable. */
  selected?: string[]
  /** Pairs that can't be selected right now. */
  isDisabled?: (slug: string) => boolean
  /** Tooltip on a disabled pair. */
  disabledTitle?: string
  /** Fallen pairs: the icons are greyed out. */
  dead?: boolean
  /** As many pairs per row as fit, instead of the PC box's fixed 6×6. */
  free?: boolean
}>()

const emit = defineEmits<{
  toggle: [slug: string]
}>()

/** Both Pokémon of a pair, this player's first. */
function ordered(e: Encounter) {
  const other = props.player === 0 ? 1 : 0
  return [e.players[props.player], e.players[other]].filter((p) => !!p)
}

function label(e: Encounter) {
  const species = e.players
    .filter((p) => !!p)
    .map((p) => formatSlug(p!.species))
    .join(' / ')
  return fullName(species, e.nickname)
}

const isSelected = (slug: string) => !!props.selected?.includes(slug)
const disabled = (slug: string) =>
  !!props.selected && !isSelected(slug) && !!props.isDisabled?.(slug)
</script>

<template>
  <ul class="box" :class="{ dead, free }" :aria-label="listLabel">
    <li v-for="m in members" :key="m.slug">
      <component
        :is="selected ? 'button' : 'div'"
        v-bind="
          selected
            ? {
                type: 'button',
                'aria-pressed': isSelected(m.slug),
                'aria-label': `Select ${label(m.encounter)}`,
                disabled: disabled(m.slug),
              }
            : {}
        "
        class="pair"
        :class="{ selected: isSelected(m.slug), static: !selected }"
        :title="
          disabled(m.slug) && disabledTitle
            ? disabledTitle
            : selected
              ? label(m.encounter)
              : `${label(m.encounter)} · ${locationName(m.slug)}`
        "
        @click="selected && emit('toggle', m.slug)"
      >
        <span class="icons">
          <img
            v-for="(p, i) in ordered(m.encounter)"
            :key="i"
            :src="iconUrl(p!.speciesId)"
            width="40"
            height="30"
            alt=""
            class="pixelated"
            :class="{ partner: i > 0 }"
          />
        </span>
        <span class="name">{{
          pokemonName(ordered(m.encounter)[0]!.species, m.encounter.nickname)
        }}</span>
      </component>
    </li>
  </ul>
</template>

<style scoped>
/* A tightly packed 6×6 grid of pairs, like a PC box. Always 6 rows tall; more than 36 pairs add
   rows (and a dialog scrolls). */
.box {
  /* Size of the menu icons (1 = native 40×30). Everything icon-related below follows it. */
  --icon-scale: 1.5;
  /* Size of the selected-pair circle relative to the icons (1 = 2rem at icon scale 1). */
  --circle-scale: 1;
  display: grid;
  /* Each row fits the icons and the name. */
  --row: calc(30px * var(--icon-scale) + 1.1rem);
  grid-template-columns: repeat(6, minmax(0, 1fr));
  grid-template-rows: repeat(6, var(--row));
  grid-auto-rows: var(--row);
  gap: 0;
  margin: 0;
  padding: 0;
  list-style: none;
}

/* Small screens: smaller icons, so six still fit across. */
@media (max-width: 40rem) {
  .box:not(.free) {
    --icon-scale: 0.75;
  }
}

/* Free layout: as many pairs per row as fit, only as many rows as needed. */
.box.free {
  grid-template-columns: repeat(auto-fill, minmax(calc(60px * var(--icon-scale)), 1fr));
  grid-template-rows: none;
}

.pair {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0;
  width: 100%;
  padding: 0.1rem;
  /* No tile: just the icons and name. */
  border: 0;
  border-radius: 6px;
  background: none;
  color: var(--color-text);
  font: inherit;
  cursor: pointer;
}

.pair.static {
  cursor: default;
}

/* Keyboard focus still gets a visible ring. */
.pair:focus-visible {
  outline: 2px solid var(--color-accent);
  outline-offset: -2px;
}

/* Both icons sit on a shared bottom line. */
.icons {
  position: relative;
  isolation: isolate;
  display: flex;
  align-items: flex-end;
  justify-content: center;
}

.icons img {
  width: calc(40px * var(--icon-scale));
  height: calc(30px * var(--icon-scale));
  transition: filter 0.12s ease;
}

/* Fallen: greyed out, like dead Pokémon elsewhere. */
.dead .icons img {
  filter: grayscale(1);
}

/* Selected: a small neutral circle underlaid behind the icons. */
.pair.selected .icons::before {
  content: '';
  position: absolute;
  z-index: -1;
  top: 50%;
  left: 50%;
  width: calc(2rem * var(--icon-scale) * var(--circle-scale));
  height: calc(2rem * var(--icon-scale) * var(--circle-scale));
  border-radius: 50%;
  background: color-mix(in srgb, var(--color-text) 18%, transparent);
  transform: translate(-50%, -50%);
}

/* Can't be selected right now (e.g. no free party slots). */
.pair:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

/* Hover/focus brightens the icons only (same as the party slots). */
button.pair:not(:disabled):hover img,
button.pair:focus-visible img {
  filter: brightness(1.2) saturate(1.2);
}

/* The soul-linked partner (other player's Pokémon) is a little smaller and fainter, tucked
   against the main icon (the icons have transparent padding). */
.icons img.partner {
  width: calc(30px * var(--icon-scale));
  height: calc(22px * var(--icon-scale));
  margin-left: calc(-10px * var(--icon-scale));
  opacity: 0.6;
}

.name {
  max-width: 100%;
  overflow: hidden;
  font-size: var(--text-xs);
  font-weight: 600;
  line-height: 1.1;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
