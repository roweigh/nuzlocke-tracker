<script setup lang="ts">
import { computed, ref } from 'vue'
import { formatSlug } from '@/api/pokeapi'
import { PARTY_LIMIT, useEncountersStore } from '@/stores/encounters'
import { useSettingsStore } from '@/stores/settings'
import { useShareStore } from '@/stores/share'
import BoxPickerDialog from './BoxPickerDialog.vue'
import PartySlot, { type Clash } from './PartySlot.vue'

const props = defineProps<{
  /** 0 = left strip (player 1), 1 = right strip (player 2). */
  player: 0 | 1
}>()

const store = useEncountersStore()
const settings = useSettingsStore()
const share = useShareStore()

const name = computed(() => settings.displayName(props.player))

/**
 * Dupe-type clash for this player's Pokémon in the pair at `ownSlug`: its primary type and the
 * *other* party Pokémon sharing it (the Pokémon itself is left out). Null if there's no clash.
 */
function clashFor(primaryType: string | undefined, ownSlug: string | undefined): Clash | null {
  const entries = primaryType ? store.partyTypeDuplicates.get(primaryType) : undefined
  if (!primaryType || !entries) return null
  const others = entries
    .filter(({ slug, player }) => !(slug === ownSlug && player === props.player))
    .map(({ slug, player }) => {
      const e = store.get(slug)
      return {
        // Only one player when not a soul link, so no "who" needed.
        player: settings.soulLink ? settings.displayName(player) : '',
        nickname: e?.nickname,
        species: formatSlug(e?.players[player]?.species ?? ''),
      }
    })
  return others.length ? { type: primaryType, others } : null
}

// --- Clicking slots: a Pokémon goes to the box; an empty slot opens the box to pick from ----
const pickerOpen = ref(false)

function onActivate(slug: string, filled: boolean) {
  if (share.guest) return
  if (filled) store.setPlacement(slug, 'box')
  else pickerOpen.value = true
}

function onAdd(slugs: string[]) {
  store.addToParty(slugs)
  pickerOpen.value = false
}

/** Exactly PARTY_LIMIT slots; slot i holds this player's Pokémon from the i-th party pair. */
const slots = computed(() =>
  Array.from({ length: PARTY_LIMIT }, (_, i) => {
    const member = store.partyMembers[i]
    const pokemon = member?.encounter.players[props.player] ?? null
    return {
      key: member?.slug ?? `empty-${i}`,
      pokemon,
      nickname: member?.encounter.nickname,
      clash: clashFor(pokemon?.primaryType, member?.slug),
    }
  }),
)
</script>

<template>
  <aside
    class="party-strip"
    :class="player === 0 ? 'left' : 'right'"
    :data-player="player"
    :aria-label="`${name}'s party`"
  >
    <!-- Small name label (the aside's label names the strip for screen readers). -->
    <div class="strip-name" aria-hidden="true">{{ name }}</div>
    <ol class="slots">
      <li v-for="s in slots" :key="s.key">
        <PartySlot
          :pokemon="s.pokemon"
          :nickname="s.nickname"
          :clash="s.clash"
          :tip-side="player === 0 ? 'right' : 'left'"
          :readonly="share.guest"
          @activate="onActivate(s.key, !!s.pokemon)"
        />
      </li>
    </ol>

    <BoxPickerDialog v-if="pickerOpen" :player="player" @add="onAdd" @close="pickerOpen = false" />
  </aside>
</template>

<style scoped>
.party-strip {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  background: var(--color-background);
}

/* The player's name: small and uppercase. */
.strip-name {
  overflow: hidden;
  font-size: 0.75rem;
  font-weight: 600;
  letter-spacing: 0.05em;
  text-overflow: ellipsis;
  text-transform: uppercase;
  white-space: nowrap;
  opacity: 0.8;
}

.slots {
  margin: 0;
  padding: 0;
  list-style: none;
}

/* Narrow screens: a compact horizontal row of sprites above the list. */
@media (max-width: 1099.98px) {
  .slots {
    display: grid;
    grid-template-columns: repeat(6, minmax(0, 1fr));
    gap: 0.35rem;
  }

  /* Six equal square tiles; the sprite fills each one. */
  .slots li {
    aspect-ratio: 1;
    min-width: 0;
  }

  .slots :deep(.slot) {
    padding: 0.15rem;
  }

  /* Name/species/types stay available to screen readers and in the tooltip. */
  .slots :deep(.info) {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }
}

/* Wide screens: pinned to the screen edge, full height, vertical slots. */
@media (min-width: 1100px) {
  .party-strip {
    position: fixed;
    z-index: 5;
    top: 0;
    bottom: 0;
    width: var(--party-strip-width);
    padding: 1rem 0.75rem;
    overflow-y: auto;
    /* Big sprites bleed a little past their slots; never scroll sideways. */
    overflow-x: hidden;
  }

  .party-strip.left {
    left: 0;
    border-right: 1px solid var(--color-border);
  }

  .party-strip.right {
    right: 0;
    border-left: 1px solid var(--color-border);
  }

  /* Six equal rows sharing the strip's height (below the name); the strip scrolls if they'd
     get shorter than 6.5rem. */
  .slots {
    flex: 1;
    min-height: 0;
    display: grid;
    grid-template-rows: repeat(6, minmax(6.5rem, 1fr));
    gap: 0.5rem;
  }

  .slots li {
    min-height: 0;
  }
}
</style>
