<script setup lang="ts">
import { computed, onMounted, ref, useId } from 'vue'
import { formatSlug, getSpeciesFlags } from '@/api/pokeapi'
import { culpritGif, isUnluckyPlayer } from '@/data/jokes'
import type { Encounter } from '@/stores/encounters'
import { useSettingsStore } from '@/stores/settings'

/**
 * The joke popup after picking who fainted: a heading, the GIF and an OK button. The GIF depends
 * on whose Pokémon it was (see `culpritGif`). Not shown for a shared responsibility.
 */
const props = defineProps<{
  encounter: Encounter
  faintedBy: 0 | 1
}>()

const emit = defineEmits<{ close: [] }>()

const settings = useSettingsStore()
const dialog = ref<HTMLDialogElement | null>(null)
const ok = ref<HTMLButtonElement | null>(null)
const uid = useId()

/** e.g. "Roy's Twin fainted." */
const heading = computed(() => {
  const p = props.encounter.players[props.faintedBy]
  const name = props.encounter.nickname || (p ? formatSlug(p.species) : 'Pokémon')
  return `${settings.displayName(props.faintedBy)}'s ${name} fainted.`
})

const culpritPlayer = computed(() => settings.displayName(props.faintedBy))

// Legendary/mythical check (PokéAPI species flags). Not needed for Roweigh, who always gets the
// unlucky GIF; while it loads the GIF waits, so it doesn't flash the donkey first.
const legendary = ref(false)
const checking = ref(!isUnluckyPlayer(culpritPlayer.value))

const gif = computed(() => culpritGif(culpritPlayer.value, legendary.value))
/** The GIF file is missing (not saved into public/gifs yet). */
const gifFailed = ref(false)
/** Where the GIF file should go, for the placeholder. */
const expectedFile = computed(() => `public/gifs/${gif.value.src.split('/').pop()}`)

onMounted(async () => {
  dialog.value?.showModal()
  ok.value?.focus()
  if (!checking.value) return
  const p = props.encounter.players[props.faintedBy]
  try {
    if (p) {
      const flags = await getSpeciesFlags(p.speciesId)
      legendary.value = flags.legendary || flags.mythical
    }
  } catch {
    // Unknown: treat as a regular Pokémon (donkey).
  } finally {
    checking.value = false
  }
})
</script>

<template>
  <dialog ref="dialog" class="dialog" :aria-labelledby="`${uid}-title`" @close="emit('close')">
    <div class="body">
      <h3 :id="`${uid}-title`">{{ heading }}</h3>

      <div v-if="checking" class="gif placeholder" aria-hidden="true">…</div>
      <img
        v-else-if="!gifFailed"
        class="gif"
        :src="gif.src"
        :alt="gif.alt"
        @error="gifFailed = true"
      />
      <div v-else class="gif placeholder">GIF goes here: add {{ expectedFile }}</div>

      <p v-if="gif.caption" class="caption">{{ gif.caption }}</p>

      <div class="actions">
        <button ref="ok" type="button" class="primary" @click="emit('close')">OK</button>
      </div>
    </div>
  </dialog>
</template>

<style scoped>
.dialog {
  width: min(44rem, calc(100vw - 2rem));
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
  text-align: center;
}

.gif {
  display: block;
  width: 100%;
  max-height: 75dvh;
  object-fit: contain;
  border-radius: 8px;
}

.placeholder {
  display: grid;
  place-items: center;
  aspect-ratio: 4 / 3;
  border: 2px dashed var(--color-border);
  font-size: 0.9rem;
  opacity: 0.6;
}

.caption {
  font-size: 0.9rem;
  text-align: center;
  opacity: 0.8;
}

.actions {
  display: flex;
  justify-content: center;
}

.primary {
  min-width: 5rem;
  padding: 0.45rem 1.2rem;
  border: 0;
  border-radius: 6px;
  background: hsla(160, 100%, 30%, 1);
  color: #fff;
  font: inherit;
  font-weight: 600;
  cursor: pointer;
}

.primary:focus-visible {
  outline: 2px solid hsla(160, 100%, 37%, 1);
  outline-offset: 2px;
}
</style>
