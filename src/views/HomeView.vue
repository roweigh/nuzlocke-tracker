<script setup lang="ts">
import { onMounted, ref, useTemplateRef, watch } from 'vue'
import { getRegion, listSpecies, type Region } from '@/api/pokeapi'
import BaseButton from '@/components/base/BaseButton.vue'
import EncountersList from '@/components/encounters/EncountersList.vue'
import { useNextCapScroll } from '@/composables/useNextCapScroll'
import { useEncountersStore } from '@/stores/encounters'

const REGION_ID = 5

const encounters = useEncountersStore()
const nextCap = useNextCapScroll()

const encountersList = useTemplateRef('encountersList')

// The next-cap button was clicked (here, or on another page): scroll once the list is there.
watch(
  [nextCap.pending, encountersList],
  ([pending, list]) => {
    if (!pending || !list) return
    nextCap.done()
    list.scrollToNextCap()
  },
  { flush: 'post', immediate: true },
)

const region = ref<Region | null>(null)
const loading = ref(false)
const error = ref<string | null>(null)

async function load() {
  loading.value = true
  error.value = null
  try {
    region.value = await getRegion(REGION_ID)
  } catch (e) {
    error.value = e instanceof Error ? e.message : String(e)
  } finally {
    loading.value = false
  }
}

onMounted(() => {
  load()
  // Warm the species cache in the background so the encounter dialog opens with the list ready.
  // Errors are ignored here: the dialog shows its own message and retries (failures aren't cached).
  listSpecies().catch(() => {})
  // Older saved Pokémon may lack their primary type (needed for the dupe-type clause).
  encounters.fillMissingTypes()
})
</script>

<template>
  <p v-if="error" class="error">
    {{ error }}
    <BaseButton @click="load">Retry</BaseButton>
  </p>
  <p v-else-if="loading">Loading…</p>

  <EncountersList v-if="region" ref="encountersList" :locations="region.locations" />
</template>

<style scoped>
button {
  padding: 0.35rem 0.8rem;
  border: 1px solid var(--color-border);
  border-radius: 6px;
  background: var(--color-background-soft);
  color: var(--color-text);
  cursor: pointer;
}
</style>
