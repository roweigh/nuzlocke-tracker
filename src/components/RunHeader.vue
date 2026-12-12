<script setup lang="ts">
import { ref } from 'vue'
import AttemptTabs from '@/components/AttemptTabs.vue'
import BaseButton from '@/components/base/BaseButton.vue'
import RunConfig from '@/components/config/RunConfig.vue'
import RunNotice from '@/components/RunNotice.vue'
import { useAuthStore } from '@/stores/auth'
import { useShareStore } from '@/stores/share'

/** The top of every run page: sharing notices, the run's name and actions, and the attempt tabs. */
const share = useShareStore()
const auth = useAuthStore()

/** The share dialog or sign-in prompt (in RunConfig), also opened from the guest notice. */
const shareOpen = ref(false)
</script>

<template>
  <RunNotice
    v-if="share.notInvited"
    class="not-invited-notice"
    role="alert"
    dismissible
    @dismiss="share.dismissNotInvited()"
  >
    <strong>You're not a player in this run.</strong> You're watching as a guest, so you'll see
    every change live but can't edit. To join in, ask the run's owner to invite
    <em>{{ auth.user?.email ?? 'your Google email' }}</em
    >.
  </RunNotice>
  <RunNotice v-else-if="share.spectator" class="guest-notice">
    Watching as a guest. Only invited players can edit.
  </RunNotice>
  <RunNotice v-else-if="share.guest" class="guest-notice">
    You're viewing this run as a guest. Sign in to edit it.
    <template #action>
      <BaseButton class="sign-in" @click="shareOpen = true">Sign in with Google</BaseButton>
    </template>
  </RunNotice>

  <!-- Edits refused because someone else changed the same thing first. -->
  <RunNotice
    v-if="share.conflicts.length"
    class="conflict-notice"
    role="alert"
    warning
    dismissible
    @dismiss="share.dismissConflicts()"
  >
    <strong>Not saved:</strong> someone else changed {{ share.conflicts.join(', ') }} at the same
    time, so their version was kept.
  </RunNotice>

  <RunConfig v-model:share-open="shareOpen" />
  <AttemptTabs />
</template>
