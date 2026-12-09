<script setup lang="ts">
import { computed } from 'vue'
import PairGrid from '@/components/party/PairGrid.vue'
import { useAttemptsStore } from '@/stores/attempts'
import { useEncountersStore } from '@/stores/encounters'

/**
 * The selected attempt's boxed pairs, or its fallen pairs (greyed out), as menu icons in a grid
 * that fills the page.
 */
const props = defineProps<{ kind: 'box' | 'graveyard' }>()

const encounters = useEncountersStore()
const attempts = useAttemptsStore()

const PAGES = {
  box: {
    title: 'Box',
    members: () => encounters.boxMembers,
    summary: (n: number) => `${n} in the box`,
    empty: 'No Pokémon in the box.',
    label: 'Boxed Pokémon',
  },
  graveyard: {
    title: 'Graveyard',
    members: () => encounters.fallenMembers,
    summary: (n: number) => `${n} fallen`,
    empty: 'No fallen Pokémon yet.',
    label: 'Fallen Pokémon',
  },
}

const page = computed(() => PAGES[props.kind])
const members = computed(() => page.value.members())
</script>

<template>
  <div
    class="pairs-page"
    :class="kind"
    role="tabpanel"
    :aria-labelledby="`attempt-tab-${attempts.activeId}`"
  >
    <header>
      <h3>{{ page.title }}</h3>
      <p class="summary">{{ page.summary(members.length) }}</p>
    </header>

    <p v-if="!members.length" class="no-pairs">{{ page.empty }}</p>
    <PairGrid
      v-else
      :members="members"
      :player="0"
      :list-label="page.label"
      :dead="kind === 'graveyard'"
      free
    />
  </div>
</template>

<style scoped>
header {
  margin-bottom: 1rem;
}

h3 {
  font-size: var(--text-lg);
  font-weight: 600;
}

.summary,
.no-pairs {
  font-size: var(--text-sm);
  opacity: 0.7;
}
</style>
