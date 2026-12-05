<script setup lang="ts">
import { computed } from 'vue'
import { formatSlug } from '@/api/pokeapi'
import { usePokemonTypes } from '@/composables/usePokemonTypes'
import type { TeamMember } from '@/data/progression/b2w2LevelCaps'
import PokemonSprite from './PokemonSprite.vue'

/** One of a boss's Pokémon: a sprite, with its name, level and types in the tooltip. */
const props = defineProps<{ member: TeamMember }>()

// Gen V types from PokéAPI; left out of the tooltip if it's unavailable.
const { types } = usePokemonTypes(() => props.member.speciesId)

const tooltip = computed(() =>
  [
    formatSlug(props.member.species),
    `Lv ${props.member.level}`,
    ...(types.value.length ? [types.value.map((t) => formatSlug(t.name)).join(' / ')] : []),
  ].join(' · '),
)
</script>

<template>
  <li class="team-mon" :title="tooltip">
    <PokemonSprite :id="member.speciesId" :size="40" />
  </li>
</template>

<style scoped>
.team-mon {
  display: block;
  width: 40px;
  height: 40px;
}
</style>
