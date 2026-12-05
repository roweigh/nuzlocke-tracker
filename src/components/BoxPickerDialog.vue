<script setup lang="ts">
import { computed, onMounted, ref, useId } from 'vue'
import { formatSlug, iconUrl } from '@/api/pokeapi'
import { PARTY_LIMIT, useEncountersStore, type Encounter } from '@/stores/encounters'
import { useSettingsStore } from '@/stores/settings'

/**
 * Picks boxed soul-link pairs to add to the party. Each pair shows both Pokémon as menu icons
 * (this player's first). Click to select several (up to the free party slots), then confirm:
 * emits `add` with the selected pairs' location slugs, in the order they were picked.
 */
const props = defineProps<{
  /** The strip's player: their Pokémon is shown first in each pair. */
  player: 0 | 1
}>()

const emit = defineEmits<{
  add: [slugs: string[]]
  close: []
}>()

const store = useEncountersStore()
const settings = useSettingsStore()
const dialog = ref<HTMLDialogElement | null>(null)
const uid = useId()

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
  return e.nickname ? `${e.nickname} (${species})` : species
}

// --- Selection --------------------------------------------------------------------------------
/** Selected pairs' slugs, in click order. */
const selected = ref<string[]>([])
/** Free party slots. */
const room = computed(() => PARTY_LIMIT - store.partyCount)
const full = computed(() => selected.value.length >= room.value)

const isSelected = (slug: string) => selected.value.includes(slug)

function toggle(slug: string) {
  if (isSelected(slug)) selected.value = selected.value.filter((s) => s !== slug)
  else if (!full.value) selected.value = [...selected.value, slug]
}

const confirmLabel = computed(() =>
  selected.value.length > 1 ? `Add ${selected.value.length} to party` : 'Add to party',
)

function confirm() {
  if (selected.value.length) emit('add', [...selected.value])
}

onMounted(() => dialog.value?.showModal())
</script>

<template>
  <dialog ref="dialog" class="dialog" :aria-labelledby="`${uid}-title`" @close="emit('close')">
    <div class="body">
      <h3 :id="`${uid}-title`">Add to {{ settings.displayName(player) }}'s party</h3>

      <p v-if="!store.boxMembers.length" class="empty">No Pokémon in the box.</p>
      <ul v-else class="box" aria-label="Boxed Pokémon">
        <li v-for="m in store.boxMembers" :key="m.slug">
          <button
            type="button"
            class="pair"
            :class="{ selected: isSelected(m.slug) }"
            :aria-pressed="isSelected(m.slug)"
            :disabled="full && !isSelected(m.slug)"
            :title="full && !isSelected(m.slug) ? 'Party is full' : label(m.encounter)"
            :aria-label="`Select ${label(m.encounter)}`"
            @click="toggle(m.slug)"
          >
            <span class="icons">
              <img
                v-for="(p, i) in ordered(m.encounter)"
                :key="i"
                :src="iconUrl(p!.speciesId)"
                alt=""
                width="40"
                height="30"
                :class="{ partner: i > 0 }"
              />
            </span>
            <span class="name">{{
              m.encounter.nickname || formatSlug(ordered(m.encounter)[0]!.species)
            }}</span>
          </button>
        </li>
      </ul>

      <div class="actions">
        <span v-if="store.boxMembers.length" class="count" aria-live="polite">
          {{ selected.length }} selected · {{ room }} free {{ room === 1 ? 'slot' : 'slots' }}
        </span>
        <button type="button" class="cancel" @click="emit('close')">Cancel</button>
        <button
          v-if="store.boxMembers.length"
          type="button"
          class="confirm"
          :disabled="!selected.length"
          @click="confirm"
        >
          {{ confirmLabel }}
        </button>
      </div>
    </div>
  </dialog>
</template>

<style scoped>
.dialog {
  /* Size of the menu icons (1 = native 40×30). Everything icon-related below follows it. */
  --icon-scale: 1.5;
  /* Size of the selected-pair circle relative to the icons (1 = 2rem at icon scale 1). */
  --circle-scale: 1;
  width: min(28rem, calc(100vw - 2rem));
  max-height: calc(100dvh - 2rem);
  margin: auto; /* base.css resets margin to 0, which would undo the browser's centering */
  overflow-y: auto;
  padding: 0;
  border: 1px solid var(--color-border);
  border-radius: 10px;
  background: var(--color-background);
  color: var(--color-text);
}

.dialog::backdrop {
  background: rgb(0 0 0 / 0.5);
}

.body {
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
  padding: 0.9rem;
}

h3 {
  font-size: 1.1rem;
  font-weight: 600;
}

.empty {
  opacity: 0.7;
}

/* A tightly packed grid of boxed pairs, like a PC box. */
.box {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(calc(4rem * var(--icon-scale)), 1fr));
  gap: 0;
  margin: 0;
  padding: 0;
  list-style: none;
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

/* Keyboard focus still gets a visible ring. */
.pair:focus-visible {
  outline: 2px solid hsla(160, 100%, 37%, 1);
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
  image-rendering: pixelated;
  transition: filter 0.12s ease;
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

/* Can't select more than the free party slots. */
.pair:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

/* Hover/focus brightens the icons only (same as the party slots). */
.pair:not(:disabled):hover img,
.pair:focus-visible img {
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
  font-size: 0.75rem;
  font-weight: 600;
  line-height: 1.1;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.actions {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 0.5rem;
}

.count {
  margin-right: auto;
  font-size: 0.8rem;
  opacity: 0.7;
  font-variant-numeric: tabular-nums;
}

.cancel,
.confirm {
  padding: 0.4rem 0.9rem;
  border: 1px solid var(--color-border);
  border-radius: 6px;
  background: var(--color-background-soft);
  color: var(--color-text);
  font: inherit;
  cursor: pointer;
}
.confirm {
  border-color: transparent;
  background: hsla(160, 100%, 30%, 1);
  color: #fff;
}

.confirm:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}
</style>
