<script setup lang="ts">
import { ref } from 'vue'
import AttemptTabs from '@/components/AttemptTabs.vue'
import BaseButton from '@/components/base/BaseButton.vue'
import RunConfig from '@/components/config/RunConfig.vue'
import { useAuthStore } from '@/stores/auth'
import { useShareStore } from '@/stores/share'

/**
 * The top of every run page: sharing notices, the run's name and actions, and the attempt tabs.
 * Emits `scrollToNextCap` from the next-cap button.
 */
const emit = defineEmits<{ scrollToNextCap: [] }>()

const share = useShareStore()
const auth = useAuthStore()

/** The share dialog or sign-in prompt (in RunConfig), also opened from the guest notice. */
const shareOpen = ref(false)
</script>

<template>
  <p v-if="share.notInvited" class="not-invited-notice" role="alert">
    <span>
      <strong>You're not a player in this run.</strong> You're watching as a guest, so you'll see
      every change live but can't edit. To join in, ask the run's owner to invite
      <em>{{ auth.user?.email ?? 'your Google email' }}</em
      >.
    </span>
    <button type="button" class="dismiss" aria-label="Dismiss" @click="share.dismissNotInvited()">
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
      <strong>Not saved:</strong> someone else changed {{ share.conflicts.join(', ') }} at the same
      time, so their version was kept.
    </span>
    <button type="button" class="dismiss" aria-label="Dismiss" @click="share.dismissConflicts()">
      ×
    </button>
  </p>

  <RunConfig v-model:share-open="shareOpen" @scroll-to-next-cap="emit('scrollToNextCap')" />
  <AttemptTabs />
</template>

<style scoped>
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
