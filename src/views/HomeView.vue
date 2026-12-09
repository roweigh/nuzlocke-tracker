<script setup lang="ts">
import { onMounted, onUnmounted, ref, useTemplateRef, watchEffect } from 'vue'
import { getRegion, listSpecies, type Region } from '@/api/pokeapi'
import AttemptTabs from '@/components/AttemptTabs.vue'
import BaseButton from '@/components/base/BaseButton.vue'
import RunConfig from '@/components/config/RunConfig.vue'
import EncountersList from '@/components/encounters/EncountersList.vue'
import CurrentParty from '@/components/party/CurrentParty.vue'
import { useAuthStore } from '@/stores/auth'
import { useEncountersStore } from '@/stores/encounters'
import { useSettingsStore } from '@/stores/settings'
import { useShareStore } from '@/stores/share'

const REGION_ID = 5

const encounters = useEncountersStore()
const settings = useSettingsStore()
const share = useShareStore()
const auth = useAuthStore()

/** The share dialog or sign-in prompt (in RunConfig), also opened from the guest notice. */
const shareOpen = ref(false)

const encountersList = useTemplateRef('encountersList')

// Single-player runs have only the left party strip; the page reserves space for one side.
watchEffect(() => document.body.classList.toggle('solo', !settings.soulLink))
onUnmounted(() => document.body.classList.remove('solo'))

const region = ref<Region | null>(null)
const loading = ref(false)
const error = ref<string | null>(null)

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
  // Open the shared run in a `?run=` link.
  share.init()
})
</script>

<template>
  <section>
    <div class="party-strips">
      <CurrentParty :player="0" />
      <CurrentParty v-if="settings.soulLink" :player="1" />
    </div>

    <p v-if="error" class="error">
      {{ error }}
      <BaseButton @click="load">Retry</BaseButton>
    </p>
    <p v-else-if="loading">Loading…</p>

    <template v-if="region">
      <p v-if="share.notInvited" class="not-invited-notice" role="alert">
        <span>
          <strong>You're not a player in this run.</strong> You're watching as a guest, so you'll
          see every change live but can't edit. To join in, ask the run's owner to invite
          <em>{{ auth.user?.email ?? 'your Google email' }}</em
          >.
        </span>
        <button
          type="button"
          class="dismiss"
          aria-label="Dismiss"
          @click="share.dismissNotInvited()"
        >
          ×
        </button>
      </p>
      <p v-else-if="share.spectator" class="guest-notice">
        <span>Watching as a guest. Only invited players can edit.</span>
      </p>
      <p v-else-if="share.guest" class="guest-notice">
        <span>You're viewing this run as a guest. Sign in to edit it.</span>
        <BaseButton class="sign-in" @click="shareOpen = true">Sign in with Google</BaseButton>
      </p>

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

      <RunConfig
        v-model:share-open="shareOpen"
        @scroll-to-next-cap="encountersList?.scrollToNextCap()"
      />
      <AttemptTabs />
      <EncountersList ref="encountersList" :locations="region.locations" />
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

/* Edits refused because someone else changed the same thing first; or signed in, not invited. */
.conflict-notice,
.not-invited-notice {
  display: flex;
  align-items: flex-start;
  gap: 0.75rem;
  margin-bottom: 1rem;
  padding: 0.5rem 0.75rem;
  border: 1px solid hsl(38, 95%, 50%);
  border-radius: 8px;
  background: color-mix(in srgb, hsl(38, 95%, 50%) 12%, transparent);
  font-size: var(--text-sm);
}

.not-invited-notice {
  border-color: var(--color-border);
  background: var(--color-background-soft);
}

.conflict-notice span,
.not-invited-notice span {
  flex: 1;
}

.conflict-notice .dismiss,
.not-invited-notice .dismiss {
  padding: 0 0.4rem;
  border: 0;
  background: transparent;
  font-size: 1.1rem;
  line-height: 1.2;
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
  font-size: var(--text-sm);
}

.guest-notice span {
  flex: 1;
}

button {
  padding: 0.35rem 0.8rem;
  border: 1px solid var(--color-border);
  border-radius: 6px;
  background: var(--color-background-soft);
  color: var(--color-text);
  cursor: pointer;
}
</style>
