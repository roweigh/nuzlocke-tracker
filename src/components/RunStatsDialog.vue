<script setup lang="ts">
import { computed, onMounted, ref, useId } from 'vue'
import { runStats } from '@/data/runStats'
import { useEncountersStore } from '@/stores/encounters'
import { useSettingsStore } from '@/stores/settings'

/** The run's stats: encounters by status, blunders per player, and % alive of caught. */
const emit = defineEmits<{ close: [] }>()

const store = useEncountersStore()
const settings = useSettingsStore()
const dialog = ref<HTMLDialogElement | null>(null)
const uid = useId()

const stats = computed(() => runStats(Object.values(store.encounters)))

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

const alivePercent = computed(() =>
  stats.value.aliveOfCaught === null ? null : Math.round(stats.value.aliveOfCaught * 100),
)

const pct = (r: Row) => (r.max ? (r.value / r.max) * 100 : 0)

onMounted(() => dialog.value?.showModal())
</script>

<template>
  <dialog ref="dialog" class="dialog" :aria-labelledby="`${uid}-title`" @close="emit('close')">
    <div class="body">
      <h3 :id="`${uid}-title`">Run stats</h3>

      <p v-if="!stats.total" class="empty">No encounters yet.</p>

      <template v-else>
        <section class="section" data-section="encounters">
          <h4>
            <strong>{{ stats.total }}</strong>
            {{ stats.total === 1 ? 'encounter' : 'encounters' }}
          </h4>
          <div
            v-for="r in encounterRows"
            :key="r.key"
            class="row"
            :class="r.tone"
            :data-stat="r.key"
          >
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

        <section v-if="blunderRows.length" class="section" data-section="blunders">
          <h4>Blunders</h4>
          <div v-for="r in blunderRows" :key="r.key" class="row" :class="r.tone" :data-stat="r.key">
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

      <div class="actions">
        <button type="button" class="close" @click="emit('close')">Close</button>
      </div>
    </div>
  </dialog>
</template>

<style scoped>
.dialog {
  width: min(26rem, calc(100vw - 2rem));
  max-height: calc(100dvh - 2rem);
  margin: auto; /* base.css resets margin to 0, which would undo the browser's centering */
  overflow-y: auto;
  padding: 0;
  border: 1px solid var(--color-border);
  border-radius: 10px;
  background: var(--color-background);
  color: var(--color-text);
}

.dialog::backdrop {
  background: rgb(0 0 0 / 0.5);
}

.body {
  display: flex;
  flex-direction: column;
  gap: 1rem;
  padding: 1.25rem;
}

h3 {
  font-size: 1.1rem;
  font-weight: 600;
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
  font-size: 0.95rem;
  font-weight: 600;
}

/* Label | bar | count. */
.row {
  display: grid;
  grid-template-columns: 5.5rem 1fr 2rem;
  align-items: center;
  gap: 0.6rem;
  font-size: 0.9rem;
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
  font-size: 0.95rem;
}

.alive-of-caught strong {
  font-size: 1.5rem;
  font-variant-numeric: tabular-nums;
}

.actions {
  display: flex;
  justify-content: flex-end;
}

.close {
  padding: 0.4rem 0.9rem;
  border: 1px solid var(--color-border);
  border-radius: 6px;
  background: var(--color-background-soft);
  color: var(--color-text);
  font: inherit;
  cursor: pointer;
}
</style>
