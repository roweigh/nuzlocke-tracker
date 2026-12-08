<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { formatSlug, getPokemonTypes, iconUrl } from '@/api/pokeapi'
import { suggestTeams, type SuggestedTeam } from '@/data/teamSuggestions'
import { TYPES } from '@/data/typeChart'
import { useEncountersStore } from '@/stores/encounters'
import { useSettingsStore, type TeamRanking } from '@/stores/settings'
import { useShareStore } from '@/stores/share'
import BaseButton from '../../base/BaseButton.vue'
import BaseDialog from '../../base/BaseDialog.vue'
import BaseToggle from '../../base/BaseToggle.vue'
import TypeChips from '../../TypeChips.vue'

/**
 * Suggested parties that satisfy the dupe primary-type clause (largest size possible), ranked by
 * closest to the current party, defensive coverage, or (if the run settings allow it) highest level.
 * "Use this team" makes it the party and boxes the rest.
 */
const emit = defineEmits<{ close: [] }>()

const store = useEncountersStore()
const settings = useSettingsStore()
/** Guests (viewing a shared run signed out) can look but not change the party. */
const share = useShareStore()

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

const rankings = computed(() =>
  RANKINGS.filter((r) => r.value !== 'level' || settings.levelRanking),
)

// The choice is saved with the run (guests can switch it, but only for themselves).
const guestRanking = ref<TeamRanking | null>(null)
const ranking = computed<TeamRanking>({
  get() {
    const picked = (share.guest && guestRanking.value) || settings.teamRanking
    return picked === 'level' && !settings.levelRanking ? 'closest' : picked
  },
  set(value) {
    if (share.guest) guestRanking.value = value
    else settings.teamRanking = value
  },
})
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
</script>

<template>
  <BaseDialog title="Suggested teams" width="52rem" scroll-content @close="emit('close')">
    <BaseToggle
      v-model="ranking"
      name="team-ranking"
      label="Rank teams by"
      :options="rankings"
      small
    />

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
      <p v-if="coverage && typesFailed" class="hint">
        Types for {{ typesFailed }} Pokémon couldn't be loaded; they count as resisting nothing.
      </p>

      <!-- Keyed so that changing the ranking starts again from the top. -->
      <ol :key="ranking" class="teams">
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
          <span v-if="closest && partySlugs.length" class="kept" title="Pairs already in the party">
            Keeps {{ team.kept }} of {{ partySlugs.length }}
          </span>
          <span v-if="coverage && team.coverage" class="coverage" :title="uncoveredTitle(team)">
            {{ resistsText(team) }}
          </span>
          <span class="level" title="Total level">Σ Lv {{ team.totalLevel }}</span>
          <span v-if="isCurrent(team.slugs)" class="current">Current party</span>
          <BaseButton
            v-else-if="!share.guest"
            variant="primary"
            class="use"
            @click="useTeam(team.slugs)"
          >
            Use this team
          </BaseButton>
        </li>
      </ol>
    </template>
  </BaseDialog>
</template>

<style scoped>
.summary {
  font-size: var(--text-sm);
}

.coverage {
  white-space: nowrap;
  font-size: var(--text-xs);
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

.empty {
  opacity: 0.7;
}

/* Only the teams scroll, not the dialog around them. */
.teams {
  display: flex;
  flex-direction: column;
  gap: 0.4rem;
  margin: 0;
  padding: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
  scrollbar-color: var(--color-border) transparent;
  scrollbar-width: thin;
  list-style: none;
}

/* Too short to fit everything around the list: the dialog scrolls too. */
@media (max-height: 29.99rem) {
  .teams {
    flex: none;
    max-height: 12rem;
    overscroll-behavior: auto;
  }
}

/* [rank] [pairs…] [Σ level] [Use] */
.team {
  display: flex;
  flex: none;
  align-items: center;
  gap: 0.75rem;
  padding: 0.35rem 0.6rem;
  border: 1px solid var(--color-border);
  border-radius: 8px;
  background: var(--color-background-soft);
}

.rank {
  min-width: 1.2rem;
  font-weight: 600;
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

/* Room for the widest type ("Fighting"), so every pair is the same width and they line up. */
.mon-type {
  min-width: 4.5rem;
}

.ranking {
  opacity: 0.65;
}

.kept {
  white-space: nowrap;
  font-size: var(--text-xs);
  font-weight: 600;
}

.level {
  white-space: nowrap;
  font-size: var(--text-sm);
  font-variant-numeric: tabular-nums;
  opacity: 0.8;
}

.current {
  white-space: nowrap;
  font-size: var(--text-xs);
  font-style: italic;
  opacity: 0.6;
}

/* Narrow screens: the pairs take the full width, with everything else on a line below. */
@media (max-width: 640px) {
  .team {
    flex-wrap: wrap;
    justify-content: flex-end;
    gap: 0.5rem 0.75rem;
  }

  .pairs {
    order: -1;
    flex: 1 0 100%;
  }

  .rank {
    margin-right: auto;
  }
}
</style>
