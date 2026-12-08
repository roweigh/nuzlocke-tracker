<script setup lang="ts">
import { computed, ref } from 'vue'
import { formatSlug, idFromUrl, type NamedResource } from '@/api/pokeapi'

import { useAttemptsStore } from '@/stores/attempts'
import { useProgressStore } from '@/stores/progress'

import EncounterRow from './EncounterRow.vue'
import TrainerRow from './TrainerRow.vue'

import { B2W2_PROGRESSION } from '@/data/progression/b2w2'
import { B2W2_LEVEL_CAPS, type LevelCap } from '@/data/progression/b2w2LevelCaps'
import { orderLocations } from '@/data/progression/order'
import { STARTER_NAME, STARTER_SLUG } from '@/data/progression/starter'

const attempts = useAttemptsStore()
const progress = useProgressStore()

const props = defineProps<{ locations: NamedResource[] }>()
const order = [...new Set([...B2W2_PROGRESSION.story, ...B2W2_PROGRESSION.postGame])]

/** Every location in one list: the starter, then the story, then post-game. */
const items = computed(() => [
  { id: STARTER_SLUG, slug: STARTER_SLUG, name: STARTER_NAME },
  ...orderLocations(props.locations, order).map((l) => ({
    id: idFromUrl(l.url),
    slug: l.name,
    name: formatSlug(l.name).replace(/^Unova /, ''),
  })),
])

/** Level-cap milestones, keyed by the story location they follow. */
const capsAfter = new Map<string, LevelCap[]>()
for (const cap of B2W2_LEVEL_CAPS) {
  capsAfter.set(cap.after, [...(capsAfter.get(cap.after) ?? []), cap])
}

const list = ref<HTMLElement | null>(null)

/** Centres the upcoming trainer on the screen (if any are left to beat). */
function scrollToNextCap() {
  const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  list.value
    ?.querySelector(`[data-cap="${progress.nextCap?.id}"]`)
    ?.scrollIntoView({ block: 'center', behavior: reduceMotion ? 'auto' : 'smooth' })
}

defineExpose({ scrollToNextCap })
</script>

<template>
  <div
    ref="list"
    class="flex-col rows"
    role="tabpanel"
    :aria-labelledby="`attempt-tab-${attempts.activeId}`"
    :data-attempt="attempts.activeId"
  >
    <!-- Keyed by attempt so each row's local state (expanded, dialogs) resets on switching. -->
    <template v-for="(loc, i) in items" :key="`${attempts.activeId}:${loc.id}`">
      <EncounterRow :index="i + 1" :name="loc.name" :slug="loc.slug" />
      <TrainerRow v-for="cap in capsAfter.get(loc.slug) ?? []" :key="cap.id" :cap="cap" />
    </template>
  </div>
</template>

<style scoped>
.rows {
  gap: 0.4rem;
  margin-bottom: 1.5rem;
}
</style>
