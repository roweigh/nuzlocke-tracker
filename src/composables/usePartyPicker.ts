import { computed, ref } from 'vue'
import { PARTY_LIMIT, useEncountersStore } from '@/stores/encounters'
import { plural } from '@/utils/text'

/**
 * Picking boxed pairs to add to the party: select several (in click order) up to the free party
 * slots. Pairs that leave the box (e.g. moved by someone else in a shared run) drop out.
 */
export function usePartyPicker() {
  const store = useEncountersStore()
  const picked = ref<string[]>([])

  /** Selected pairs' slugs, in click order (still boxed). */
  const selected = computed(() => {
    const boxed = new Set(store.boxMembers.map((m) => m.slug))
    return picked.value.filter((slug) => boxed.has(slug))
  })
  /** Free party slots. */
  const room = computed(() => PARTY_LIMIT - store.partyCount)
  const full = computed(() => selected.value.length >= room.value)

  const isSelected = (slug: string) => selected.value.includes(slug)

  function toggle(slug: string) {
    if (isSelected(slug)) picked.value = selected.value.filter((s) => s !== slug)
    else if (!full.value) picked.value = [...selected.value, slug]
  }

  const clear = () => {
    picked.value = []
  }

  const addLabel = computed(() =>
    selected.value.length > 1 ? `Add ${selected.value.length} to party` : 'Add to party',
  )
  const countText = computed(
    () => `${selected.value.length} selected · ${room.value} free ${plural(room.value, 'slot')}`,
  )

  return { selected, room, full, isSelected, toggle, clear, addLabel, countText }
}
