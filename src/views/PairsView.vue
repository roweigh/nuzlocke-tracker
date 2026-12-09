<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import BaseButton from '@/components/base/BaseButton.vue'
import CoverageDialog from '@/components/party/CoverageDialog.vue'
import PairGrid from '@/components/party/PairGrid.vue'
import { usePartyPicker } from '@/composables/usePartyPicker'
import { useAttemptsStore } from '@/stores/attempts'
import { useEncountersStore } from '@/stores/encounters'
import { useShareStore } from '@/stores/share'

/**
 * The selected attempt's boxed pairs, or its fallen pairs (greyed out), as menu icons in a grid
 * that fills the page. In the box, pairs can be selected and added to the party.
 */
const props = defineProps<{ kind: 'box' | 'graveyard' }>()

const encounters = useEncountersStore()
const attempts = useAttemptsStore()
const share = useShareStore()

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

// --- Box: select pairs and add them to the party (not for guests, who can't edit) -------------
const picking = computed(() => props.kind === 'box' && !share.guest)
const picker = usePartyPicker()
const { selected, full, room } = picker

watch(() => attempts.activeId, picker.clear)

function addToParty() {
  encounters.addToParty(selected.value)
  picker.clear()
}

/** "3 in the box"; while selecting, "2 selected · 4 free slots"; "… · party is full". */
const summary = computed(() => {
  const base = page.value.summary(members.value.length)
  if (!picking.value || !members.value.length) return base
  if (selected.value.length) return picker.countText.value
  return room.value > 0 ? base : `${base} · party is full`
})

/** Box only: the teams' defensive type coverage. */
const coverageOpen = ref(false)
</script>

<template>
  <div
    class="pairs-page"
    :class="kind"
    role="tabpanel"
    :aria-labelledby="`attempt-tab-${attempts.activeId}`"
  >
    <header>
      <div>
        <h3>{{ page.title }}</h3>
        <p class="summary" aria-live="polite">{{ summary }}</p>
      </div>
      <div v-if="kind === 'box'" class="actions">
        <BaseButton
          v-if="picking && members.length"
          variant="primary"
          class="add"
          :disabled="!selected.length"
          @click="addToParty"
        >
          {{ picker.addLabel.value }}
        </BaseButton>
        <BaseButton class="coverage" @click="coverageOpen = true">Type coverage</BaseButton>
      </div>
    </header>

    <p v-if="!members.length" class="no-pairs">{{ page.empty }}</p>
    <PairGrid
      v-else-if="picking"
      :members="members"
      :player="0"
      :list-label="page.label"
      :selected="selected"
      :is-disabled="() => full"
      disabled-title="Party is full"
      free
      @toggle="picker.toggle"
    />
    <PairGrid
      v-else
      :members="members"
      :player="0"
      :list-label="page.label"
      :dead="kind === 'graveyard'"
      free
    />

    <CoverageDialog v-if="coverageOpen" @close="coverageOpen = false" />
  </div>
</template>

<style scoped>
header {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem 1rem;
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

.actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
}
</style>
