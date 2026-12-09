<script setup lang="ts">
import { computed, ref } from 'vue'
import { PARTY_LIMIT, useEncountersStore } from '@/stores/encounters'
import { useSettingsStore } from '@/stores/settings'
import BaseDialog from '../base/BaseDialog.vue'
import PairGrid from './PairGrid.vue'

/**
 * Picks boxed soul-link pairs to add to the party. Each pair shows both Pokémon as menu icons
 * (this player's first). Click to select several (up to the free party slots), then confirm:
 * emits `add` with the selected pairs' location slugs, in the order they were picked.
 */
defineProps<{
  /** The strip's player: their Pokémon is shown first in each pair. */
  player: 0 | 1
}>()

const emit = defineEmits<{
  add: [slugs: string[]]
  close: []
}>()

const store = useEncountersStore()
const settings = useSettingsStore()

// --- Selection --------------------------------------------------------------------------------
/** Selected pairs' slugs, in click order. */
const selected = ref<string[]>([])
/** Free party slots. */
const room = computed(() => PARTY_LIMIT - store.partyCount)
const full = computed(() => selected.value.length >= room.value)

const isSelected = (slug: string) => selected.value.includes(slug)

function toggle(slug: string) {
  if (isSelected(slug)) selected.value = selected.value.filter((s) => s !== slug)
  else if (!full.value) selected.value = [...selected.value, slug]
}

const confirmLabel = computed(() =>
  selected.value.length > 1 ? `Add ${selected.value.length} to party` : 'Add to party',
)

function confirm() {
  if (selected.value.length) emit('add', [...selected.value])
}
</script>

<template>
  <BaseDialog
    :title="`Add to ${settings.displayName(player)}'s party`"
    width="40rem"
    close-text="Cancel"
    :confirm="store.boxMembers.length > 0"
    :confirm-text="confirmLabel"
    :confirm-disabled="!selected.length"
    @confirm="confirm"
    @close="emit('close')"
  >
    <p v-if="!store.boxMembers.length" class="empty">No Pokémon in the box.</p>
    <PairGrid
      v-else
      :members="store.boxMembers"
      :player="player"
      list-label="Boxed Pokémon"
      :selected="selected"
      :is-disabled="() => full"
      disabled-title="Party is full"
      @toggle="toggle"
    />

    <template #footer>
      <span v-if="store.boxMembers.length" class="count" aria-live="polite">
        {{ selected.length }} selected · {{ room }} free {{ room === 1 ? 'slot' : 'slots' }}
      </span>
    </template>
  </BaseDialog>
</template>

<style scoped>
.empty {
  opacity: 0.7;
}

.count {
  flex: 1 1 0; /* the text wraps, rather than the buttons */
  font-size: var(--text-xs);
  opacity: 0.7;
  font-variant-numeric: tabular-nums;
}
</style>
