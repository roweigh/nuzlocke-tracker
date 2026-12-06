<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch, watchEffect } from 'vue'
import { mdiAccountGroup, mdiChartBar, mdiCog, mdiShareVariant } from '@mdi/js'
import {
  formatSlug,
  getRegion,
  idFromUrl,
  listSpecies,
  type NamedResource,
  type Region,
} from '@/api/pokeapi'
import { B2W2_PROGRESSION } from '@/data/progression/b2w2'
import { orderLocations } from '@/data/progression/order'
import { STARTER_NAME, STARTER_SLUG } from '@/data/progression/starter'
import { B2W2_LEVEL_CAPS, type LevelCap } from '@/data/progression/b2w2LevelCaps'
import { TYPE_COLORS } from '@/data/typeColors'
import AttemptTabs from '@/components/AttemptTabs.vue'
import LevelCapRow from '@/components/LevelCapRow.vue'
import LocationRow from '@/components/LocationRow.vue'
import PartyStrip from '@/components/PartyStrip.vue'
import RunSettingsDialog from '@/components/RunSettingsDialog.vue'
import RunStatsDialog from '@/components/RunStatsDialog.vue'
import ShareDialog from '@/components/ShareDialog.vue'
import TeamSuggestDialog from '@/components/TeamSuggestDialog.vue'
import { useEncountersStore } from '@/stores/encounters'
import { useProgressStore } from '@/stores/progress'
import { useAttemptsStore } from '@/stores/attempts'
import { useSettingsStore } from '@/stores/settings'
import { useShareStore } from '@/stores/share'
import { useAuthStore } from '@/stores/auth'

const REGION_ID = 5

const encounters = useEncountersStore()
const progress = useProgressStore()
const settings = useSettingsStore()
const attempts = useAttemptsStore()
const share = useShareStore()
const auth = useAuthStore()

const shareOpen = ref(false)
// Opening a shared run (or reconnecting) while signed out: show the sign-in prompt.
watch(
  () => share.needsSignIn,
  (needed) => {
    if (needed) shareOpen.value = true
  },
)

/** The shared-run pill: Live, Saving…, Offline · N unsaved, … */
const pillText = computed(() => {
  if (share.guest && share.status === 'live') return 'Guest · view only'
  switch (share.status) {
    case 'live':
      return share.unsaved ? 'Saving…' : 'Live'
    case 'connecting':
      return 'Connecting…'
    case 'offline':
      return share.unsaved ? `Offline · ${share.unsaved} unsaved` : 'Offline'
    default:
      return 'Not connected'
  }
})
/** The next boss; their type specialty is left out of randomized runs (it doesn't hold). */
const nextCapTitle = computed(() => {
  const cap = progress.nextCap
  if (!cap) return ''
  const base = `${cap.label} · ${cap.name}`
  return settings.randomized ? base : `${base} (${formatSlug(cap.specialty)})`
})
const settingsOpen = ref(false)
const statsOpen = ref(false)
const suggestOpen = ref(false)

// Single-player runs have only the left party strip; the page reserves space for one side.
watchEffect(() => document.body.classList.toggle('solo', !settings.soulLink))
onUnmounted(() => document.body.classList.remove('solo'))

/** Level-cap milestones, keyed by the story location they follow. */
const capsAfter = new Map<string, LevelCap[]>()
for (const cap of B2W2_LEVEL_CAPS) {
  capsAfter.set(cap.after, [...(capsAfter.get(cap.after) ?? []), cap])
}

const region = ref<Region | null>(null)
const loading = ref(false)
const error = ref<string | null>(null)

function toItems(order: string[]) {
  const locations: NamedResource[] = region.value?.locations ?? []
  return orderLocations(locations, order).map((l) => ({
    id: idFromUrl(l.url),
    slug: l.name,
    name: formatSlug(l.name).replace(/^Unova /, ''),
  }))
}

/** Every location in one list: the starter, then the story, then post-game. */
const items = computed(() => [
  { id: STARTER_SLUG, slug: STARTER_SLUG, name: STARTER_NAME },
  ...toItems([...new Set([...B2W2_PROGRESSION.story, ...B2W2_PROGRESSION.postGame])]),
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
  // Join a `?run=` share link, or reconnect to the shared run this browser was in.
  share.init()
})
</script>

<template>
  <section>
    <div class="party-strips">
      <PartyStrip :player="0" />
      <PartyStrip v-if="settings.soulLink" :player="1" />
    </div>

    <p v-if="error" class="error">
      {{ error }}
      <button @click="load">Retry</button>
    </p>
    <p v-else-if="loading">Loading…</p>

    <template v-if="region">
      <div class="title-row">
        <h2 class="run-name">{{ settings.runName }}</h2>
        <span
          v-if="progress.nextCap"
          class="next-cap"
          :class="{ 'no-type': settings.randomized }"
          :style="{ '--type': TYPE_COLORS[progress.nextCap.specialty] ?? '#888' }"
          :title="nextCapTitle"
          aria-live="polite"
        >
          Next cap · Lv {{ progress.nextCap.level }} · {{ progress.nextCap.name }}
        </span>
        <span v-else class="next-cap done" aria-live="polite">All caps cleared</span>
        <button
          v-if="share.shareId"
          type="button"
          class="live-pill"
          :class="[
            share.status,
            { saving: share.status === 'live' && share.unsaved, guest: share.guest },
          ]"
          :title="share.error ?? 'Shared run: click for the link'"
          @click="shareOpen = true"
        >
          <span class="dot" aria-hidden="true" />{{ pillText }}
        </button>
        <span class="title-actions">
          <button
            type="button"
            class="icon-button share-run"
            aria-label="Share run"
            title="Share run"
            @click="shareOpen = true"
          >
            <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
              <path :d="mdiShareVariant" fill="currentColor" />
            </svg>
          </button>
          <button
            type="button"
            class="icon-button suggest-team"
            aria-label="Suggest team"
            title="Suggest team"
            @click="suggestOpen = true"
          >
            <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
              <path :d="mdiAccountGroup" fill="currentColor" />
            </svg>
          </button>
          <button
            type="button"
            class="icon-button run-stats"
            aria-label="Run stats"
            title="Run stats"
            @click="statsOpen = true"
          >
            <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
              <path :d="mdiChartBar" fill="currentColor" />
            </svg>
          </button>
          <button
            v-if="!share.guest"
            type="button"
            class="icon-button run-settings"
            aria-label="Run settings"
            title="Run settings"
            @click="settingsOpen = true"
          >
            <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
              <path :d="mdiCog" fill="currentColor" />
            </svg>
          </button>
        </span>
      </div>
      <p v-if="share.guest" class="guest-notice">
        <span>You're viewing this run as a guest. Sign in to edit it.</span>
        <button type="button" class="sign-in" :disabled="auth.busy" @click="auth.signIn()">
          {{ auth.busy ? 'Signing in…' : 'Sign in with Google' }}
        </button>
      </p>
      <p v-if="auth.error && share.guest" class="error" role="alert">{{ auth.error }}</p>
      <p v-if="share.conflicts.length" class="conflict-notice" role="alert">
        <span>
          <strong>Not saved:</strong> someone else changed {{ share.conflicts.join(', ') }} at the
          same time, so their version was kept.
        </span>
        <button
          type="button"
          class="dismiss"
          aria-label="Dismiss"
          @click="share.dismissConflicts()"
        >
          ×
        </button>
      </p>
      <ShareDialog v-if="shareOpen" @close="shareOpen = false" />
      <TeamSuggestDialog v-if="suggestOpen" @close="suggestOpen = false" />
      <RunStatsDialog v-if="statsOpen" @close="statsOpen = false" />
      <RunSettingsDialog v-if="settingsOpen" @close="settingsOpen = false" />
      <AttemptTabs />
      <div
        class="rows group"
        role="tabpanel"
        :aria-labelledby="`attempt-tab-${attempts.activeId}`"
        :data-attempt="attempts.activeId"
      >
        <!-- Keyed by attempt so each row's local state (expanded, dialogs) resets on switching. -->
        <template v-for="(loc, i) in items" :key="`${attempts.activeId}:${loc.id}`">
          <LocationRow :index="i + 1" :name="loc.name" :slug="loc.slug" />
          <LevelCapRow v-for="cap in capsAfter.get(loc.slug) ?? []" :key="cap.id" :cap="cap" />
        </template>
      </div>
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

/* Stats and settings buttons at the end of the title row. */
.title-actions {
  display: inline-flex;
  gap: 0.25rem;
  margin-left: auto;
}

.icon-button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 2rem;
  height: 2rem;
  padding: 0.3rem;
  border: 0;
  border-radius: 50%;
  background: transparent;
  color: var(--color-text);
  opacity: 0.75;
  cursor: pointer;
}

.icon-button:hover,
.icon-button:focus-visible {
  background: var(--color-background-mute);
  opacity: 1;
}

.icon-button svg {
  width: 100%;
  height: 100%;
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

.next-cap {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  padding: 0.15rem 0.6rem;
  border: 1px solid hsl(38, 95%, 50%);
  border-radius: 999px;
  font-size: 0.85rem;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

/* Dot in the boss's type colour. */
.next-cap::before {
  content: '';
  width: 0.55rem;
  height: 0.55rem;
  border-radius: 50%;
  background: var(--type);
}

/* Shared run status: green when live, amber while connecting, red when offline. */
.live-pill {
  --live: hsl(145, 63%, 42%);
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  padding: 0.15rem 0.6rem;
  border: 1px solid var(--live);
  border-radius: 999px;
  background: transparent;
  color: var(--color-text);
  font-size: 0.85rem;
  font-weight: 600;
}

.live-pill.connecting,
.live-pill.saving {
  --live: hsl(38, 95%, 50%);
}

.live-pill.error,
.live-pill.offline {
  --live: hsl(0, 65%, 48%);
}

/* Edits refused because someone else changed the same thing first. */
.conflict-notice {
  display: flex;
  align-items: flex-start;
  gap: 0.75rem;
  margin-bottom: 1rem;
  padding: 0.5rem 0.75rem;
  border: 1px solid hsl(38, 95%, 50%);
  border-radius: 8px;
  background: color-mix(in srgb, hsl(38, 95%, 50%) 12%, transparent);
  font-size: 0.9rem;
}

.conflict-notice span {
  flex: 1;
}

.conflict-notice .dismiss {
  padding: 0 0.4rem;
  border: 0;
  background: transparent;
  font-size: 1.1rem;
  line-height: 1.2;
}

.live-pill.guest {
  --live: hsl(0, 0%, 55%);
}

/* Viewing a shared run signed out: read-only, with a way to sign in. */
.guest-notice {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem 0.75rem;
  margin-bottom: 1rem;
  padding: 0.5rem 0.75rem;
  border: 1px solid var(--color-border);
  border-radius: 8px;
  background: var(--color-background-soft);
  font-size: 0.9rem;
}

.guest-notice span {
  flex: 1;
}

.live-pill .dot {
  width: 0.55rem;
  height: 0.55rem;
  border-radius: 50%;
  background: var(--live);
}

.next-cap.done {
  border-color: var(--color-border);
  opacity: 0.7;
}

.next-cap.done::before,
.next-cap.no-type::before {
  display: none;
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
