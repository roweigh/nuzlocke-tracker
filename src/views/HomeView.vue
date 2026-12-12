<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { getRegion, listSpecies, type Region } from '@/api/pokeapi'
import BaseButton from '@/components/base/BaseButton.vue'
import EncountersList from '@/components/encounters/EncountersList.vue'
import { useEncountersStore } from '@/stores/encounters'
import { errorMessage } from '@/utils/text'

const REGION_ID = 5

const encounters = useEncountersStore()

const region = ref<Region | null>(null)
const loading = ref(false)
const error = ref<string | null>(null)

async function load() {
  loading.value = true
  error.value = null
  try {
    region.value = await getRegion(REGION_ID)
  } catch (e) {
    error.value = errorMessage(e)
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

  <EncountersList v-if="region" :locations="region.locations" />
</template>
