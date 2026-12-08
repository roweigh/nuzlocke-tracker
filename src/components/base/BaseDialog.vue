<script setup lang="ts">
import { onMounted, ref, useId } from 'vue'

import BaseButton from './BaseButton.vue'
import BaseIcon from './BaseIcon.vue'

withDefaults(
  defineProps<{
    title: string
    width?: string
    /**
     * Keeps the title and buttons in place when the content is too tall: a child with
     * `overflow-y: auto` scrolls instead of the dialog. (Short screens still scroll the dialog.)
     */
    scrollContent?: boolean
    /** Default: "Close", or "Cancel" next to a confirm button. */
    closeText?: string
    /**
     * Shows a confirm button, and makes the contents a form: clicking it, or pressing Enter in a
     * field, emits `confirm` if the fields are valid. The parent closes the dialog.
     */
    confirm?: boolean
    confirmText?: string
    /** An `@mdi/js` icon before the text. */
    confirmIcon?: string
    confirmDisabled?: boolean
  }>(),
  {
    width: '28rem',
    confirmText: 'Confirm',
  },
)

const emit = defineEmits<{ close: []; confirm: [] }>()

const id = useId()
const dialog = ref<HTMLDialogElement | null>(null)

onMounted(() => dialog.value?.showModal())
</script>

<template>
  <dialog ref="dialog" class="dialog" :aria-labelledby="id" @close="emit('close')">
    <component
      :is="confirm ? 'form' : 'div'"
      class="flex-col body"
      :class="{ 'scroll-content': scrollContent }"
      @submit.prevent="emit('confirm')"
    >
      <h3 :id="id">{{ title }}</h3>

      <slot />

      <div class="actions">
        <slot name="actions">
          <!-- Text or extra buttons before the usual ones. -->
          <slot name="footer" />
          <BaseButton class="close" @click="emit('close')">
            {{ closeText ?? (confirm ? 'Cancel' : 'Close') }}
          </BaseButton>
          <BaseButton
            v-if="confirm"
            variant="primary"
            class="confirm"
            type="submit"
            :disabled="confirmDisabled"
          >
            <BaseIcon v-if="confirmIcon" :icon="confirmIcon" />
            {{ confirmText }}
          </BaseButton>
        </slot>
      </div>
    </component>
  </dialog>
</template>

<style scoped>
.dialog {
  width: min(v-bind(width), calc(100vw - 2rem));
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
  gap: 1rem;
  padding: 1.25rem;
}

/* As tall as the dialog can get, inside its borders. */
@media (min-height: 30rem) {
  .body.scroll-content {
    max-height: calc(100dvh - 2rem - 2px);
  }
}

h3 {
  font-size: var(--text-lg);
  font-weight: 600;
}

/* Button row (wraps if it's too wide for a phone). */
.actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: flex-end;
  gap: 0.5rem;
}

.confirm svg {
  width: 1.1rem;
  height: 1.1rem;
}
</style>
