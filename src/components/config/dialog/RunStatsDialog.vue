<script setup lang="ts">
import { computed, ref } from 'vue'
import { runStats } from '@/data/runStats'
import { useAttemptsStore } from '@/stores/attempts'
import { useEncountersStore } from '@/stores/encounters'
import { useSettingsStore } from '@/stores/settings'
import BaseDialog from '../../base/BaseDialog.vue'
import BaseToggle from '../../base/BaseToggle.vue'

/**
 * Stats: encounters by status, blunders per player, and % alive of caught. A toggle switches
 * between the selected run and all runs combined (global).
 */
const emit = defineEmits<{ close: [] }>()

const store = useEncountersStore()
const attempts = useAttemptsStore()
const settings = useSettingsStore()

type Scope = 'run' | 'all'
const scope = ref<Scope>('run')
const scopes = computed<{ value: Scope; label: string }[]>(() => [
  { value: 'run', label: attempts.active.name },
  { value: 'all', label: 'All runs' },
])

const runCount = computed(() => attempts.attempts.length)

const stats = computed(() =>
  runStats(scope.value === 'run' ? Object.values(store.encounters) : store.allEncounters),
)

interface Row {
  key: string
  label: string
  value: number
  max: number
  tone: 'alive' | 'dead' | 'missed' | 'blunder'
}

/** Only stats above 0 get a row. */
const nonZero = (rows: Row[]) => rows.filter((r) => r.value > 0)

const encounterRows = computed(() => {
  const s = stats.value
  return nonZero([
    { key: 'alive', label: 'Alive', value: s.alive, max: s.total, tone: 'alive' },
    { key: 'dead', label: 'Dead', value: s.dead, max: s.total, tone: 'dead' },
    { key: 'missed', label: 'Missed', value: s.missed, max: s.total, tone: 'missed' },
  ])
})

const blunderRows = computed(() => {
  const s = stats.value
  return nonZero([
    {
      key: 'p1',
      label: settings.displayName(0),
      value: s.blunders.p1,
      max: s.dead,
      tone: 'blunder',
    },
    {
      key: 'p2',
      label: settings.displayName(1),
      value: s.blunders.p2,
      max: s.dead,
      tone: 'blunder',
    },
    { key: 'shared', label: 'Both', value: s.blunders.shared, max: s.dead, tone: 'blunder' },
  ])
})

const sections = computed(() => [
  { key: 'encounters', rows: encounterRows.value },
  ...(blunderRows.value.length ? [{ key: 'blunders', rows: blunderRows.value }] : []),
])

const alivePercent = computed(() =>
  stats.value.aliveOfCaught === null ? null : Math.round(stats.value.aliveOfCaught * 100),
)

const pct = (r: Row) => (r.max ? (r.value / r.max) * 100 : 0)
</script>

<template>
  <BaseDialog title="Stats" width="26rem" @close="emit('close')">
    <!-- This run / all runs -->
    <BaseToggle v-model="scope" name="scope" label="Stats for" :options="scopes" small />

    <p v-if="!stats.total" class="empty">No encounters yet.</p>

    <template v-else>
      <section v-for="s in sections" :key="s.key" class="section" :data-section="s.key">
        <h4 v-if="s.key === 'encounters'">
          <strong>{{ stats.total }}</strong>
          {{ stats.total === 1 ? 'encounter' : 'encounters' }}
          <span v-if="scope === 'all'" class="runs">
            across {{ runCount }} {{ runCount === 1 ? 'run' : 'runs' }}
          </span>
        </h4>
        <h4 v-else>Blunders</h4>
        <div v-for="r in s.rows" :key="r.key" class="row" :class="r.tone" :data-stat="r.key">
          <span class="label">{{ r.label }}</span>
          <span
            class="bar"
            role="progressbar"
            :aria-label="`${r.label} ${r.value} of ${r.max}`"
            :aria-valuenow="r.value"
            aria-valuemin="0"
            :aria-valuemax="r.max"
          >
            <span class="fill" :style="{ width: `${pct(r)}%` }" />
          </span>
          <span class="value">{{ r.value }}</span>
        </div>
      </section>

      <p v-if="alivePercent !== null" class="alive-of-caught">
        <strong>{{ alivePercent }}%</strong> alive of caught
      </p>
    </template>
  </BaseDialog>
</template>

<style scoped>
.runs {
  font-weight: 400;
  opacity: 0.7;
}

.empty {
  opacity: 0.7;
}

.section {
  display: flex;
  flex-direction: column;
  gap: 0.4rem;
}

h4 {
  font-size: var(--text-md);
  font-weight: 600;
}

/* Label | bar | count. */
.row {
  display: grid;
  grid-template-columns: 5.5rem 1fr 2rem;
  align-items: center;
  gap: 0.6rem;
  font-size: var(--text-sm);
}

.label {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.value {
  text-align: right;
  font-variant-numeric: tabular-nums;
  font-weight: 600;
}

.bar {
  height: 0.6rem;
  overflow: hidden;
  border-radius: 999px;
  background: var(--color-background-mute);
}

.fill {
  display: block;
  height: 100%;
  border-radius: inherit;
  background: var(--tone);
}

.row.alive {
  --tone: hsl(150, 60%, 35%);
}

.row.dead,
.row.blunder {
  --tone: hsl(0, 65%, 48%);
}

.row.missed {
  --tone: hsl(0, 0%, 55%);
}

.alive-of-caught {
  font-size: var(--text-md);
}

.alive-of-caught strong {
  font-size: var(--text-xl);
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}
</style>
