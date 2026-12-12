import { ref, watch } from 'vue'
import { getPokemonTypes } from '@/api/pokeapi'

/**
 * Gen V types of the Pokémon with the given id, reloaded when the id changes. Empty if PokéAPI
 * couldn't be reached (types are a nice-to-have, so callers just leave them out).
 */
export function usePokemonTypes(id: () => number | undefined) {
  const types = ref<string[]>([])
  const loading = ref(false)

  watch(
    id,
    async (current) => {
      types.value = []
      loading.value = current !== undefined
      if (current === undefined) return
      try {
        const result = await getPokemonTypes(current)
        if (id() === current) types.value = result
      } catch {
        // Left empty.
      } finally {
        if (id() === current) loading.value = false
      }
    },
    { immediate: true },
  )

  return { types, loading }
}
