<script setup lang="ts">
import { onMounted, ref, useId } from 'vue'
import { formatSlug } from '@/api/pokeapi'
import type { Encounter } from '@/stores/encounters'
import { useSettingsStore } from '@/stores/settings'
import PokemonSprite from './PokemonSprite.vue'

/** Soul link: asks which of the pair actually fainted (both die), or blames them both. */
const props = defineProps<{ encounter: Encounter }>()

const emit = defineEmits<{
  pick: [faintedBy: 0 | 1 | 'shared']
  close: []
}>()

const settings = useSettingsStore()
const dialog = ref<HTMLDialogElement | null>(null)
const uid = useId()

/** e.g. "Roy's Twin (Patrat)", or "Roy's Patrat" without a nickname. */
function label(i: 0 | 1): string {
  const p = props.encounter.players[i]
  const species = p ? formatSlug(p.species) : '—'
  const name = props.encounter.nickname ? `${props.encounter.nickname} (${species})` : species
  return `${settings.displayName(i)}'s ${name}`
}

onMounted(() => dialog.value?.showModal())
</script>

<template>
  <dialog ref="dialog" class="dialog" :aria-labelledby="`${uid}-title`" @close="emit('close')">
    <div class="body">
      <h3 :id="`${uid}-title`">Who fainted?</h3>
      <p class="hint">In a soul link both go down — but who actually fell?</p>

      <div class="choices">
        <button
          v-for="i in [0, 1] as const"
          :key="i"
          type="button"
          class="choice"
          :data-player="i"
          @click="emit('pick', i)"
        >
          <span class="sprite">
            <PokemonSprite
              v-if="encounter.players[i]"
              :id="encounter.players[i]!.speciesId"
              :shiny="encounter.players[i]!.shiny"
              :size="48"
            />
          </span>
          <span class="label">{{ label(i) }}</span>
        </button>
      </div>

      <button type="button" class="choice shared" @click="emit('pick', 'shared')">
        It was a shared responsibility 🤝
      </button>

      <div class="actions">
        <button type="button" class="cancel" @click="emit('close')">Cancel</button>
      </div>
    </div>
  </dialog>
</template>

<style scoped>
.dialog {
  width: min(26rem, calc(100vw - 2rem));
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
  gap: 0.75rem;
  padding: 1.25rem;
}

h3 {
  font-size: 1.1rem;
  font-weight: 600;
}

.hint {
  font-size: 0.85rem;
  opacity: 0.7;
}

.choices {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 0.5rem;
}

button {
  border: 1px solid var(--color-border);
  border-radius: 8px;
  background: var(--color-background-soft);
  color: var(--color-text);
  font: inherit;
  cursor: pointer;
}

button:hover,
button:focus-visible {
  background: var(--color-background-mute);
}

button:focus-visible {
  outline: 2px solid hsla(160, 100%, 37%, 1);
  outline-offset: -2px;
}

.choice {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.25rem;
  padding: 0.6rem 0.5rem;
}

.sprite {
  display: block;
  width: 48px;
  height: 48px;
}

.label {
  font-size: 0.85rem;
  font-weight: 600;
  text-align: center;
}

/* The joke option. */
.choice.shared {
  padding: 0.5rem;
  font-style: italic;
  opacity: 0.8;
}

.actions {
  display: flex;
  justify-content: flex-end;
}

.cancel {
  padding: 0.4rem 0.9rem;
  border-radius: 6px;
}
</style>
