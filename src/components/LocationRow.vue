<script setup lang="ts">
import { computed, ref, useId } from 'vue'
import { formatSlug, spriteUrl } from '@/api/pokeapi'
import { PARTY_LIMIT, placementOf, useEncountersStore, type Encounter } from '@/stores/encounters'
import { useSettingsStore } from '@/stores/settings'
import EncounterDialog from './EncounterDialog.vue'

const props = defineProps<{
  index: number
  name: string
  /** PokéAPI location slug; key for the saved encounter. */
  slug: string
}>()

const STATUS_LABELS = { caught: 'Caught', fainted: 'Fainted', missed: 'Missed' } as const
const PLACEMENT_LABELS = { party: 'Party', box: 'Box' } as const

const store = useEncountersStore()
const settings = useSettingsStore()
const encounter = computed(() => store.get(props.slug))
const placement = computed(() => placementOf(encounter.value))

/** Nickname if set, otherwise "Patrat / Purrloin" ("—" for a blank side). */
const summaryText = computed(() => {
  const e = encounter.value
  if (!e) return ''
  return e.nickname || e.players.map((p) => (p ? formatSlug(p.species) : '—')).join(' / ')
})

const expanded = ref(true)
const dialogOpen = ref(false)
const panelId = useId()

function onSave(e: Encounter) {
  store.save(props.slug, e)
  dialogOpen.value = false
  expanded.value = true
}
</script>

<template>
  <div class="row" :class="{ open: encounter && expanded }">
    <!-- Logged encounter: the header toggles the details panel -->
    <button
      v-if="encounter"
      type="button"
      class="header"
      :aria-expanded="expanded"
      :aria-controls="panelId"
      @click="expanded = !expanded"
    >
      <!-- <span class="index">{{ index }}</span> -->
      <span class="name">{{ name }}</span>
      <span class="summary">
        <span class="sprites">
          <template v-for="(p, i) in encounter.players" :key="i">
            <img v-if="p" :src="spriteUrl(p.speciesId)" alt="" width="32" height="32" />
            <span v-else class="no-sprite" aria-hidden="true">—</span>
          </template>
        </span>
        <span class="summary-text">{{ summaryText }}</span>
      </span>
      <span class="badge" :class="encounter.status">{{ STATUS_LABELS[encounter.status] }}</span>
      <span v-if="placement" class="badge outline" :class="placement">
        {{ PLACEMENT_LABELS[placement] }}
      </span>
      <span class="chevron" aria-hidden="true">›</span>
    </button>

    <!-- No encounter yet: not expandable, just an add button -->
    <div v-else class="header static">
      <!-- <span class="index">{{ index }}</span> -->
      <span class="name">{{ name }}</span>
      <button
        type="button"
        class="add"
        :aria-label="`Add encounter at ${name}`"
        title="Add encounter"
        @click="dialogOpen = true"
      >
        +
      </button>
    </div>

    <div v-if="encounter && expanded" :id="panelId" class="panel">
      <dl class="details">
        <dt>Nickname</dt>
        <dd>{{ encounter.nickname || '—' }}</dd>
        <dt>Status</dt>
        <dd>{{ STATUS_LABELS[encounter.status] }}</dd>
        <template v-if="placement">
          <dt>Location</dt>
          <dd>{{ PLACEMENT_LABELS[placement] }}</dd>
        </template>
      </dl>
      <div class="players">
        <section v-for="(p, i) in encounter.players" :key="i" class="player" :data-player="i">
          <h4>{{ settings.displayName(i as 0 | 1) }}</h4>
          <dl class="details">
            <dt>Pokémon</dt>
            <dd>{{ p ? formatSlug(p.species) : '—' }}</dd>
            <dt>Level</dt>
            <dd>{{ p?.level ?? '—' }}</dd>
            <dt>Nature</dt>
            <dd>{{ p?.nature || '—' }}</dd>
          </dl>
        </section>
      </div>
      <div class="actions">
        <button type="button" @click="dialogOpen = true">Edit</button>
        <button
          v-if="placement === 'party'"
          type="button"
          class="move"
          @click="store.setPlacement(slug, 'box')"
        >
          Move to box
        </button>
        <button
          v-else-if="placement === 'box'"
          type="button"
          class="move"
          :disabled="!store.partyHasRoom(slug)"
          :title="
            store.partyHasRoom(slug) ? undefined : `Party is full (${PARTY_LIMIT}/${PARTY_LIMIT})`
          "
          @click="store.setPlacement(slug, 'party')"
        >
          Move to party
        </button>
        <button type="button" class="danger" @click="store.remove(slug)">Delete</button>
      </div>
    </div>

    <EncounterDialog
      v-if="dialogOpen"
      :location-slug="slug"
      :location-name="name"
      :initial="encounter"
      @save="onSave"
      @close="dialogOpen = false"
    />
  </div>
</template>

<style scoped>
.row {
  border: 1px solid var(--color-border);
  border-radius: 8px;
  background: var(--color-background-soft);
  overflow: hidden;
}

.header {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  width: 100%;
  min-height: 2.75rem;
  padding: 0.4rem 0.9rem;
  border: 0;
  background: transparent;
  color: var(--color-text);
  font: inherit;
  text-align: left;
}

button.header {
  cursor: pointer;
}

button.header:hover {
  background: var(--color-background-mute);
}

button:focus-visible {
  outline: 2px solid hsla(160, 100%, 37%, 1);
  outline-offset: -2px;
}

.index {
  min-width: 1.75rem;
  opacity: 0.6;
  font-variant-numeric: tabular-nums;
}

.name {
  flex: 1;
  font-weight: 500;
}

.summary {
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
}

.sprites {
  display: inline-flex;
  align-items: center;
}

.sprites img {
  image-rendering: pixelated;
  margin-block: -0.4rem;
}

.no-sprite {
  width: 32px;
  text-align: center;
  opacity: 0.5;
}

.players {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(12rem, 1fr));
  gap: 0.75rem;
  margin-bottom: 0.75rem;
}

.player {
  padding: 0.5rem 0.75rem;
  border: 1px solid var(--color-border);
  border-radius: 6px;
}

.player h4 {
  font-size: 0.9rem;
  font-weight: 600;
  margin-bottom: 0.3rem;
}

.player .details {
  margin: 0;
}

.badge {
  padding: 0.1rem 0.5rem;
  border-radius: 999px;
  font-size: 0.75rem;
  font-weight: 600;
  color: #fff;
}

.badge.caught {
  background: hsl(150, 60%, 35%);
}

.badge.fainted {
  background: hsl(0, 65%, 48%);
}

.badge.missed {
  background: hsl(0, 0%, 50%);
}

/* Party / Box: outlined so it reads as secondary to the status badge. */
.badge.outline {
  background: transparent;
  border: 1px solid currentColor;
}

.badge.outline.party {
  color: hsl(150, 60%, 35%);
}

.badge.outline.box {
  color: hsl(210, 25%, 50%);
}

.chevron {
  font-size: 1.2rem;
  line-height: 1;
  transition: transform 0.15s ease;
}

.open .chevron {
  transform: rotate(90deg);
}

.add {
  width: 2rem;
  height: 2rem;
  border: 1px solid var(--color-border);
  border-radius: 50%;
  background: var(--color-background);
  color: var(--color-text);
  font-size: 1.25rem;
  line-height: 1;
  cursor: pointer;
}

.add:hover {
  background: var(--color-background-mute);
}

.panel {
  padding: 0.6rem 0.9rem 0.8rem;
  border-top: 1px solid var(--color-border);
}

.details {
  display: grid;
  grid-template-columns: max-content 1fr;
  gap: 0.2rem 1rem;
  margin: 0 0 0.75rem;
}

.details dt {
  opacity: 0.7;
}

.details dd {
  margin: 0;
}

.actions {
  display: flex;
  gap: 0.5rem;
}

.actions button {
  padding: 0.3rem 0.8rem;
  border: 1px solid var(--color-border);
  border-radius: 6px;
  background: var(--color-background);
  color: var(--color-text);
  font: inherit;
  cursor: pointer;
}

.actions button:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.actions .danger {
  color: hsl(0, 65%, 48%);
}
</style>
