<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { englishName, formatSlug, getRegion, idFromUrl, type Region } from '@/api/pokeapi'

const REGION_ID = 5

const region = ref<Region | null>(null)
const loading = ref(false)
const error = ref<string | null>(null)

const regionName = computed(() =>
  region.value ? englishName(region.value.names, formatSlug(region.value.name)) : '',
)

const locations = computed(() =>
  (region.value?.locations ?? []).map((l) => ({ id: idFromUrl(l.url), name: formatSlug(l.name) })),
)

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

onMounted(load)
</script>

<template>
  <section>
    <p v-if="error" class="error">
      {{ error }}
      <button @click="load">Retry</button>
    </p>
    <p v-else-if="loading">Loading…</p>

    <template v-if="region">
      <h2>{{ regionName }} — {{ locations.length }} locations</h2>
      <ul class="locations">
        <li v-for="loc in locations" :key="loc.id">{{ loc.name }}</li>
      </ul>
    </template>
  </section>
</template>

<style scoped>
h2 {
  font-size: 1.2rem;
  font-weight: 600;
  margin-bottom: 1rem;
}

button {
  padding: 0.35rem 0.8rem;
  border: 1px solid var(--color-border);
  border-radius: 6px;
  background: var(--color-background-soft);
  color: var(--color-text);
  cursor: pointer;
}

.error {
  color: #d33;
}

.locations {
  list-style: none;
  padding: 0;
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));
  gap: 0.5rem;
}

.locations li {
  padding: 0.5rem 0.75rem;
  border: 1px solid var(--color-border);
  border-radius: 6px;
  background: var(--color-background-soft);
}
</style>
