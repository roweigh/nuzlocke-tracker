<script setup lang="ts">
import { computed, onMounted, ref, useId, watch } from 'vue'
import { formatSlug, getPokemonTypes, iconUrl } from '@/api/pokeapi'
import { suggestTeams, type SuggestedTeam } from '@/data/teamSuggestions'
import { TYPES } from '@/data/typeChart'
import { useEncountersStore } from '@/stores/encounters'
import { useSettingsStore, type TeamRanking } from '@/stores/settings'
import { useShareStore } from '@/stores/share'
import TypeChips from './TypeChips.vue'

/**
 * Suggested parties that satisfy the dupe primary-type clause (largest size possible), ranked by
 * highest level, closest to the current party, or defensive coverage. "Use this team" makes it the
 * party and boxes the rest.
 */
const emit = defineEmits<{ close: [] }>()

const store = useEncountersStore()
const settings = useSettingsStore()
/** Guests (viewing a shared run signed out) can look but not change the party. */
const share = useShareStore()
const dialog = ref<HTMLDialogElement | null>(null)
const uid = useId()

const candidates = computed(() =>
  Object.entries(store.encounters).map(([slug, encounter]) => ({ slug, encounter })),
)
const hasCandidates = computed(() => candidates.value.some((c) => c.encounter.status === 'caught'))

const partySlugs = computed(() => store.partyMembers.map((m) => m.slug))

const RANKINGS = [
  { value: 'level', label: 'Highest level', summary: 'highest level' },
  { value: 'closest', label: 'Closest to party', summary: 'closest to party' },
  { value: 'coverage', label: 'Defensive coverage', summary: 'defensive coverage' },
] as const satisfies readonly { value: TeamRanking; label: string; summary: string }[]

// The choice is saved with the run (guests can switch it, but only for themselves).
const ranking = ref<TeamRanking>(settings.teamRanking)
watch(ranking, (value) => {
  if (!share.guest) settings.teamRanking = value
})
watch(
  () => settings.teamRanking,
  (value) => (ranking.value = value),
)
const closest = computed(() => ranking.value === 'closest')
const coverage = computed(() => ranking.value === 'coverage')
const rankingSummary = computed(() => RANKINGS.find((r) => r.value === ranking.value)!.summary)

// --- Full types, for defensive coverage (encounters only keep the primary type) ---------------
const fullTypes = ref(new Map<number, string[]>())
const typesLoading = ref(false)
const typesFailed = ref(0)

/** Species of every caught Pokémon that counts towards a team. */
const caughtSpecies = computed(() => {
  const ids = new Set<number>()
  for (const { encounter } of candidates.value) {
    if (encounter.status !== 'caught') continue
    for (const i of settings.players) {
      const p = encounter.players[i]
      if (p) ids.add(p.speciesId)
    }
  }
  return [...ids]
})

watch(
  [coverage, caughtSpecies],
  async ([on, ids]) => {
    const missing = ids.filter((id) => !fullTypes.value.has(id))
    if (!on || !missing.length) return
    typesLoading.value = true
    const loaded = await Promise.allSettled(missing.map((id) => getPokemonTypes(id)))
    const next = new Map(fullTypes.value)
    let failed = 0
    loaded.forEach((r, i) => {
      if (r.status === 'fulfilled')
        next.set(
          missing[i]!,
          r.value.map((t) => t.name),
        )
      else failed++
    })
    fullTypes.value = next
    typesFailed.value = failed
    typesLoading.value = false
  },
  { immediate: true },
)

const result = computed(() =>
  suggestTeams(candidates.value, {
    players: settings.players,
    rank: ranking.value,
    party: partySlugs.value,
    typesOf: (id) => fullTypes.value.get(id),
  }),
)

/** "Resists 15/17", or one count per player in a soul link ("Resists 15 · 14 /17"). */
const resistsText = (team: SuggestedTeam) =>
  `Resists ${team.coverage!.resisted.join(' · ')}/${TYPES.length}`

/** The attacking types a team is weak to and doesn't resist. */
function uncoveredTitle(team: SuggestedTeam) {
  const lines = team.coverage!.uncovered.map((types, i) => {
    const who = settings.soulLink ? `${settings.displayName(settings.players[i]!)}: ` : ''
    return `${who}${types.length ? types.map(formatSlug).join(', ') : 'none'}`
  })
  return ['Weak to, with no resist:', ...lines].join('\n')
}

/** "6-pair teams" in a soul link, "6-Pokémon teams" otherwise. */
const unit = computed(() => (settings.soulLink ? 'pair' : 'Pokémon'))

const countText = computed(() =>
  result.value.capped ? `${result.value.count.toLocaleString()}+` : String(result.value.count),
)

/** The current party, to mark a suggestion that matches it. */
const partyKey = computed(() =>
  store.partyMembers
    .map((m) => m.slug)
    .sort()
    .join('|'),
)
const isCurrent = (slugs: string[]) => [...slugs].sort().join('|') === partyKey.value

/** The active players' Pokémon in a pair (one each). */
const monsOf = (slug: string) =>
  settings.players.map((i) => store.get(slug)?.players[i] ?? null).filter((p) => !!p)

const typeChip = (type: string | undefined) => (type ? [{ name: type, id: 0 }] : [])

function useTeam(slugs: string[]) {
  store.setParty(slugs)
  emit('close')
}

onMounted(() => dialog.value?.showModal())
</script>

<template>
  <dialog ref="dialog" class="dialog" :aria-labelledby="`${uid}-title`" @close="emit('close')">
    <div class="body">
      <h3 :id="`${uid}-title`">Suggested teams</h3>

      <div class="toggle" role="radiogroup" aria-label="Rank teams by">
        <label v-for="r in RANKINGS" :key="r.value" :class="{ checked: ranking === r.value }">
          <input v-model="ranking" type="radio" name="team-ranking" :value="r.value" />
          {{ r.label }}
        </label>
      </div>

      <p v-if="!hasCandidates" class="empty">Catch some Pokémon first.</p>
      <p v-else-if="coverage && typesLoading" class="empty">Loading types…</p>
      <p v-else-if="!result.teams.length" class="empty">
        No valid team: every combination repeats a primary type.
      </p>

      <template v-else>
        <p class="summary">
          <strong>{{ countText }}</strong> valid {{ result.size }}-{{ unit }}
          {{ result.count === 1 ? 'team' : 'teams' }}, no repeated primary types
          <span class="ranking"> · ranked by {{ rankingSummary }} </span>
        </p>
        <p v-if="coverage && typesFailed" class="note">
          Types for {{ typesFailed }} Pokémon couldn't be loaded; they count as resisting nothing.
        </p>

        <ol class="teams">
          <li v-for="(team, n) in result.teams" :key="team.slugs.join('|')" class="team">
            <span class="rank">{{ n + 1 }}</span>
            <ul class="pairs">
              <li
                v-for="slug in team.slugs"
                :key="slug"
                class="pair"
                :title="store.get(slug)?.nickname"
              >
                <span v-for="(p, i) in monsOf(slug)" :key="i" class="mon">
                  <img
                    :src="iconUrl(p!.speciesId)"
                    :alt="formatSlug(p!.species)"
                    :title="formatSlug(p!.species)"
                    width="40"
                    height="30"
                  />
                  <TypeChips class="mon-type" :types="typeChip(p!.primaryType)" />
                </span>
              </li>
            </ul>
            <span
              v-if="closest && partySlugs.length"
              class="kept"
              title="Pairs already in the party"
            >
              Keeps {{ team.kept }} of {{ partySlugs.length }}
            </span>
            <span v-if="coverage && team.coverage" class="coverage" :title="uncoveredTitle(team)">
              {{ resistsText(team) }}
            </span>
            <span class="level" title="Total level">Σ Lv {{ team.totalLevel }}</span>
            <span v-if="isCurrent(team.slugs)" class="current">Current party</span>
            <button v-else-if="!share.guest" type="button" class="use" @click="useTeam(team.slugs)">
              Use this team
            </button>
          </li>
        </ol>
      </template>

      <div class="actions">
        <button type="button" class="close" @click="emit('close')">Close</button>
      </div>
    </div>
  </dialog>
</template>

<style scoped>
.dialog {
  width: min(52rem, calc(100vw - 2rem));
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
  gap: 0.9rem;
  padding: 1.25rem;
}

h3 {
  font-size: 1.1rem;
  font-weight: 600;
}

.empty,
/* How the teams are ranked: segmented toggle. */
.toggle {
  display: flex;
  margin-top: 0.15rem;
}

.toggle label {
  flex: 1;
  position: relative;
  padding: 0.35rem 0.75rem;
  border: 1px solid var(--color-border);
  background: var(--color-background-soft);
  font-size: 0.9rem;
  text-align: center;
  cursor: pointer;
  user-select: none;
}

.toggle label + label {
  border-left: 0;
}

.toggle label:first-child {
  border-radius: 6px 0 0 6px;
}

.toggle label:last-child {
  border-radius: 0 6px 6px 0;
}

.toggle label.checked {
  background: hsla(160, 100%, 30%, 1);
  color: #fff;
  font-weight: 600;
}

.toggle label:has(input:focus-visible) {
  outline: 2px solid hsla(160, 100%, 37%, 1);
  outline-offset: 2px;
}

.toggle input {
  position: absolute;
  opacity: 0;
  pointer-events: none;
}

.summary {
  font-size: 0.9rem;
}

.note {
  font-size: 0.85rem;
  opacity: 0.75;
}

.coverage {
  white-space: nowrap;
  font-size: 0.8rem;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

.empty {
  opacity: 0.7;
}

.teams {
  display: flex;
  flex-direction: column;
  gap: 0.4rem;
  margin: 0;
  padding: 0;
  list-style: none;
}

/* [rank] [pairs…] [Σ level] [Use] */
.team {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  padding: 0.35rem 0.6rem;
  border: 1px solid var(--color-border);
  border-radius: 8px;
  background: var(--color-background-soft);
}

.rank {
  min-width: 1.2rem;
  font-weight: 700;
  opacity: 0.6;
  font-variant-numeric: tabular-nums;
}

.pairs {
  display: flex;
  flex: 1;
  flex-wrap: wrap;
  gap: 0.35rem;
  margin: 0;
  padding: 0;
  list-style: none;
}

/* One soul-link pair: both players' Pokémon stacked. */
.pair {
  display: flex;
  flex-direction: column;
  gap: 0.1rem;
  padding: 0.15rem 0.25rem;
  border-radius: 6px;
  background: var(--color-background-mute);
}

.mon {
  display: flex;
  align-items: center;
  gap: 0.15rem;
}

.mon img {
  image-rendering: pixelated;
}

.mon-type :deep(.type) {
  font-size: 0.55rem;
}

.ranking {
  opacity: 0.65;
}

.kept {
  white-space: nowrap;
  font-size: 0.8rem;
  font-weight: 600;
}

.level {
  white-space: nowrap;
  font-size: 0.85rem;
  font-variant-numeric: tabular-nums;
  opacity: 0.8;
}

.use,
.close {
  padding: 0.35rem 0.8rem;
  border: 1px solid var(--color-border);
  border-radius: 6px;
  background: var(--color-background);
  color: var(--color-text);
  font: inherit;
  font-size: 0.85rem;
  white-space: nowrap;
  cursor: pointer;
}

.use {
  border-color: transparent;
  background: hsla(160, 100%, 30%, 1);
  color: #fff;
}

.current {
  white-space: nowrap;
  font-size: 0.8rem;
  font-style: italic;
  opacity: 0.6;
}

.actions {
  display: flex;
  justify-content: flex-end;
}
</style>
