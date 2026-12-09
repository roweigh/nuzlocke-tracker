import { ref, watch, type Ref } from 'vue'
import { getPokemonTypes } from '@/api/pokeapi'

/**
 * Loads the full types (as of Gen V) of these species: encounters only keep the primary type.
 * Loads only while `enabled` is true (default: always). Species that fail to load are left out
 * (`typesOf` gives undefined) and counted in `failed`.
 */
export function useFullTypes(speciesIds: Ref<number[]>, enabled: Ref<boolean> = ref(true)) {
  const types = ref(new Map<number, string[]>())
  const loading = ref(false)
  const failed = ref(0)

  watch(
    [enabled, speciesIds],
    async ([on, ids]) => {
      const missing = ids.filter((id) => !types.value.has(id))
      if (!on || !missing.length) return
      loading.value = true
      const loaded = await Promise.allSettled(missing.map((id) => getPokemonTypes(id)))
      const next = new Map(types.value)
      let failures = 0
      loaded.forEach((r, i) => {
        if (r.status === 'fulfilled')
          next.set(
            missing[i]!,
            r.value.map((t) => t.name),
          )
        else failures++
      })
      types.value = next
      failed.value = failures
      loading.value = false
    },
    { immediate: true },
  )

  return { typesOf: (id: number) => types.value.get(id), loading, failed }
}
