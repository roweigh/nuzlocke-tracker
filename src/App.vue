<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink, RouterView, useRoute } from 'vue-router'
import { useShareStore } from './stores/share'
import { currentRun, routePath, type Page } from './stores/trackerStorage'

const route = useRoute()
const share = useShareStore()

const PAGES: { page: Page; text: string }[] = [
  { page: '', text: 'Encounters' },
  { page: 'box', text: 'Box' },
  { page: 'graveyard', text: 'Grave' },
]

/** A link to each page of the run, in the same run; the page being shown is marked. */
const links = computed(() => {
  // The run is read from the address bar, which changes on navigation or joining/leaving a run.
  void route.fullPath
  void share.shareId
  const run = currentRun()
  return PAGES.map(({ page, text }) => ({
    to: routePath(run, page),
    text,
    current: route.meta.page === page,
  }))
})
</script>

<template>
  <header class="app-header">
    <h1>Nuzlocke Tracker</h1>
    <nav class="pages" aria-label="Pages">
      <RouterLink
        v-for="l in links"
        :key="l.text"
        class="nav"
        :class="{ current: l.current }"
        :aria-current="l.current ? 'page' : undefined"
        :to="l.to"
      >
        {{ l.text }}
      </RouterLink>
    </nav>
  </header>

  <main>
    <RouterView />
  </main>
</template>

<style scoped>
.app-header {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem 1rem;
  padding-block: 1rem;
  border-bottom: 1px solid var(--color-border);
  margin-bottom: 1.5rem;
}

.app-header h1 {
  font-size: var(--text-xl);
  font-weight: 600;
}

.pages {
  display: flex;
}

/* The page links, styled like a small BaseToggle: joined segments, the current one filled. */
.nav {
  position: relative;
  padding: 0.35rem 0.75rem;
  border: 1px solid var(--color-border);
  background: var(--color-background-soft);
  color: var(--color-text);
  font-size: var(--text-sm);
  text-align: center;
  text-decoration: none;
}

.nav + .nav {
  border-left: 0;
}

.nav:first-child {
  border-radius: 6px 0 0 6px;
}

.nav:last-child {
  border-radius: 0 6px 6px 0;
}

.nav:hover {
  background: var(--color-background-mute);
}

.nav:focus-visible {
  outline: 2px solid var(--color-accent);
  outline-offset: 2px;
  z-index: 1;
}

/* The page being shown. */
.nav.current {
  background: var(--color-primary);
  color: #fff;
  font-weight: 600;
}

/* Phones: the page links take the full width under the title, in equal segments. */
@media (max-width: 640px) {
  .pages {
    width: 100%;
  }

  .nav {
    flex: 1;
  }
}
</style>
