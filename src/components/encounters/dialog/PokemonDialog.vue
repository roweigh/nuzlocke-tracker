<script setup lang="ts">
import { ref, watch } from 'vue'
import {
  formatSlug,
  getNextEvolutions,
  idFromUrl,
  iconUrl,
  type NamedResource,
} from '@/api/pokeapi'
import { usePokemonDraft } from '@/composables/usePokemonDraft'
import { usePokemonOptions } from '@/composables/usePokemonOptions'
import type { PlayerPokemon } from '@/stores/encounters'
import BaseDialog from '../../base/BaseDialog.vue'
import PokemonFields from './PokemonFields.vue'

/**
 * Overlay for editing one player's Pokémon in a soul-link pair (nickname, species, level, nature,
 * shiny), with a shortcut to evolve it.
 */
const props = defineProps<{
  locationSlug: string
  locationName: string
  /** Display name of the player whose Pokémon this is. */
  player: string
  initial: PlayerPokemon | null
  /** The pair's nickname. */
  nickname?: string
}>()

const emit = defineEmits<{
  save: [pokemon: PlayerPokemon, nickname: string | undefined]
  close: []
}>()

const { speciesByName, suggestions, allOptions, loading, speciesError, suggestionsError } =
  usePokemonOptions(() => props.locationSlug)

const form = usePokemonDraft(() => props.initial, speciesByName)
const { draft, speciesId } = form
const formError = ref<string | null>(null)

// Follows a rename by the other player, so saving doesn't undo it.
const nicknameDraft = ref('')
watch(
  () => props.nickname,
  (name) => (nicknameDraft.value = name ?? ''),
  { immediate: true },
)

// --- Next evolution(s) of the picked species ----------------------------------------------------
const evolutions = ref<NamedResource[]>([])

watch(
  speciesId,
  async (id) => {
    evolutions.value = []
    if (id === undefined) return
    try {
      const next = await getNextEvolutions(id)
      if (speciesId.value === id) evolutions.value = next
    } catch {
      // No shortcut if PokéAPI is unavailable; the species can still be picked by hand.
    }
  },
  { immediate: true },
)

/** Evolves into `next`: picks it, then saves (with its types) and closes. */
async function evolve(next: NamedResource) {
  draft.species = next.name
  await onSave()
}

watch([() => draft.species, () => draft.level], () => {
  formError.value = null
})

async function onSave() {
  if (!form.toPokemon()) {
    formError.value = 'Pick a Pokémon.'
    return
  }
  if (!form.levelValid.value) {
    formError.value = 'Level must be between 1 and 100.'
    return
  }
  await form.typeSettled()
  const pokemon = form.toPokemon()
  if (pokemon) emit('save', pokemon, nicknameDraft.value.trim() || undefined)
}
</script>

<template>
  <BaseDialog
    :title="`${player}'s Pokémon — ${locationName}`"
    confirm
    confirm-text="Save"
    @confirm="onSave"
    @close="emit('close')"
  >
    <PokemonFields
      v-model="form.draft"
      v-model:nickname="nicknameDraft"
      :suggested="suggestions"
      :all="allOptions"
      :loading="loading"
    />
    <p v-if="speciesError" class="error">{{ speciesError }}</p>
    <p v-else-if="suggestionsError" class="muted">{{ suggestionsError }}</p>

    <div v-if="evolutions.length" class="evolutions">
      <span class="hint">Evolves into</span>
      <div class="evolution-list">
        <button
          v-for="e in evolutions"
          :key="e.name"
          type="button"
          class="evolution"
          :aria-label="`Evolve into ${formatSlug(e.name)}`"
          :title="`Evolve into ${formatSlug(e.name)}`"
          @click="evolve(e)"
        >
          <img :src="iconUrl(idFromUrl(e.url))" alt="" width="40" height="30" />
          <span>{{ formatSlug(e.name) }}</span>
        </button>
      </div>
    </div>

    <p v-if="formError" class="error" role="alert">{{ formError }}</p>
  </BaseDialog>
</template>

<style scoped>
.evolutions {
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
}

.evolution-list {
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
}

.evolution {
  display: inline-flex;
  align-items: center;
  gap: 0.3rem;
  padding: 0.15rem 0.7rem 0.15rem 0.2rem;
  border: 1px solid var(--color-border);
  border-radius: 999px;
  background: var(--color-background-soft);
  color: var(--color-text);
  font: inherit;
  cursor: pointer;
}

.evolution:hover {
  background: var(--color-background-mute);
}

.evolution img {
  image-rendering: pixelated;
}
</style>
