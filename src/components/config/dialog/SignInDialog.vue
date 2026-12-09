<script setup lang="ts">
import { computed } from 'vue'
import { mdiGoogle } from '@mdi/js'

import { useAuthStore } from '@/stores/auth'
import { useShareStore } from '@/stores/share'

import BaseDialog from '../../base/BaseDialog.vue'

/** Asks someone signed out to sign in: to edit the shared run they opened, or to share their own. */
const emit = defineEmits<{ close: [] }>()

const share = useShareStore()
const auth = useAuthStore()
void auth.init()

/** Viewing a shared run, or about to: they can carry on as a guest. */
const sharedRun = computed(() => !!share.shareId || !!share.pendingRunId)

/** A pending run's `share.error` only repeats the prompt. */
const error = computed(() => auth.error ?? (share.pendingRunId ? null : share.error))

/** Closes the dialog to show the run; one that's only been linked to then loads read-only. */
function viewAsGuest() {
  emit('close')
  if (share.pendingRunId) void share.viewAsGuest()
}
</script>

<template>
  <!-- Esc on a linked run views it as a guest too: there's nothing else to show. -->
  <BaseDialog
    title="Sign in"
    :close-text="sharedRun ? 'View as guest' : 'Cancel'"
    confirm
    :confirm-text="auth.busy ? 'Signing in…' : 'Sign in with Google'"
    :confirm-icon="mdiGoogle"
    :confirm-disabled="auth.busy || !auth.ready"
    @confirm="auth.signIn()"
    @close="viewAsGuest"
  >
    <p v-if="sharedRun" class="hint">
      Sign in with Google to edit this run if you've been invited to play, or view it as a guest
      (read-only).
    </p>
    <p v-else class="hint">
      Sign in with Google to share this run. Tracking on this device works without an account.
    </p>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
  </BaseDialog>
</template>

<style scoped>
.error {
  font-size: var(--text-sm);
}
</style>
