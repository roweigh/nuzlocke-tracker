<script setup lang="ts">
import { onMounted } from 'vue'
import { RouterView } from 'vue-router'
import PartyStrips from '@/components/party/PartyStrips.vue'
import RunHeader from '@/components/RunHeader.vue'
import { useNextCapScroll } from '@/composables/useNextCapScroll'
import { useShareStore } from '@/stores/share'

/**
 * The frame around every page of a run: the party strips, the run header and attempt tabs. Stays
 * mounted while switching pages.
 */
const share = useShareStore()
const nextCap = useNextCapScroll()

/** Scroll the encounter list to the next cap (once it has loaded). */
const showNextCap = () => nextCap.request()

// Open the shared run in a `/run/<id>` link.
onMounted(() => share.init())
</script>

<template>
  <section>
    <RunHeader @scroll-to-next-cap="showNextCap" />
    <!-- After the header: on narrow screens the party rows sit below the attempt tabs. -->
    <PartyStrips />
    <RouterView />
  </section>
</template>
