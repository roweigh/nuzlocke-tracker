<script setup lang="ts">
import { onMounted, onUnmounted, ref, useId } from 'vue'
import { useShareStore } from '@/stores/share'

/**
 * Share this run live: create a link (random ID) that anyone can open to view and edit the same
 * run, copy it, or leave the shared run.
 */
const emit = defineEmits<{ close: [] }>()

const share = useShareStore()
const dialog = ref<HTMLDialogElement | null>(null)
const uid = useId()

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
  const message = share.hasBackup
    ? 'Leave the shared run? Your own data from before you joined will be restored.'
    : 'Leave the shared run? Its current state stays here as your own copy, but changes will no longer sync.'
  if (window.confirm(message)) share.leave()
}

const STATUS_TEXT = {
  off: '',
  connecting: 'Connecting…',
  live: 'Live: changes sync to everyone with the link',
  offline: 'Offline: unsaved changes will be sent when the connection is back',
  error: 'Not connected',
} as const

onMounted(() => dialog.value?.showModal())
onUnmounted(() => clearTimeout(copiedTimer))
</script>

<template>
  <dialog ref="dialog" class="dialog" :aria-labelledby="`${uid}-title`" @close="emit('close')">
    <div class="body">
      <h3 :id="`${uid}-title`">Share run</h3>

      <p v-if="!share.configured" class="note">
        Sharing isn't set up yet. Add your Firebase config to <code>.env.local</code> (see
        <code>.env.example</code>) and restart the dev server.
      </p>

      <template v-else-if="!share.shareId">
        <p class="note">
          Creates a link to this tracker. Anyone with the link can view and edit the run, and every
          change shows up live for everyone.
        </p>
        <p v-if="share.error" class="error" role="alert">{{ share.error }}</p>
        <button
          type="button"
          class="primary create"
          :disabled="share.status === 'connecting'"
          @click="share.start()"
        >
          {{ share.status === 'connecting' ? 'Creating…' : 'Create share link' }}
        </button>
      </template>

      <template v-else>
        <div class="link-row">
          <input
            class="link"
            :value="share.link ?? ''"
            readonly
            aria-label="Share link"
            @focus="selectAll"
          />
          <button type="button" class="primary copy" @click="copy">
            {{ copied ? 'Copied!' : 'Copy' }}
          </button>
        </div>
        <p class="status" :class="share.status">
          <span class="dot" aria-hidden="true" />{{ STATUS_TEXT[share.status] }}
        </p>
        <p v-if="share.error" class="error" role="alert">{{ share.error }}</p>
        <button type="button" class="leave" @click="leave">Leave shared run</button>
      </template>

      <div class="actions">
        <button type="button" class="close" @click="emit('close')">Close</button>
      </div>
    </div>
  </dialog>
</template>

<style scoped>
.dialog {
  width: min(30rem, calc(100vw - 2rem));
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

.note,
.status,
.error {
  font-size: 0.9rem;
}

.note {
  opacity: 0.8;
}

.error {
  color: #d33;
}

.link-row {
  display: flex;
  gap: 0.5rem;
}

.link {
  flex: 1;
  min-width: 0;
  padding: 0.4rem 0.6rem;
  border: 1px solid var(--color-border);
  border-radius: 6px;
  background: var(--color-background-soft);
  color: var(--color-text);
  font: inherit;
  font-size: 0.85rem;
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
  background: hsl(0, 0%, 55%);
}

.status.live .dot {
  background: hsl(145, 63%, 42%);
}

.status.connecting .dot {
  background: hsl(38, 95%, 50%);
}

.status.error .dot,
.status.offline .dot {
  background: hsl(0, 65%, 48%);
}

button {
  padding: 0.4rem 0.9rem;
  border: 1px solid var(--color-border);
  border-radius: 6px;
  background: var(--color-background);
  color: var(--color-text);
  font: inherit;
  font-size: 0.9rem;
  white-space: nowrap;
  cursor: pointer;
}

button:disabled {
  opacity: 0.6;
  cursor: progress;
}

.primary {
  border-color: transparent;
  background: hsla(160, 100%, 30%, 1);
  color: #fff;
}

.create,
.leave {
  align-self: flex-start;
}

.leave {
  border-color: hsl(0, 65%, 48%);
  color: hsl(0, 65%, 48%);
}

.actions {
  display: flex;
  justify-content: flex-end;
}
</style>
