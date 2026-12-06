<script setup lang="ts">
import { mdiClose, mdiPlus } from '@mdi/js'
import { useAttemptsStore } from '@/stores/attempts'
import { useShareStore } from '@/stores/share'

/** One tab per attempt ("Run 1", "Run 2", …) plus a button to start a new one. */
const attempts = useAttemptsStore()
/** Guests (viewing a shared run signed out) can switch tabs but not add or delete them. */
const share = useShareStore()

/** Deletes a run (and its encounters) after confirming. */
function onDelete(id: string, name: string) {
  const ok = window.confirm(`Delete ${name} and all its encounters? This can't be undone.`)
  if (ok) attempts.remove(id)
}

/** id of each tab, for the tab panel's aria-labelledby. */
const tabId = (id: string) => `attempt-tab-${id}`
defineExpose({ tabId })
</script>

<template>
  <div class="attempt-tabs">
    <div class="tabs" role="tablist" aria-label="Attempts">
      <span
        v-for="a in attempts.attempts"
        :key="a.id"
        class="tab-item"
        :class="{ active: a.id === attempts.activeId }"
      >
        <button
          :id="tabId(a.id)"
          type="button"
          role="tab"
          class="tab"
          :aria-selected="a.id === attempts.activeId"
          :tabindex="a.id === attempts.activeId ? 0 : -1"
          @click="attempts.select(a.id)"
        >
          {{ a.name }}
        </button>
        <button
          v-if="attempts.attempts.length > 1 && !share.guest"
          type="button"
          class="delete-attempt"
          :aria-label="`Delete ${a.name}`"
          :title="`Delete ${a.name}`"
          @click="onDelete(a.id, a.name)"
        >
          <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
            <path :d="mdiClose" fill="currentColor" />
          </svg>
        </button>
      </span>
    </div>
    <button
      v-if="!share.guest"
      type="button"
      class="add-attempt"
      aria-label="New attempt"
      title="New attempt"
      @click="attempts.add()"
    >
      <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        <path :d="mdiPlus" fill="currentColor" />
      </svg>
    </button>
  </div>
</template>

<style scoped>
.attempt-tabs {
  display: flex;
  align-items: flex-end;
  gap: 0.25rem;
  margin-bottom: 0.75rem;
  border-bottom: 1px solid var(--color-border);
}

/* Many attempts: the tabs scroll sideways (never vertically). */
.tabs {
  display: flex;
  min-width: 0;
  overflow-x: auto;
  overflow-y: hidden;
  scrollbar-width: thin;
}

/* A tab plus its × (shown on the selected tab, and on hover/focus of the others). */
.tab-item {
  display: inline-flex;
  flex: none;
  align-items: center;
  border-bottom: 2px solid transparent;
}

.tab-item.active {
  border-bottom-color: hsla(160, 100%, 37%, 1);
}

.delete-attempt {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 1.1rem;
  height: 1.1rem;
  margin-right: 0.35rem;
  padding: 0.1rem;
  border: 0;
  border-radius: 50%;
  background: transparent;
  color: var(--color-text);
  opacity: 0;
  cursor: pointer;
}

.tab-item.active .delete-attempt,
.tab-item:hover .delete-attempt,
.delete-attempt:focus-visible {
  opacity: 0.6;
}

.delete-attempt:hover {
  background: var(--color-background-mute);
  color: hsl(0, 65%, 48%);
  opacity: 1;
}

.delete-attempt svg {
  width: 100%;
  height: 100%;
}

.tab {
  flex: none;
  padding: 0.45rem 0.9rem;
  border: 0;
  background: none;
  color: var(--color-text);
  font: inherit;
  opacity: 0.7;
  cursor: pointer;
  white-space: nowrap;
}

.tab:hover {
  opacity: 1;
}

.tab[aria-selected='true'] {
  font-weight: 600;
  opacity: 1;
}

.tab:focus-visible,
.add-attempt:focus-visible,
.delete-attempt:focus-visible {
  outline: 2px solid hsla(160, 100%, 37%, 1);
  outline-offset: -2px;
}

.add-attempt {
  display: inline-flex;
  flex: none;
  align-items: center;
  justify-content: center;
  width: 1.8rem;
  height: 1.8rem;
  margin: 0 0 0.25rem 0.25rem;
  padding: 0.25rem;
  border: 1px solid var(--color-border);
  border-radius: 50%;
  background: var(--color-background);
  color: var(--color-text);
  cursor: pointer;
}

.add-attempt:hover {
  background: var(--color-background-mute);
}

.add-attempt svg {
  width: 100%;
  height: 100%;
}
</style>
