<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { formatSlug, getSpeciesFlags } from '@/api/pokeapi'
import { culpritGif, isUnluckyPlayer } from '@/data/jokes'
import type { Encounter } from '@/stores/encounters'
import { useSettingsStore } from '@/stores/settings'
import BaseButton from '../../base/BaseButton.vue'
import BaseDialog from '../../base/BaseDialog.vue'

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

/** e.g. "Roy's Twin fainted." */
const heading = computed(() => {
  const p = props.encounter.players[props.faintedBy]
  const name = props.encounter.nickname || (p ? formatSlug(p.species) : 'Pokémon')
  return `${settings.displayName(props.faintedBy)}'s ${name} fainted.`
})

const culpritPlayer = computed(() => settings.displayName(props.faintedBy))

// Legendary/mythical check (PokéAPI species flags). Not needed for Roweigh, who always gets the
// unlucky GIF; while it loads the GIF waits, so it doesn't flash the sandwich first.
/** The death cost a legendary: the culprit's own, or Roweigh's that was linked to it. */
const legendary = ref(false)
const checking = ref(!isUnluckyPlayer(culpritPlayer.value))

const gif = computed(() => culpritGif(culpritPlayer.value, legendary.value))
/** The GIF file is missing (not saved into public/gifs yet). */
const gifFailed = ref(false)
/** Where the GIF file should go, for the placeholder. */
const expectedFile = computed(() => `public/gifs/${gif.value.src.split('/').pop()}`)

onMounted(async () => {
  if (!checking.value) return
  const lost = settings.players
    .filter((i) => i === props.faintedBy || isUnluckyPlayer(settings.displayName(i)))
    .map((i) => props.encounter.players[i])
    .filter((p) => !!p)
  // A failed check counts as a regular Pokémon (sandwich), without affecting the other's.
  const checks = await Promise.allSettled(lost.map((p) => getSpeciesFlags(p.speciesId)))
  legendary.value = checks.some(
    (c) => c.status === 'fulfilled' && (c.value.legendary || c.value.mythical),
  )
  checking.value = false
})
</script>

<template>
  <BaseDialog :title="heading" width="44rem" @close="emit('close')">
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

    <template #actions>
      <BaseButton autofocus variant="primary" @click="emit('close')">OK</BaseButton>
    </template>
  </BaseDialog>
</template>

<style scoped>
.dialog :deep(h3) {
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
  font-size: var(--text-sm);
  opacity: 0.6;
}

.caption {
  font-size: var(--text-sm);
  text-align: center;
  opacity: 0.8;
}

.dialog :deep(.actions) {
  justify-content: center;
}
</style>
