<script setup lang="ts">
import { formatSlug } from '@/api/pokeapi'
import type { Encounter, FaintedBy } from '@/stores/encounters'
import { useSettingsStore, type Player } from '@/stores/settings'
import { fullName } from '@/utils/names'
import BaseDialog from '../../base/BaseDialog.vue'
import PokemonSprite from '../../PokemonSprite.vue'

/** Soul link: asks which of the pair actually fainted (both die), or blames them both. */
const props = defineProps<{ encounter: Encounter }>()

const emit = defineEmits<{
  pick: [faintedBy: FaintedBy]
  close: []
}>()

const settings = useSettingsStore()

/** e.g. "Roy's Twin (Patrat)", or "Roy's Patrat" without a nickname. */
function label(i: Player): string {
  const p = props.encounter.players[i]
  const species = p ? formatSlug(p.species) : '—'
  return `${settings.displayName(i)}'s ${fullName(species, props.encounter.nickname)}`
}
</script>

<template>
  <BaseDialog title="Who fainted?" width="26rem" close-text="Cancel" @close="emit('close')">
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
  </BaseDialog>
</template>

<style scoped>
.choices {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 0.5rem;
}

.choice {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.25rem;
  padding: 0.6rem 0.5rem;
  border: 1px solid var(--color-border);
  border-radius: 8px;
  background: var(--color-background-soft);
  color: var(--color-text);
  font: inherit;
  cursor: pointer;
}

.choice:hover,
.choice:focus-visible {
  background: var(--color-background-mute);
}

.choice:focus-visible {
  outline: 2px solid var(--color-accent);
  outline-offset: -2px;
}

.sprite {
  display: block;
  width: 48px;
  height: 48px;
}

.label {
  font-size: var(--text-sm);
  font-weight: 600;
  text-align: center;
}

/* The joke option. */
.choice.shared {
  padding: 0.5rem;
  font-style: italic;
  opacity: 0.8;
}
</style>
