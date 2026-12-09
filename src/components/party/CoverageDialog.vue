<script setup lang="ts">
import { computed, ref } from 'vue'
import { formatSlug } from '@/api/pokeapi'
import { useFullTypes } from '@/composables/useFullTypes'
import {
  defensiveCoverage,
  isUncovered,
  stackedWeaknesses,
  suggestTypes,
  type CoverageCell,
} from '@/data/defensiveCoverage'
import { TYPES } from '@/data/typeChart'
import { useEncountersStore } from '@/stores/encounters'
import { useSettingsStore } from '@/stores/settings'
import BaseDialog from '../base/BaseDialog.vue'
import BaseToggle from '../base/BaseToggle.vue'
import TypeChips from '../TypeChips.vue'

/**
 * Defensive type coverage of each player's team: for every attacking type, how many of them are
 * weak to it and how many resist it (or are immune), as bars either side of the type. Offence
 * isn't shown: moves don't have to match a Pokémon's own types.
 */
const emit = defineEmits<{ close: [] }>()

const store = useEncountersStore()
const settings = useSettingsStore()

/** Each player's team ("Your team" when it's just you; "Roy's team" in a soul link). */
const groups = computed(() =>
  settings.players.map((player) => {
    const subject = settings.soulLink ? `${settings.displayName(player)}'s team` : 'Your team'
    return {
      key: String(player),
      label: subject,
      subject,
      mons: store.partyMembers
        .map(({ encounter }) => ({ nickname: encounter.nickname, mon: encounter.players[player] }))
        .filter((m) => !!m.mon),
    }
  }),
)

const selectedKey = ref(groups.value[0]!.key)
const group = computed(
  () => groups.value.find((g) => g.key === selectedKey.value) ?? groups.value[0]!,
)
/** Mid-sentence: "your team", "Roy's team". */
const subjectInText = computed(() => group.value.subject.replace(/^Your/, 'your'))
const options = computed(() => groups.value.map((g) => ({ value: g.key, label: g.label })))

const speciesIds = computed(() => [
  ...new Set(groups.value.flatMap((g) => g.mons.map((m) => m.mon!.speciesId))),
])
const { typesOf, loading, failed } = useFullTypes(speciesIds)

/** The group's Pokémon with known types. */
const known = computed(() =>
  group.value.mons
    .map(({ nickname, mon }) => ({
      name: nickname || formatSlug(mon!.species),
      types: typesOf(mon!.speciesId) ?? [],
    }))
    .filter((m) => m.types.length),
)

const coverage = computed(() => defensiveCoverage(known.value))

const resisting = (c: CoverageCell) => c.resist.length + c.immune.length

/** Types that matter to this group: its weaknesses first, then its resistances. */
const rows = computed(() => {
  const all = TYPES.map((type) => ({ type, cell: coverage.value[type] }))
  return [
    ...all.filter((r) => r.cell.weak.length),
    ...all.filter((r) => !r.cell.weak.length && resisting(r.cell)),
  ]
})

const holes = computed(() => TYPES.filter((t) => isUncovered(coverage.value[t])))
const unresisted = computed(() => TYPES.filter((t) => !resisting(coverage.value[t])).length)
const suggestions = computed(() => suggestTypes(holes.value))
/** Types that threaten several of the team with nobody to switch in. */
const stacked = computed(() => stackedWeaknesses(coverage.value))

/** What goes after the i-th of n listed types: ", ", ` ${last} ` before the final one, or nothing. */
const separator = (i: number, n: number, last: string) =>
  i < n - 2 ? ', ' : i === n - 2 ? ` ${last} ` : ''

/** Percentage of the group's Pokémon (the bar's length). */
const share = (n: number) => Math.round((n / known.value.length) * 100)

/** Who's weak, with 4× marked: "Gyra (4×), Excadrill". */
const weakTitle = (c: CoverageCell) =>
  c.weak.map((name) => (c.quad.includes(name) ? `${name} (4×)` : name)).join(', ')

function title(names: string[], immune: string[] = []) {
  return [names.join(', '), immune.length ? `Immune: ${immune.join(', ')}` : '']
    .filter(Boolean)
    .join('\n')
}

const chip = (name: string) => [{ name, id: 0 }]
</script>

<template>
  <BaseDialog title="Defensive coverage" width="46rem" scroll-content @close="emit('close')">
    <BaseToggle
      v-if="options.length > 1"
      v-model="selectedKey"
      name="coverage-group"
      label="Show"
      :options="options"
      small
    />

    <div class="coverage">
      <p v-if="loading" class="hint">Loading types…</p>
      <p v-else-if="!known.length" class="hint">No Pokémon in {{ subjectInText }}.</p>

      <template v-else>
        <p class="summary">
          {{ group.subject }} has <strong>no</strong> resistances for
          <strong class="big">{{ unresisted }}</strong> {{ unresisted === 1 ? 'type' : 'types' }}
        </p>

        <div class="chart" role="table" aria-label="Weaknesses and resistances by attacking type">
          <div class="row head" role="row">
            <span role="columnheader" class="left">Weaknesses</span>
            <span role="columnheader" class="mid">Types</span>
            <span role="columnheader" class="right">Resistances</span>
          </div>
          <div v-for="{ type, cell } in rows" :key="type" class="row" role="row" :data-type="type">
            <span role="cell" class="left" :title="weakTitle(cell)">
              <span v-if="cell.weak.length" class="track">
                <span class="count weak-count">{{ cell.weak.length }}</span>
                <span class="bar weak" :style="{ '--share': share(cell.weak.length) / 100 }" />
              </span>
            </span>
            <span role="cell" class="mid">
              <TypeChips :types="chip(type)" />
            </span>
            <span role="cell" class="right" :title="title(cell.resist, cell.immune)">
              <span v-if="resisting(cell)" class="track">
                <span class="bar resist" :style="{ '--share': share(resisting(cell)) / 100 }" />
                <span class="count resist-count">{{ resisting(cell) }}</span>
              </span>
            </span>
          </div>
        </div>

        <p v-if="stacked.length" class="advice wary">
          Be very wary of
          <template v-for="(t, i) in stacked" :key="t">
            <TypeChips :types="chip(t)" />{{ separator(i, stacked.length, 'and') }}
          </template>
          types.
        </p>
        <p v-if="suggestions.length" class="advice suggest">
          You should add some
          <template v-for="(t, i) in suggestions" :key="t">
            <TypeChips :types="chip(t)" />{{ separator(i, suggestions.length, 'or') }}
          </template>
          types to {{ subjectInText }} to improve its coverage.
        </p>
      </template>

      <p v-if="failed" class="hint">
        Types for {{ failed }} Pokémon couldn't be loaded; they're left out.
      </p>
    </div>
  </BaseDialog>
</template>

<style scoped>
.coverage {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.75rem;
  text-align: center;
}

.hint {
  font-size: var(--text-sm);
  opacity: 0.7;
}

.summary {
  font-size: var(--text-sm);
}

.summary .big {
  font-size: var(--text-lg);
}

/* Weaknesses | type | resistances: bars grow outwards from the types in the middle. */
.chart {
  display: grid;
  grid-template-columns: 1fr auto 1fr;
  gap: 0.3rem 0.5rem;
  width: 100%;
  font-variant-numeric: tabular-nums;
}

.row {
  display: contents;
}

.left,
.right {
  display: flex;
  align-items: center;
}

.left {
  justify-content: flex-end;
}

.head span {
  font-size: var(--text-xs);
  font-weight: 700;
  letter-spacing: 0.05em;
  text-transform: uppercase;
}

.head .mid {
  padding-inline: 1rem;
  border-inline: 1px solid var(--color-border);
}

.head .left {
  padding-right: 0.25rem;
}

/* A bar with its count just past its end. The longest bar (every Pokémon in the group) is
   --bar-max; the track leaves room for the count, so the columns line up. */
.track {
  --bar-max: min(12rem, 20vw);
  display: flex;
  align-items: center;
  gap: 0.6rem;
  width: calc(var(--bar-max) + 2.5rem);
}

.left .track {
  justify-content: flex-end;
}

.bar {
  width: calc(var(--bar-max) * var(--share));
  height: 0.55rem;
  border-radius: 999px;
}

.bar.weak {
  background: var(--color-error);
}

.bar.resist {
  background: hsl(80, 75%, 45%);
}

.count {
  white-space: nowrap;
  font-size: var(--text-xs);
  font-weight: 700;
}

/* The type chips sit centred in a column as wide as the widest ("Fighting"). */
.mid {
  display: flex;
  justify-content: center;
  min-width: 4.5rem;
}

/* The lines under the chart: a stacked weakness to watch out for, and types to add. */
.advice {
  max-width: 24rem;
  font-size: var(--text-sm);
  line-height: 1.8;
}

.advice.wary {
  font-weight: 600;
}

/* Right under the warning: one block of advice. */
.advice.wary + .advice {
  margin-top: -0.75rem;
}
</style>
