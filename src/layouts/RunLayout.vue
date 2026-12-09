<script setup lang="ts">
import { onMounted } from 'vue'
import { RouterView, useRoute, useRouter } from 'vue-router'
import PartyStrips from '@/components/party/PartyStrips.vue'
import RunHeader from '@/components/RunHeader.vue'
import { useNextCapScroll } from '@/composables/useNextCapScroll'
import { useShareStore } from '@/stores/share'
import { currentRun, routePath } from '@/stores/trackerStorage'

/**
 * The frame around every page of a run: the party strips, the run header and attempt tabs. Stays
 * mounted while switching pages.
 */
const share = useShareStore()
const router = useRouter()
const route = useRoute()
const nextCap = useNextCapScroll()

/** The next cap is in the tracker's list: go there if needed, and scroll to it. */
function showNextCap() {
  nextCap.request()
  if (route.meta.page !== '') router.push(routePath(currentRun(), ''))
}

// Open the shared run in a `/run/<id>` link.
onMounted(() => share.init())
</script>

<template>
  <section>
    <PartyStrips />
    <RunHeader @scroll-to-next-cap="showNextCap" />
    <RouterView />
  </section>
</template>
