<script setup lang="ts">
import { useId } from 'vue'
import type { PokemonDraft } from '@/composables/usePokemonDraft'
import { NATURES } from '@/data/natures'
import { useSettingsStore } from '@/stores/settings'
import PokemonCombobox, { type PokemonOption } from '../../PokemonCombobox.vue'

/** The fields for one player's Pokémon: nickname, species, level, nature and shiny. */
withDefaults(
  defineProps<{
    /** Species found at the location, offered first. */
    suggested: PokemonOption[]
    all: PokemonOption[]
    loading?: boolean
    /** Added to each field's `name`, to tell two players' fields apart. */
    suffix?: string
  }>(),
  { suffix: '' },
)

const draft = defineModel<PokemonDraft>({ required: true })
/** The pair's nickname: in a soul link both players' Pokémon have the same one. */
const nickname = defineModel<string>('nickname', { required: true })

const settings = useSettingsStore()

const uid = useId()
</script>

<template>
  <label class="field">
    <span>Nickname <span v-if="settings.soulLink" class="muted">(shared)</span></span>
    <input
      v-model="nickname"
      class="input"
      :name="`nickname${suffix}`"
      maxlength="12"
      autocomplete="off"
    />
  </label>

  <div class="field">
    <label :for="`${uid}-species`">Pokémon</label>
    <PokemonCombobox
      v-model="draft.species"
      :input-id="`${uid}-species`"
      :name="`species${suffix}`"
      :suggested="suggested"
      :all="all"
      :loading="loading"
    />
  </div>

  <div class="stats">
    <label class="field level">
      <span>Level</span>
      <input
        v-model.number="draft.level"
        class="input"
        :name="`level${suffix}`"
        type="number"
        min="1"
        max="100"
      />
    </label>
    <label class="field">
      <span>Nature</span>
      <select v-model="draft.nature" class="input" :name="`nature${suffix}`">
        <option value="">—</option>
        <option v-for="n in NATURES" :key="n" :value="n">{{ n }}</option>
      </select>
    </label>
  </div>

  <label class="shiny">
    <input v-model="draft.shiny" type="checkbox" :name="`shiny${suffix}`" />
    <span>Shiny</span>
  </label>
</template>

<style scoped>
.stats {
  display: flex;
  gap: 0.75rem;
}

.level {
  flex: 0 0 5.5rem;
}

.shiny {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  align-self: flex-start;
  cursor: pointer;
}
</style>
