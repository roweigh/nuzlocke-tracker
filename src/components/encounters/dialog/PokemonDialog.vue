<script setup lang="ts">
import { computed, nextTick, onMounted, ref, useId, watch } from 'vue'
import {
  formatSlug,
  getNextEvolutions,
  idFromUrl,
  spriteUrl,
  type NamedResource,
} from '@/api/pokeapi'
import { usePokemonOptions } from '@/composables/usePokemonOptions'
import { usePokemonTypes } from '@/composables/usePokemonTypes'
import { NATURES } from '@/data/natures'
import type { PlayerPokemon } from '@/stores/encounters'
import BaseButton from '../../base/BaseButton.vue'
import BaseDialog from '../../base/BaseDialog.vue'
import PokemonCombobox from '../../PokemonCombobox.vue'

/**
 * Overlay for editing one player's Pokémon in a soul-link pair (species, level, nature, shiny),
 * with a shortcut to evolve it.
 */
const props = defineProps<{
  locationSlug: string
  locationName: string
  /** Display name of the player whose Pokémon this is. */
  player: string
  initial: PlayerPokemon | null
}>()

const emit = defineEmits<{
  save: [pokemon: PlayerPokemon]
  close: []
}>()

const uid = useId()

const species = ref<string | null>(props.initial?.species ?? null)
const level = ref<number | ''>(props.initial?.level ?? '')
const nature = ref(props.initial?.nature ?? '')
const shiny = ref(!!props.initial?.shiny)
const formError = ref<string | null>(null)

const { speciesByName, suggestions, allOptions, loading, speciesError, suggestionsError, load } =
  usePokemonOptions(() => props.locationSlug)

/** Dex id of the picked species (falls back to the initial one while the list loads). */
const speciesId = computed(() => {
  if (!species.value) return undefined
  const s = speciesByName.value.get(species.value)
  if (s) return idFromUrl(s.url)
  return props.initial?.species === species.value ? props.initial.speciesId : undefined
})

const { types, loading: typesLoading } = usePokemonTypes(() => speciesId.value)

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
  species.value = next.name
  await nextTick() // let the type lookup start for the new species
  await onSave()
}

watch([species, level], () => {
  formError.value = null
})

/** Resolves once the picked Pokémon's types have loaded (or failed). */
function typesSettled(): Promise<void> {
  if (!typesLoading.value) return Promise.resolve()
  return new Promise((resolve) => {
    const stop = watch(typesLoading, (busy) => {
      if (busy) return
      stop()
      resolve()
    })
  })
}

async function onSave() {
  const picked = species.value ? speciesByName.value.get(species.value) : undefined
  if (!picked) {
    formError.value = 'Pick a Pokémon.'
    return
  }
  const lv = level.value === '' ? undefined : Number(level.value)
  if (lv !== undefined && (!Number.isInteger(lv) || lv < 1 || lv > 100)) {
    formError.value = 'Level must be between 1 and 100.'
    return
  }
  // The primary type is saved for the party's dupe-type warning.
  await typesSettled()
  const id = idFromUrl(picked.url)
  const known = id === props.initial?.speciesId ? props.initial.primaryType : undefined
  emit('save', {
    species: picked.name,
    speciesId: id,
    level: lv,
    nature: nature.value || undefined,
    primaryType: types.value[0]?.name ?? known,
    ...(shiny.value ? { shiny: true } : {}),
  })
}

onMounted(() => {
  void load()
})
</script>

<template>
  <BaseDialog :title="`${player}'s Pokémon — ${locationName}`" @close="emit('close')">
    <form :id="`${uid}-form`" class="flex-col form" @submit.prevent="onSave">
      <div class="field">
        <label :for="`${uid}-species`">Pokémon</label>
        <PokemonCombobox
          v-model="species"
          :input-id="`${uid}-species`"
          name="species"
          :suggested="suggestions"
          :all="allOptions"
          :loading="loading"
          :shiny="shiny"
        />
      </div>
      <p v-if="speciesError" class="error">{{ speciesError }}</p>
      <p v-else-if="suggestionsError" class="muted">{{ suggestionsError }}</p>

      <div class="pair">
        <label class="field level">
          <span>Level</span>
          <input v-model.number="level" name="level" type="number" min="1" max="100" />
        </label>
        <label class="field">
          <span>Nature</span>
          <select v-model="nature" name="nature">
            <option value="">—</option>
            <option v-for="n in NATURES" :key="n" :value="n">{{ n }}</option>
          </select>
        </label>
      </div>

      <label class="shiny-toggle">
        <input v-model="shiny" type="checkbox" name="shiny" />
        <span>Shiny</span>
      </label>

      <div v-if="evolutions.length" class="evolutions">
        <span class="evolutions-title">Evolves into</span>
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
            <img :src="spriteUrl(idFromUrl(e.url), shiny)" alt="" width="32" height="32" />
            <span>{{ formatSlug(e.name) }}</span>
          </button>
        </div>
      </div>

      <p v-if="formError" class="error" role="alert">{{ formError }}</p>
    </form>

    <template #actions>
      <BaseButton @click="emit('close')">Cancel</BaseButton>
      <BaseButton type="submit" :form="`${uid}-form`" variant="primary">Save</BaseButton>
    </template>
  </BaseDialog>
</template>

<style scoped>
.form {
  gap: 1rem;
}

.shiny-toggle {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  align-self: flex-start;
  cursor: pointer;
}

.evolutions {
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
}

.evolutions-title {
  font-size: var(--text-sm);
  opacity: 0.8;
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

.field {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  flex: 1;
  min-width: 0;
}

.field span,
.field > label {
  font-size: var(--text-sm);
  opacity: 0.8;
}

input:not([type='checkbox']),
select {
  padding: 0.4rem 0.6rem;
  border: 1px solid var(--color-border);
  border-radius: 6px;
  background: var(--color-background-soft);
  color: var(--color-text);
  font: inherit;
}

.pair {
  display: flex;
  gap: 0.75rem;
}

.pair .level {
  flex: 0 0 5.5rem;
}
</style>
