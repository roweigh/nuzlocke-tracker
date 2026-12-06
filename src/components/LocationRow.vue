<script setup lang="ts">
import { computed, nextTick, ref, useId } from 'vue'
import { formatSlug } from '@/api/pokeapi'
import {
  placementOf,
  useEncountersStore,
  type Encounter,
  type Outcome,
  type PlayerPokemon,
} from '@/stores/encounters'
import { useSettingsStore } from '@/stores/settings'
import { useShareStore } from '@/stores/share'
import { mdiDelete, mdiPackageVariant, mdiPokeball, mdiSkull } from '@mdi/js'
import EncounterDialog from './EncounterDialog.vue'
import PanelMon from './PanelMon.vue'
import PokemonDialog from './PokemonDialog.vue'
import PokemonSprite from './PokemonSprite.vue'
import FaintedByDialog from './FaintedByDialog.vue'
import CulpritGifDialog from './CulpritGifDialog.vue'

const props = defineProps<{
  index: number
  name: string
  /** PokéAPI location slug; key for the saved encounter. */
  slug: string
}>()

const store = useEncountersStore()
const settings = useSettingsStore()
/** Guests (viewing a shared run signed out) can look, but not log or change anything. */
const share = useShareStore()
const encounter = computed(() => store.get(props.slug))
const placement = computed(() => placementOf(encounter.value))
/** A fainted pair is dead: both sprites are shown in grayscale. */
const dead = computed(() => encounter.value?.status === 'fainted')
/** Missed: nothing was caught, so no header sprites; the panel sprites are grayed like a death. */
const missed = computed(() => encounter.value?.status === 'missed')
const grayscale = computed(() => dead.value || missed.value)
/** Why this pair can't move to the party (full), or null. */
const partyBlock = computed(() => store.partyBlockReason(props.slug))
/** This run's Pokémon in the pair (just player 1's when not a soul link). */
const activePlayers = computed(() =>
  settings.players.map((i) => encounter.value?.players[i] ?? null),
)
/** A pair with a blank side (only possible when Missed) can't be killed or caught. */
const incomplete = computed(() => activePlayers.value.some((p) => !p))

/** Which outcome the pair is currently in (none for a Missed pair). */
const currentOutcome = computed<Outcome | undefined>(() =>
  encounter.value?.status === 'fainted' ? 'fainted' : placement.value,
)

const OUTCOMES: { outcome: Outcome; label: string; icon: string }[] = [
  { outcome: 'fainted', label: 'Kill', icon: mdiSkull },
  { outcome: 'party', label: 'Add to party', icon: mdiPokeball },
  { outcome: 'box', label: 'Add to box', icon: mdiPackageVariant },
]

/**
 * Party and Box are mutually exclusive: only the one that would move the pair is shown (a pair
 * in the party shows Box, a boxed pair shows Party). Not caught (fainted/missed) shows both.
 */
const visibleOutcomes = computed(() => OUTCOMES.filter((o) => o.outcome !== placement.value))

function outcomeDisabled(outcome: Outcome) {
  if (incomplete.value) return true
  return outcome === 'party' && placement.value !== 'party' && !!partyBlock.value
}

function outcomeTitle(outcome: Outcome, label: string) {
  return outcome === 'party' && outcomeDisabled(outcome) && partyBlock.value
    ? partyBlock.value
    : label
}

/** The species, e.g. "Patrat / Purrloin" ("—" for a blank side; just "Patrat" when solo). */
const speciesText = computed(() =>
  encounter.value
    ? activePlayers.value.map((p) => (p ? formatSlug(p.species) : '—')).join(' / ')
    : '',
)

// --- Inline nickname editing (shared, middle column) ----------------------------------------
const editingNickname = ref(false)
const nicknameDraft = ref('')
const nicknameInput = ref<HTMLInputElement | null>(null)

async function startNickname() {
  nicknameDraft.value = encounter.value?.nickname ?? ''
  editingNickname.value = true
  await nextTick()
  nicknameInput.value?.focus()
  nicknameInput.value?.select()
}

function commitNickname() {
  if (!editingNickname.value) return // already committed/cancelled (blur after Enter/Escape)
  editingNickname.value = false
  const e = encounter.value
  if (!e) return
  const nickname = nicknameDraft.value.trim() || undefined
  if (nickname !== e.nickname) store.save(props.slug, { ...e, nickname })
}

function cancelNickname() {
  editingNickname.value = false
}

const expanded = ref(true)
const dialogOpen = ref(false)
const panelId = useId()

/** Clicking blank header space toggles too; buttons inside the header do their own thing. */
function onHeaderClick(event: MouseEvent) {
  if (!encounter.value) return
  if ((event.target as Element | null)?.closest('button')) return
  expanded.value = !expanded.value
}

/** Soul link with both Pokémon: a death needs to know who actually fainted. */
const needsCulprit = (e: Encounter) => settings.soulLink && !!e.players[0] && !!e.players[1]

function onSave(e: Encounter) {
  const prev = encounter.value
  if (e.status === 'fainted' && prev?.status === 'fainted' && prev.faintedBy !== undefined) {
    // Still fainted: keep who did it.
    e = { ...e, faintedBy: prev.faintedBy }
  } else if (e.status === 'fainted' && prev?.status !== 'fainted' && needsCulprit(e)) {
    // Newly fainted: ask first (the edit dialog stays open underneath).
    askFainted.value = { kind: 'edit', encounter: e }
    return
  }
  finishSave(e)
}

function finishSave(e: Encounter) {
  store.save(props.slug, e)
  dialogOpen.value = false
  expanded.value = true
}

// --- "Who fainted?" (Kill button, or saving as Fainted) -------------------------------------
const askFainted = ref<{ kind: 'kill' } | { kind: 'edit'; encounter: Encounter } | null>(null)

function onOutcome(outcome: Outcome) {
  const e = encounter.value
  if (outcome === 'fainted' && e && needsCulprit(e)) askFainted.value = { kind: 'kill' }
  else store.setOutcome(props.slug, outcome)
}

function onFaintedBy(faintedBy: 0 | 1 | 'shared') {
  const ask = askFainted.value
  askFainted.value = null
  if (!ask) return
  if (ask.kind === 'kill') store.setOutcome(props.slug, 'fainted', faintedBy)
  else finishSave({ ...ask.encounter, faintedBy })
  // Then the joke GIF (none for a shared responsibility).
  const saved = encounter.value
  if (saved && faintedBy !== 'shared') gifFor.value = { encounter: saved, faintedBy }
}

/** The joke GIF popup shown after picking who fainted. */
const gifFor = ref<{ encounter: Encounter; faintedBy: 0 | 1 } | null>(null)

// --- Per-Pokémon editor (opened by clicking a panel sprite) ----------------------------------
const editingSide = ref<0 | 1 | null>(null)

function onSavePokemon(pokemon: PlayerPokemon) {
  const e = encounter.value
  const side = editingSide.value
  editingSide.value = null
  if (!e || side === null) return
  const players: Encounter['players'] = [...e.players]
  players[side] = pokemon
  store.save(props.slug, { ...e, players })
}
</script>

<template>
  <div class="row" :class="{ open: encounter && expanded }">
    <!-- [ · ] [location, centred] [sprites · expand | add] -->
    <div class="header" :class="{ clickable: encounter }" @click="onHeaderClick">
      <span class="side-left" aria-hidden="true" />
      <span class="name">{{ name }}</span>
      <span class="side-right">
        <span v-if="encounter && !missed" class="sprites">
          <template v-for="(p, i) in activePlayers" :key="i">
            <span v-if="p" class="mini-sprite"
              ><PokemonSprite :id="p.speciesId" :shiny="p.shiny" :dead="dead" :size="32"
            /></span>
            <span v-else class="no-sprite" aria-hidden="true">—</span>
          </template>
        </span>
        <span class="spacer" />

        <button
          v-if="encounter"
          type="button"
          class="toggle"
          :aria-expanded="expanded"
          :aria-controls="panelId"
          :aria-label="expanded ? 'Hide details' : 'Show details'"
          @click="expanded = !expanded"
        >
          <span class="chevron" aria-hidden="true">›</span>
        </button>
        <!-- No encounter yet: not expandable, just an add button -->
        <button
          v-else-if="!share.guest"
          type="button"
          class="add"
          :aria-label="`Add encounter at ${name}`"
          title="Add encounter"
          @click="dialogOpen = true"
        >
          +
        </button>
      </span>
    </div>

    <div v-if="encounter && expanded" :id="panelId" class="panel">
      <!-- [P1 sprite] [P1 info] · [shared: nickname] · [P2 info] [P2 sprite] -->
      <div class="pair-layout" :class="{ solo: !settings.soulLink }">
        <PanelMon
          :dead="grayscale"
          :pokemon="encounter.players[0]"
          :culprit="encounter.faintedBy === 0"
          :player="settings.displayName(0)"
          :side="0"
          :readonly="share.guest"
          @edit="editingSide = 0"
        />

        <div class="shared">
          <input
            v-if="editingNickname"
            ref="nicknameInput"
            v-model="nicknameDraft"
            class="nickname-input"
            name="nickname"
            maxlength="12"
            autocomplete="off"
            aria-label="Nickname"
            :placeholder="speciesText"
            @keydown.enter.prevent.stop="commitNickname"
            @keydown.esc.prevent.stop="cancelNickname"
            @blur="commitNickname"
          />
          <span
            v-else-if="share.guest"
            class="nickname readonly"
            :class="{ placeholder: !encounter.nickname }"
          >
            {{ encounter.nickname || speciesText }}
          </span>
          <button
            v-else
            type="button"
            class="nickname"
            :class="{ placeholder: !encounter.nickname }"
            title="Click to edit nickname"
            aria-label="Edit nickname"
            @click="startNickname"
          >
            {{ encounter.nickname || speciesText }}
          </button>

          <!-- Quick actions: kill / box / party / clear -->
          <span v-if="!share.guest" class="quick-actions">
            <button
              v-for="o in visibleOutcomes"
              :key="o.outcome"
              type="button"
              class="qa"
              :class="o.outcome"
              :aria-label="o.label"
              :title="outcomeTitle(o.outcome, o.label)"
              :aria-pressed="currentOutcome === o.outcome"
              :disabled="outcomeDisabled(o.outcome)"
              @click="onOutcome(o.outcome)"
            >
              <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                <path :d="o.icon" fill="currentColor" />
              </svg>
            </button>
            <button
              type="button"
              class="qa clear"
              aria-label="Clear encounter"
              title="Clear encounter"
              @click="store.remove(slug)"
            >
              <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                <path :d="mdiDelete" fill="currentColor" />
              </svg>
            </button>
          </span>
        </div>

        <PanelMon
          v-if="settings.soulLink"
          :dead="grayscale"
          :pokemon="encounter.players[1]"
          :culprit="encounter.faintedBy === 1"
          :player="settings.displayName(1)"
          :side="1"
          :readonly="share.guest"
          @edit="editingSide = 1"
        />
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

    <FaintedByDialog
      v-if="askFainted"
      :encounter="askFainted.kind === 'edit' ? askFainted.encounter : encounter!"
      @pick="onFaintedBy"
      @close="askFainted = null"
    />

    <CulpritGifDialog
      v-if="gifFor"
      :encounter="gifFor.encounter"
      :fainted-by="gifFor.faintedBy"
      @close="gifFor = null"
    />

    <PokemonDialog
      v-if="encounter && editingSide !== null"
      :location-slug="slug"
      :location-name="name"
      :player="settings.displayName(editingSide)"
      :initial="encounter.players[editingSide]"
      @save="onSavePokemon"
      @close="editingSide = null"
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
  display: grid;
  /* Equal side columns keep the name centred whatever the sprites' width. */
  grid-template-columns: 1fr auto 1fr;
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

.header.clickable {
  cursor: pointer;
}

.header.clickable:hover {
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
  font-weight: 500;
  text-align: center;
}

/* Sprites sit right after the name; the expand/add button is pushed to the far edge. */
.side-right {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  min-width: 0;
}

.spacer {
  flex: 1;
}

.sprites {
  display: inline-flex;
  align-items: center;
}

.mini-sprite {
  display: inline-block;
  width: 32px;
  height: 32px;
  margin-block: -0.4rem;
}

.no-sprite {
  width: 32px;
  text-align: center;
  opacity: 0.5;
}

/* Quick actions: round icon buttons; the one matching the pair's state is filled. */
.quick-actions {
  display: inline-flex;
  gap: 0.35rem;
}

.qa {
  --qa: var(--color-text);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 2rem;
  height: 2rem;
  padding: 0.35rem;
  border: 1px solid var(--color-border);
  border-radius: 50%;
  background: var(--color-background);
  color: var(--color-text);
  cursor: pointer;
}

.qa svg {
  width: 100%;
  height: 100%;
}

.qa.fainted {
  --qa: hsl(0, 65%, 48%);
}

.qa.box {
  --qa: hsl(210, 25%, 50%);
}

.qa.party {
  --qa: hsl(150, 60%, 35%);
}

.qa.clear {
  --qa: hsl(0, 65%, 48%);
}

.qa:hover:not(:disabled) {
  border-color: var(--qa);
  color: var(--qa);
}

.qa[aria-pressed='true'] {
  border-color: var(--qa);
  background: var(--qa);
  color: #fff;
}

.qa:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}
.toggle {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 2rem;
  height: 2rem;
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--color-text);
  cursor: pointer;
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

/* Mirrored soul-link line: [P1 sprite][P1 info] · [nickname] · [P2 info][P2 sprite] */
.pair-layout {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto minmax(0, 1fr) auto;
  grid-template-areas: 's0 i0 shared i1 s1';
  align-items: center;
  gap: 0.75rem;
}

/* Single player: [sprite][info] · [nickname]. */
.pair-layout.solo {
  grid-template-columns: auto minmax(0, 1fr) minmax(0, 1fr);
  grid-template-areas: 's0 i0 shared';
}

/* The two PanelMons (sprite + info) place themselves in s0/i0 and i1/s1. */
.shared {
  grid-area: shared;
}

.shared {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.5rem;
  text-align: center;
}

/* Inline-editable nickname: plain text until clicked. */
.nickname {
  max-width: 14rem;
  overflow: hidden;
  padding: 0.15rem 0.4rem;
  border: 0;
  border-bottom: 1px dotted transparent;
  border-radius: 0;
  background: none;
  color: var(--color-text);
  font: inherit;
  font-size: 1.05rem;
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

.nickname.placeholder {
  font-style: italic;
  font-weight: 500;
  opacity: 0.6;
}

.nickname-input {
  width: 12rem;
  max-width: 100%;
  padding: 0.15rem 0.4rem;
  border: 1px solid var(--color-border);
  border-radius: 6px;
  background: var(--color-background);
  color: var(--color-text);
  font: inherit;
  font-size: 1.05rem;
  font-weight: 600;
  text-align: center;
}

/* Narrow screens: nickname on top, the two sides beneath (still mirrored). */
@media (max-width: 560px) {
  .pair-layout {
    grid-template-columns: auto minmax(0, 1fr) minmax(0, 1fr) auto;
    grid-template-areas:
      'shared shared shared shared'
      's0 i0 i1 s1';
  }

  .pair-layout.solo {
    grid-template-columns: auto minmax(0, 1fr);
    grid-template-areas:
      'shared shared'
      's0 i0';
  }
}
</style>
