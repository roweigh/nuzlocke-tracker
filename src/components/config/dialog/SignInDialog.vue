<script setup lang="ts">
import { computed } from 'vue'
import { mdiGoogle } from '@mdi/js'

import { useAuthStore } from '@/stores/auth'
import { useShareStore } from '@/stores/share'

import BaseButton from '../../base/BaseButton.vue'
import BaseDialog from '../../base/BaseDialog.vue'
import BaseIcon from '../../base/BaseIcon.vue'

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
  <BaseDialog title="Sign in" @close="emit('close')">
    <p v-if="sharedRun" class="note">
      Sign in with Google to edit and share this run, or view it as a guest (read-only).
    </p>
    <p v-else class="note">
      Sign in with Google to share this run. Tracking on this device works without an account.
    </p>
    <p v-if="error" class="error" role="alert">{{ error }}</p>

    <template #actions>
      <BaseButton v-if="sharedRun" class="view-as-guest" @click="viewAsGuest">
        View as guest
      </BaseButton>
      <BaseButton v-else class="cancel" @click="emit('close')">Cancel</BaseButton>
      <BaseButton
        variant="primary"
        class="sign-in"
        :disabled="auth.busy || !auth.ready"
        @click="auth.signIn()"
      >
        <BaseIcon :icon="mdiGoogle" />
        {{ auth.busy ? 'Signing in…' : 'Sign in with Google' }}
      </BaseButton>
    </template>
  </BaseDialog>
</template>

<style scoped>
.note,
.error {
  font-size: var(--text-sm);
}

.note {
  opacity: 0.8;
}

.sign-in svg {
  width: 1.1rem;
  height: 1.1rem;
}
</style>
