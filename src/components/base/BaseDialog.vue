<script setup lang="ts">
import { onMounted, ref, useId } from 'vue'

import BaseButton from './BaseButton.vue'

withDefaults(
  defineProps<{
    title: string
    width?: string
  }>(),
  {
    width: '28rem',
  },
)

const emit = defineEmits<{ close: [] }>()

const id = useId()
const dialog = ref<HTMLDialogElement | null>(null)

onMounted(() => dialog.value?.showModal())
</script>

<template>
  <dialog ref="dialog" class="dialog" :aria-labelledby="id" @close="emit('close')">
    <div class="flex-col body">
      <h3 :id="id">{{ title }}</h3>

      <slot />

      <div class="actions">
        <slot name="actions">
          <BaseButton class="close" @click="emit('close')">Close</BaseButton>
        </slot>
      </div>
    </div>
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

h3 {
  font-size: var(--text-lg);
  font-weight: 600;
}

/* Button row. */
.actions {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 0.5rem;
}
</style>
