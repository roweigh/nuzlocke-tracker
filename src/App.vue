<script setup lang="ts">
import { RouterView } from 'vue-router'
</script>

<template>
  <header class="app-header">
    <h1>Nuzlocke Tracker</h1>
  </header>

  <main>
    <RouterView />
  </main>
</template>

<style scoped>
.app-header {
  padding-block: 1rem;
  border-bottom: 1px solid var(--color-border);
  margin-bottom: 1.5rem;
}

.app-header h1 {
  font-size: var(--text-xl);
  font-weight: 600;
}
</style>
