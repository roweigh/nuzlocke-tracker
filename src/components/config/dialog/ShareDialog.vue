<script setup lang="ts">
import { computed, onUnmounted, ref } from 'vue'

import { useAuthStore } from '@/stores/auth'
import { useSettingsStore } from '@/stores/settings'
import { isEmail, normalizeEmail, useShareStore, type Member } from '@/stores/share'

import BaseButton from '../../base/BaseButton.vue'
import BaseDialog from '../../base/BaseDialog.vue'

/** Sharing for someone signed in (signed out, `SignInDialog` shows instead). */
const emit = defineEmits<{ close: [] }>()

const share = useShareStore()
const auth = useAuthStore()
const settings = useSettingsStore()

/** The email being typed: a player to invite. */
const draft = ref('')
const draftInvalid = ref(false)

/** Someone else's email (your own can't be invited: the owner can always edit). */
const validDraft = computed(() => {
  const email = normalizeEmail(draft.value)
  return isEmail(email) && email !== auth.user?.email ? email : null
})

/** A soul link needs its other player; a solo run can be shared just to be watched. */
const canCreate = computed(
  () => share.status !== 'connecting' && (!settings.soulLink || !!draft.value.trim()),
)

function create() {
  if (!canCreate.value) return
  draftInvalid.value = !!draft.value.trim() && !validDraft.value
  if (draftInvalid.value) return
  void share.start(validDraft.value ? [validDraft.value] : [])
}

const invited = ref(false)
let invitedTimer: ReturnType<typeof setTimeout> | undefined

/** Invites the typed email to the shared run (owner only). */
async function invite() {
  draftInvalid.value = !validDraft.value
  if (!validDraft.value || !(await share.addInvite(validDraft.value))) return
  draft.value = ''
  invited.value = true
  clearTimeout(invitedTimer)
  invitedTimer = setTimeout(() => (invited.value = false), 1500)
}

function removeMember(member: Member) {
  const message = `Remove ${member.name} from the run? They'll only be able to watch, not edit.`
  if (window.confirm(message)) void share.removeMember(member.uid)
}

function signOut() {
  const message = "Sign out? You'll still see the shared run, but can't edit it until you sign in."
  if (share.shareId && !window.confirm(message)) return
  emit('close')
  void auth.signOut()
}

const copied = ref(false)
let copiedTimer: ReturnType<typeof setTimeout> | undefined

async function copy() {
  if (!share.link) return
  try {
    await navigator.clipboard.writeText(share.link)
    copied.value = true
    clearTimeout(copiedTimer)
    copiedTimer = setTimeout(() => (copied.value = false), 1500)
  } catch {
    // Clipboard blocked: the link field is selectable instead.
  }
}

function selectAll(event: Event) {
  ;(event.target as HTMLInputElement).select()
}

function leave() {
  const message = share.hasOwnRun()
    ? 'Leave the shared run? This goes back to your own tracker.'
    : 'Leave the shared run? Its current state stays here as your own copy, but changes will no longer sync.'
  if (window.confirm(message)) share.leave()
}

/** Only problems are worth showing. */
const problem = computed(() => {
  if (share.status === 'error') return 'Not connected'
  if (share.status !== 'offline') return null
  return 'Offline: unsaved changes will be sent when the connection is back'
})

onUnmounted(() => {
  clearTimeout(copiedTimer)
  clearTimeout(invitedTimer)
})
</script>

<template>
  <BaseDialog title="Share run" width="30rem" @close="emit('close')">
    <p v-if="!share.configured" class="hint">
      Sharing isn't set up yet. Add your Firebase config to <code>.env.local</code> (see
      <code>.env.example</code>) and restart the dev server.
    </p>

    <template v-else-if="!share.shareId">
      <p class="hint">
        Creates a link to this tracker. Invited players can edit it once they sign in with Google;
        anyone else with the link can watch. Every change shows up live.
      </p>
      <form class="create-form" @submit.prevent="create">
        <label class="invite-label" for="invite-email">
          {{ settings.soulLink ? "Other player's Google email" : 'Invite a player (optional)' }}
        </label>
        <input
          id="invite-email"
          v-model="draft"
          class="input"
          type="email"
          placeholder="name@gmail.com"
          autocomplete="off"
          :aria-invalid="draftInvalid"
          @input="draftInvalid = false"
        />
        <p v-if="draftInvalid" class="error" role="alert">Enter someone else's email address.</p>
        <p v-if="share.error" class="error" role="alert">{{ share.error }}</p>
        <BaseButton type="submit" variant="primary" class="create" :disabled="!canCreate">
          {{ share.status === 'connecting' ? 'Creating…' : 'Create share link' }}
        </BaseButton>
      </form>
    </template>

    <template v-else>
      <div class="link-row">
        <input
          class="input link"
          :value="share.link ?? ''"
          readonly
          aria-label="Share link"
          @focus="selectAll"
        />
        <BaseButton variant="primary" class="copy" @click="copy">
          {{ copied ? 'Copied!' : 'Copy' }}
        </BaseButton>
      </div>
      <form v-if="share.isOwner" class="link-row" @submit.prevent="invite">
        <input
          v-model="draft"
          class="input link"
          type="email"
          placeholder="name@gmail.com"
          aria-label="Email to invite"
          autocomplete="off"
          :aria-invalid="draftInvalid"
          @input="draftInvalid = false"
        />
        <BaseButton type="submit" class="invite">{{ invited ? 'Invited!' : 'Invite' }}</BaseButton>
      </form>
      <p v-if="draftInvalid" class="error" role="alert">Enter someone else's email address.</p>
      <p v-if="problem" class="status"><span class="dot" aria-hidden="true" />{{ problem }}</p>
      <p v-if="share.error" class="error" role="alert">{{ share.error }}</p>
      <div v-if="share.members.length" class="members">
        <h4>Members</h4>
        <ul>
          <li v-for="m in share.members" :key="m.uid">
            {{ m.name }}<span v-if="m.uid === share.owner" class="muted"> (owner)</span>
            <button
              v-else-if="share.isOwner"
              type="button"
              class="remove"
              :aria-label="`Remove ${m.name}`"
              :title="`Remove ${m.name}`"
              @click="removeMember(m)"
            >
              ×
            </button>
          </li>
        </ul>
      </div>
    </template>

    <template v-if="share.configured" #footer>
      <BaseButton v-if="share.canLeave" variant="danger" class="leave" @click="leave">
        Leave shared run
      </BaseButton>
      <BaseButton v-if="auth.user" class="sign-out" @click="signOut">Sign out</BaseButton>
    </template>
  </BaseDialog>
</template>

<style scoped>
.status,
.error {
  font-size: var(--text-sm);
}

.link-row {
  display: flex;
  gap: 0.5rem;
}

.link {
  flex: 1;
  min-width: 0;
  font-size: var(--text-sm);
}

.status {
  display: flex;
  align-items: center;
  gap: 0.45rem;
}

.dot {
  width: 0.55rem;
  height: 0.55rem;
  border-radius: 50%;
  background: var(--color-error);
}

.members h4 {
  margin-bottom: 0.3rem;
  font-size: var(--text-md);
  font-weight: 600;
}

.members ul {
  padding-left: 1.2rem;
  font-size: var(--text-sm);
}

.muted {
  opacity: 0.65;
}

.create {
  align-self: flex-start;
}

.remove {
  margin-left: 0.4rem;
  padding: 0 0.35rem;
  border: none;
  background: none;
  color: var(--color-text);
  font-size: var(--text-md);
  line-height: 1;
  opacity: 0.65;
  cursor: pointer;
}

.remove:hover,
.remove:focus-visible {
  opacity: 1;
}

.create-form {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.invite-label {
  font-size: var(--text-sm);
  font-weight: 600;
}
</style>
