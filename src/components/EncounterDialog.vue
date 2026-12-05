<script setup lang="ts">
import { computed, onMounted, reactive, ref, useId, watch } from 'vue'
import { getPokemonTypes, idFromUrl } from '@/api/pokeapi'
import PokemonCombobox from './PokemonCombobox.vue'
import { usePokemonOptions } from '@/composables/usePokemonOptions'
import { NATURES } from '@/data/natures'
import {
  placementOf,
  useEncountersStore,
  type Encounter,
  type EncounterStatus,
  type Placement,
  type PlayerPokemon,
} from '@/stores/encounters'
import { useSettingsStore } from '@/stores/settings'

const props = defineProps<{
  locationSlug: string
  locationName: string
  initial?: Encounter
}>()

const emit = defineEmits<{
  save: [encounter: Encounter]
  close: []
}>()

const STATUSES: { value: EncounterStatus; label: string }[] = [
  { value: 'caught', label: 'Caught' },
  { value: 'fainted', label: 'Fainted' },
  { value: 'missed', label: 'Missed' },
]

const dialog = ref<HTMLDialogElement | null>(null)
const uid = useId()

const settings = useSettingsStore()
const PLAYERS = [0, 1] as const

// Form state
interface Side {
  species: string | null
  level: number | ''
  nature: string
  shiny: boolean
}
const sideFrom = (p: PlayerPokemon | null | undefined): Side => ({
  species: p?.species ?? null,
  level: p?.level ?? '',
  nature: p?.nature ?? '',
  shiny: !!p?.shiny,
})

const nickname = ref(props.initial?.nickname ?? '')
const sides = reactive<[Side, Side]>([
  sideFrom(props.initial?.players[0]),
  sideFrom(props.initial?.players[1]),
])
const status = ref<EncounterStatus>(props.initial?.status ?? 'caught')
const formError = ref<string | null>(null)

// Party / box (only for caught pairs). This pair's own party slot doesn't count against the limit.
const encounters = useEncountersStore()
const partyHasRoom = computed(() => encounters.partyHasRoom(props.locationSlug))
const placement = ref<Placement>(
  props.initial?.status === 'caught'
    ? placementOf(props.initial)!
    : partyHasRoom.value
      ? 'party'
      : 'box',
)
const PLACEMENTS: { value: Placement; label: string }[] = [
  { value: 'party', label: 'Party' },
  { value: 'box', label: 'Boxed' },
]

// Data: species options (location species first)
const {
  speciesByName,
  suggestions,
  allOptions,
  loading: suggestionsLoading,
  speciesError,
  suggestionsError,
  load,
} = usePokemonOptions(() => props.locationSlug)

// --- Dupe-type clause -------------------------------------------------------------------------
// Gen V primary type of each side's picked Pokémon (null while unknown/loading).
const sideTypes = reactive<[string | null, string | null]>([
  props.initial?.players[0]?.primaryType ?? null,
  props.initial?.players[1]?.primaryType ?? null,
])
const typeLoads: [Promise<void> | null, Promise<void> | null] = [null, null]

function speciesIdOf(i: 0 | 1): number | undefined {
  const name = sides[i].species
  if (!name) return undefined
  const s = speciesByName.value.get(name)
  if (s) return idFromUrl(s.url)
  const p = props.initial?.players[i]
  return p?.species === name ? p.speciesId : undefined
}

for (const i of PLAYERS) {
  watch(
    () => speciesIdOf(i),
    (id, oldId) => {
      if (id === oldId && sideTypes[i]) return
      if (id === undefined) {
        sideTypes[i] = null
        typeLoads[i] = null
        return
      }
      const initial = props.initial?.players[i]
      if (initial?.speciesId === id && initial.primaryType) {
        sideTypes[i] = initial.primaryType
        return
      }
      sideTypes[i] = null
      typeLoads[i] = getPokemonTypes(id)
        .then((types) => {
          if (speciesIdOf(i) === id) sideTypes[i] = types[0]?.name ?? null
        })
        .catch(() => {
          // Unknown type: the clause can't be checked for this side.
        })
    },
    { immediate: true },
  )
}

/**
 * Why this pair can't go in the party (only when it's full; this pair's own slot doesn't count),
 * or null. Dupe-type clashes are allowed and flagged in the party strips instead.
 */
const partyReason = computed(() => encounters.partyBlockReason(props.locationSlug))

// If Party becomes unavailable, fall back to Boxed.
watch(
  partyReason,
  (reason) => {
    if (reason && placement.value === 'party') placement.value = 'box'
  },
  { immediate: true },
)

watch([() => sides[0].species, () => sides[1].species, status, placement], () => {
  formError.value = null
})

/** Validates one side; returns the Pokémon, `null` for a blank side, or an error message. */
function readSide(i: 0 | 1): PlayerPokemon | null | string {
  const side = sides[i]
  const player = settings.displayName(i)
  const picked = side.species ? speciesByName.value.get(side.species) : undefined
  if (!picked) {
    return status.value === 'missed' ? null : `Pick a Pokémon for ${player}.`
  }
  const level = side.level === '' ? undefined : Number(side.level)
  if (level !== undefined && (!Number.isInteger(level) || level < 1 || level > 100)) {
    return `${player}'s level must be between 1 and 100.`
  }
  return {
    species: picked.name,
    speciesId: idFromUrl(picked.url),
    level,
    nature: side.nature || undefined,
    primaryType: sideTypes[i] ?? undefined,
    ...(side.shiny ? { shiny: true } : {}),
  }
}

async function onSave() {
  const caught = status.value === 'caught'
  // Make sure both primary types are known so they're saved (the party strip's dupe-type warning
  // needs them, including for boxed pairs that move into the party later).
  if (caught) await Promise.all(typeLoads)

  // A side that isn't in this run (player 2 when not a soul link) is always blank.
  const players = PLAYERS.map((i) => (settings.players.includes(i) ? readSide(i) : null))
  const error = players.find((p): p is string => typeof p === 'string')
  if (error) {
    formError.value = error
    return
  }
  if (caught && placement.value === 'party' && partyReason.value) {
    formError.value = `Can't add to the party: ${partyReason.value}. Box it instead.`
    return
  }
  emit('save', {
    nickname: nickname.value.trim() || undefined,
    status: status.value,
    players: players as [PlayerPokemon | null, PlayerPokemon | null],
    ...(caught ? { placement: placement.value } : {}),
  })
}

onMounted(() => {
  dialog.value?.showModal()
  void load()
})
</script>

<template>
  <dialog ref="dialog" class="dialog" :aria-labelledby="`${uid}-title`" @close="emit('close')">
    <form class="form" @submit.prevent="onSave">
      <h3 :id="`${uid}-title`">{{ initial ? 'Edit' : 'Add' }} encounter — {{ locationName }}</h3>

      <label class="field">
        <span class="label-strong"
          >Nickname <span v-if="settings.soulLink" class="muted">(shared)</span></span
        >
        <input v-model="nickname" name="nickname" maxlength="12" autocomplete="off" />
      </label>

      <div class="columns">
        <fieldset v-for="i in settings.players" :key="i" class="side" :data-player="i">
          <legend>{{ settings.displayName(i) }}</legend>

          <div class="field">
            <label :for="`${uid}-species-${i}`">Pokémon</label>
            <PokemonCombobox
              v-model="sides[i].species"
              :input-id="`${uid}-species-${i}`"
              :name="`species-${i}`"
              :suggested="suggestions"
              :all="allOptions"
              :loading="suggestionsLoading"
              :shiny="sides[i].shiny"
            />
          </div>

          <div class="pair">
            <label class="field level">
              <span>Level</span>
              <input
                v-model.number="sides[i].level"
                :name="`level-${i}`"
                type="number"
                min="1"
                max="100"
              />
            </label>
            <label class="field">
              <span>Nature</span>
              <select v-model="sides[i].nature" :name="`nature-${i}`">
                <option value="">—</option>
                <option v-for="n in NATURES" :key="n" :value="n">{{ n }}</option>
              </select>
            </label>
          </div>

          <label class="shiny-toggle">
            <input v-model="sides[i].shiny" type="checkbox" :name="`shiny-${i}`" />
            <span>Shiny</span>
          </label>
        </fieldset>
      </div>
      <p v-if="speciesError" class="error">{{ speciesError }}</p>
      <p v-else-if="suggestionsError" class="muted">{{ suggestionsError }}</p>

      <fieldset class="status">
        <legend>Status</legend>
        <div class="toggle">
          <label v-for="s in STATUSES" :key="s.value" :class="s.value">
            <input v-model="status" type="radio" name="status" :value="s.value" />
            {{ s.label }}
          </label>
        </div>
      </fieldset>

      <fieldset v-if="status === 'caught'" class="status placement">
        <legend>Where</legend>
        <div class="toggle">
          <label v-for="p in PLACEMENTS" :key="p.value" :class="p.value">
            <input
              v-model="placement"
              type="radio"
              name="placement"
              :value="p.value"
              :disabled="p.value === 'party' && !!partyReason"
            />
            {{ p.label }}
          </label>
        </div>
        <p v-if="partyReason" class="muted party-reason">{{ partyReason }}.</p>
      </fieldset>

      <p v-if="formError" class="error" role="alert">{{ formError }}</p>

      <div class="actions">
        <button type="button" @click="emit('close')">Cancel</button>
        <button type="submit" class="primary">Save</button>
      </div>
    </form>
  </dialog>
</template>

<style scoped>
.dialog {
  width: min(70rem, calc(100vw - 2rem));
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

.form {
  display: flex;
  flex-direction: column;
  gap: 1rem;
  padding: 1.25rem;
}

h3 {
  font-size: 1.1rem;
  font-weight: 600;
}

fieldset {
  border: 0;
  padding: 0;
  margin: 0;
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

legend {
  font-weight: 600;
  margin-bottom: 0.4rem;
}

.field {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  flex: 1;
  min-width: 0; /* let inputs and selects shrink inside the player columns */
}

.field span {
  font-size: 0.85rem;
  opacity: 0.8;
}

input:not([type='radio'], [type='checkbox']),
select {
  padding: 0.4rem 0.6rem;
  border: 1px solid var(--color-border);
  border-radius: 6px;
  background: var(--color-background-soft);
  color: var(--color-text);
  font: inherit;
}

.label-strong {
  font-weight: 600;
}

/* Segmented toggle: native radios (for keyboard + screen readers), styled as joined buttons. */
.toggle {
  display: flex;
}

.toggle label {
  flex: 1;
  position: relative;
  padding: 0.45rem 0.75rem;
  border: 1px solid var(--color-border);
  background: var(--color-background-soft);
  text-align: center;
  cursor: pointer;
  user-select: none;
}

.toggle label + label {
  border-left: 0;
}

.toggle label:first-child {
  border-radius: 6px 0 0 6px;
}

.toggle label:last-child {
  border-radius: 0 6px 6px 0;
}

.toggle label:hover {
  background: var(--color-background-mute);
}

.toggle input {
  position: absolute;
  opacity: 0;
  pointer-events: none;
}

.toggle label:has(input:checked) {
  color: #fff;
  font-weight: 600;
}

.toggle label.caught:has(input:checked) {
  background: hsl(150, 60%, 35%);
}

.toggle label.fainted:has(input:checked) {
  background: hsl(0, 65%, 48%);
}

.toggle label.missed:has(input:checked) {
  background: hsl(0, 0%, 50%);
}

.toggle label.party:has(input:checked) {
  background: hsl(150, 60%, 35%);
}

.toggle label.box:has(input:checked) {
  background: hsl(210, 25%, 45%);
}

.toggle label:has(input:disabled) {
  opacity: 0.45;
  cursor: not-allowed;
}

.toggle label:has(input:disabled):hover {
  background: var(--color-background-soft);
}

.toggle label:has(input:focus-visible) {
  outline: 2px solid hsla(160, 100%, 37%, 1);
  outline-offset: 2px;
  z-index: 1;
}

.shiny-toggle {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  align-self: flex-start;
  cursor: pointer;
}

.pair {
  display: flex;
  gap: 0.75rem;
}

.pair .level {
  flex: 0 0 5.5rem;
}

/* One column per player (two for a soul link); stack on narrow screens. */
.columns {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(15rem, 1fr));
  gap: 1rem;
}

.side {
  padding: 0.75rem;
  border: 1px solid var(--color-border);
  border-radius: 8px;
  gap: 0.75rem;
}

.side legend {
  padding: 0 0.35rem;
  margin-bottom: 0;
}

.label-strong .muted {
  font-weight: 400;
}

button {
  padding: 0.4rem 0.9rem;
  border: 1px solid var(--color-border);
  border-radius: 6px;
  background: var(--color-background-soft);
  color: var(--color-text);
  font: inherit;
  cursor: pointer;
}

.primary {
  background: hsla(160, 100%, 30%, 1);
  border-color: transparent;
  color: #fff;
}

.actions {
  display: flex;
  justify-content: flex-end;
  gap: 0.5rem;
}

.muted {
  opacity: 0.6;
  font-size: 0.9rem;
}

.error {
  color: #d33;
}
</style>
