<script setup lang="ts">
import { onUnmounted, watchEffect } from 'vue'
import { useSettingsStore } from '@/stores/settings'
import CurrentParty from './CurrentParty.vue'

/** Both players' party strips (just player 1's when not a soul link). */
const settings = useSettingsStore()

// Single-player runs have only the left party strip; the page reserves space for one side.
watchEffect(() => document.body.classList.toggle('solo', !settings.soulLink))
onUnmounted(() => document.body.classList.remove('solo'))
</script>

<template>
  <div class="party-strips">
    <CurrentParty :player="0" />
    <CurrentParty v-if="settings.soulLink" :player="1" />
  </div>
</template>

<style scoped>
/* Narrow screens: the two party rows stack above the page. Wide screens: the strips are pinned. */
@media (max-width: 1099.98px) {
  .party-strips {
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
    margin-bottom: 1.5rem;
  }
}
</style>
