<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import BaseDialog from '../../base/BaseDialog.vue'
import BaseToggle from '../../base/BaseToggle.vue'
import PokemonFields from './PokemonFields.vue'
import { usePokemonDraft } from '@/composables/usePokemonDraft'
import { usePokemonOptions } from '@/composables/usePokemonOptions'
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

const GREEN = 'hsl(150, 60%, 35%)'
const STATUSES: { value: EncounterStatus; label: string; color: string }[] = [
  { value: 'caught', label: 'Caught', color: GREEN },
  { value: 'fainted', label: 'Fainted', color: 'hsl(0, 65%, 48%)' },
  { value: 'missed', label: 'Missed', color: 'hsl(0, 0%, 50%)' },
]

const settings = useSettingsStore()
const PLAYERS = [0, 1] as const

// Data: species options (location species first)
const {
  speciesByName,
  suggestions,
  allOptions,
  loading: suggestionsLoading,
  speciesError,
  suggestionsError,
} = usePokemonOptions(() => props.locationSlug)

// Form state
const nickname = ref(props.initial?.nickname ?? '')
const sides = [
  usePokemonDraft(() => props.initial?.players[0], speciesByName),
  usePokemonDraft(() => props.initial?.players[1], speciesByName),
] as const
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
/**
 * Why this pair can't go in the party (only when it's full; this pair's own slot doesn't count),
 * or null. Dupe-type clashes are allowed and flagged in the party strips instead.
 */
const partyReason = computed(() => encounters.partyBlockReason(props.locationSlug))

const placements = computed<
  { value: Placement; label: string; color: string; disabled?: boolean }[]
>(() => [
  { value: 'party', label: 'Party', color: GREEN, disabled: !!partyReason.value },
  { value: 'box', label: 'Boxed', color: 'hsl(210, 25%, 45%)' },
])

// If Party becomes unavailable, fall back to Boxed.
watch(
  partyReason,
  (reason) => {
    if (reason && placement.value === 'party') placement.value = 'box'
  },
  { immediate: true },
)

watch([() => sides[0].draft.species, () => sides[1].draft.species, status, placement], () => {
  formError.value = null
})

/** Validates one side; returns the Pokémon, `null` for a blank side, or an error message. */
function readSide(i: 0 | 1): PlayerPokemon | null | string {
  const player = settings.displayName(i)
  const pokemon = sides[i].toPokemon()
  if (!pokemon) return status.value === 'missed' ? null : `Pick a Pokémon for ${player}.`
  if (!sides[i].levelValid.value) return `${player}'s level must be between 1 and 100.`
  return pokemon
}

async function onSave() {
  const caught = status.value === 'caught'
  // Make sure both primary types are known so they're saved (the party strip's dupe-type warning
  // needs them, including for boxed pairs that move into the party later).
  if (caught) await Promise.all(sides.map((s) => s.typeSettled()))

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
</script>

<template>
  <BaseDialog
    :title="`${initial ? 'Edit' : 'Add'} encounter — ${locationName}`"
    width="70rem"
    confirm
    confirm-text="Save"
    @confirm="onSave"
    @close="emit('close')"
  >
    <label class="field">
      <span class="label-strong"
        >Nickname <span v-if="settings.soulLink" class="muted">(shared)</span></span
      >
      <input v-model="nickname" class="input" name="nickname" maxlength="12" autocomplete="off" />
    </label>

    <div class="columns">
      <fieldset v-for="i in settings.players" :key="i" class="side" :data-player="i">
        <legend>{{ settings.displayName(i) }}</legend>

        <PokemonFields
          v-model="sides[i].draft"
          :suffix="`-${i}`"
          :suggested="suggestions"
          :all="allOptions"
          :loading="suggestionsLoading"
        />
      </fieldset>
    </div>
    <p v-if="speciesError" class="error">{{ speciesError }}</p>
    <p v-else-if="suggestionsError" class="muted">{{ suggestionsError }}</p>

    <fieldset class="status">
      <legend>Status</legend>
      <BaseToggle v-model="status" name="status" :options="STATUSES" />
    </fieldset>

    <fieldset v-if="status === 'caught'" class="status placement">
      <legend>Where</legend>
      <BaseToggle v-model="placement" name="placement" :options="placements" />
      <p v-if="partyReason" class="muted party-reason">{{ partyReason }}.</p>
    </fieldset>

    <p v-if="formError" class="error" role="alert">{{ formError }}</p>
  </BaseDialog>
</template>

<style scoped>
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

.label-strong {
  font-weight: 600;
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
</style>
