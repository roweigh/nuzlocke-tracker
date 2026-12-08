<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { mdiAccountGroup, mdiChartBar, mdiCog, mdiShareVariant } from '@mdi/js'
import { formatSlug } from '@/api/pokeapi'
import { TYPE_COLORS } from '@/data/typeColors'
import { useAuthStore } from '@/stores/auth'
import { useProgressStore } from '@/stores/progress'
import { useSettingsStore } from '@/stores/settings'
import { useShareStore } from '@/stores/share'
import BaseIconButton from '../base/BaseIconButton.vue'
import RunSettingsDialog from './dialog/RunSettingsDialog.vue'
import RunStatsDialog from './dialog/RunStatsDialog.vue'
import ShareDialog from './dialog/ShareDialog.vue'
import SignInDialog from './dialog/SignInDialog.vue'
import TeamSuggestDialog from './dialog/TeamSuggestDialog.vue'

const emit = defineEmits<{ scrollToNextCap: [] }>()

const auth = useAuthStore()
const progress = useProgressStore()
const settings = useSettingsStore()
const share = useShareStore()

/** The share dialog, or the sign-in prompt when signed out. */
const shareOpen = defineModel<boolean>('shareOpen', { default: false })
const settingsOpen = ref(false)
const statsOpen = ref(false)
const suggestOpen = ref(false)

// Opening a shared run (or reconnecting) while signed out: show the sign-in prompt.
// Immediate, as sign-in may already be needed by the time the region has loaded and this mounts.
watch(
  () => share.needsSignIn,
  (needed) => {
    if (needed) shareOpen.value = true
  },
  { immediate: true },
)

// A guest signed in: back to the run, which they can now edit.
watch(
  () => share.guest,
  (guest) => {
    if (!guest) shareOpen.value = false
  },
)

const pillTitle = computed(() => {
  if (share.error) return share.error
  return share.guest ? 'Viewing as a guest: sign in to edit' : 'Shared run: click for the link'
})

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
</script>

<template>
  <div class="title-row">
    <h2 class="run-name">{{ settings.runName }}</h2>
    <button
      v-if="progress.nextCap"
      type="button"
      class="next-cap"
      :class="{ 'no-type': settings.randomized }"
      :style="{ '--type': TYPE_COLORS[progress.nextCap.specialty] ?? '#888' }"
      :title="nextCapTitle"
      @click="emit('scrollToNextCap')"
    >
      <span aria-live="polite">
        Next cap · Lv {{ progress.nextCap.level }} · {{ progress.nextCap.name }}
      </span>
    </button>
    <span v-else class="next-cap done" aria-live="polite">All caps cleared</span>
    <button
      v-if="share.shareId"
      type="button"
      class="live-pill"
      :class="[
        share.status,
        { saving: share.status === 'live' && share.unsaved, guest: share.guest },
      ]"
      :title="pillTitle"
      @click="shareOpen = true"
    >
      <span class="dot" aria-hidden="true" />{{ pillText }}
    </button>
    <span class="title-actions">
      <BaseIconButton
        class="share-run"
        :icon="mdiShareVariant"
        label="Share run"
        @click="shareOpen = true"
      />
      <BaseIconButton
        class="suggest-team"
        :icon="mdiAccountGroup"
        label="Suggest team"
        @click="suggestOpen = true"
      />
      <BaseIconButton
        class="run-stats"
        :icon="mdiChartBar"
        label="Run stats"
        @click="statsOpen = true"
      />
      <BaseIconButton
        v-if="!share.guest"
        class="run-settings"
        :icon="mdiCog"
        label="Run settings"
        @click="settingsOpen = true"
      />
    </span>
  </div>

  <template v-if="shareOpen">
    <SignInDialog v-if="share.configured && !auth.user" @close="shareOpen = false" />
    <ShareDialog v-else @close="shareOpen = false" />
  </template>
  <TeamSuggestDialog v-if="suggestOpen" @close="suggestOpen = false" />
  <RunStatsDialog v-if="statsOpen" @close="statsOpen = false" />
  <RunSettingsDialog v-if="settingsOpen" @close="settingsOpen = false" />
</template>

<style scoped>
.title-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem 1rem;
  margin-bottom: 1rem;
}

h2 {
  font-size: var(--text-lg);
  font-weight: 600;
}

/* Share, team, stats and settings buttons at the end of the title row. */
.title-actions {
  display: inline-flex;
  gap: 0.25rem;
  margin-left: auto;
}

.next-cap {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  padding: 0.15rem 0.6rem;
  border: 1px solid hsl(38, 95%, 50%);
  border-radius: 999px;
  background: transparent;
  color: var(--color-text);
  font-family: inherit;
  font-size: var(--text-sm);
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

/* Click to scroll to the boss. */
button.next-cap {
  cursor: pointer;
}

button.next-cap:hover {
  background: var(--color-background-mute);
}

/* Dot in the boss's type colour. */
.next-cap::before {
  content: '';
  width: 0.55rem;
  height: 0.55rem;
  border-radius: 50%;
  background: var(--type);
}

.next-cap.done {
  border-color: var(--color-border);
  opacity: 0.7;
}

.next-cap.done::before,
.next-cap.no-type::before {
  display: none;
}

/* Shared run status: green when live, amber while connecting, red when offline, grey for guests. */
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
  font-family: inherit;
  font-size: var(--text-sm);
  font-weight: 600;
  cursor: pointer;
}

.live-pill.connecting,
.live-pill.saving {
  --live: hsl(38, 95%, 50%);
}

.live-pill.error,
.live-pill.offline {
  --live: hsl(0, 65%, 48%);
}

.live-pill.guest {
  --live: hsl(0, 0%, 55%);
}

.live-pill .dot {
  width: 0.55rem;
  height: 0.55rem;
  border-radius: 50%;
  background: var(--live);
}
</style>
