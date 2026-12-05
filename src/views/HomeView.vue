<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import {
  englishName,
  formatSlug,
  getRegion,
  idFromUrl,
  listSpecies,
  type NamedResource,
  type Region,
} from '@/api/pokeapi'
import { B2W2_PROGRESSION } from '@/data/progression/b2w2'
import { orderLocations } from '@/data/progression/order'
import LocationRow from '@/components/LocationRow.vue'
import PlayerNames from '@/components/PlayerNames.vue'
import PartyStrip from '@/components/PartyStrip.vue'
import { PARTY_LIMIT, useEncountersStore } from '@/stores/encounters'

const REGION_ID = 5

const encounters = useEncountersStore()

const region = ref<Region | null>(null)
const loading = ref(false)
const error = ref<string | null>(null)

const regionName = computed(() =>
  region.value ? englishName(region.value.names, formatSlug(region.value.name)) : '',
)

function toItems(order: string[]) {
  const locations: NamedResource[] = region.value?.locations ?? []
  return orderLocations(locations, order).map((l) => ({
    id: idFromUrl(l.url),
    slug: l.name,
    name: formatSlug(l.name).replace(/^Unova /, ''),
  }))
}

const sections = computed(() => [
  { title: 'Story', items: toItems(B2W2_PROGRESSION.story) },
  { title: 'Post-game', items: toItems(B2W2_PROGRESSION.postGame) },
])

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
  <section>
    <div class="party-strips">
      <PartyStrip :player="0" />
      <PartyStrip :player="1" />
    </div>

    <p v-if="error" class="error">
      {{ error }}
      <button @click="load">Retry</button>
    </p>
    <p v-else-if="loading">Loading…</p>

    <template v-if="region">
      <div class="title-row">
        <h2>{{ regionName }} — Black 2 / White 2</h2>
        <span
          class="party-count"
          :class="{ full: encounters.partyCount >= PARTY_LIMIT }"
          aria-live="polite"
        >
          Party {{ encounters.partyCount }}/{{ PARTY_LIMIT }}
        </span>
      </div>
      <PlayerNames />
      <section v-for="s in sections" :key="s.title" class="group" :data-section="s.title">
        <h3>{{ s.title }} ({{ s.items.length }})</h3>
        <div class="rows">
          <LocationRow
            v-for="(loc, i) in s.items"
            :key="loc.id"
            :index="i + 1"
            :name="loc.name"
            :slug="loc.slug"
          />
        </div>
      </section>
    </template>
  </section>
</template>

<style scoped>
/* Narrow screens: the two party rows stack above the list. Wide screens: the strips are pinned. */
@media (max-width: 1099.98px) {
  .party-strips {
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
    margin-bottom: 1.5rem;
  }
}

.title-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem 1rem;
  margin-bottom: 1rem;
}

h2 {
  font-size: 1.2rem;
  font-weight: 600;
}

.party-count {
  padding: 0.15rem 0.6rem;
  border: 1px solid hsl(150, 60%, 35%);
  border-radius: 999px;
  color: hsl(150, 60%, 35%);
  font-size: 0.85rem;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

.party-count.full {
  background: hsl(150, 60%, 35%);
  color: #fff;
}

h3 {
  font-size: 1rem;
  font-weight: 600;
  margin-bottom: 0.5rem;
}

.group {
  margin-bottom: 1.5rem;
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

.rows {
  display: flex;
  flex-direction: column;
  gap: 0.4rem;
}
</style>
