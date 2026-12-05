import { computed, ref } from 'vue'
import {
  formatSlug,
  getLocationSpecies,
  idFromUrl,
  listSpecies,
  type NamedResource,
} from '@/api/pokeapi'
import { B2W2_VERSIONS } from '@/data/progression/b2w2'
import type { PokemonOption } from '@/components/PokemonCombobox.vue'

/**
 * Species options for a Pokémon picker at a location: the species found there first
 * (`suggestions`), and every Gen I–V species (`allOptions`). Call `load()` once mounted.
 */
export function usePokemonOptions(locationSlug: () => string) {
  const allSpecies = ref<NamedResource[]>([])
  const speciesError = ref<string | null>(null)
  const locationPokemon = ref<NamedResource[]>([])
  const loading = ref(true)
  const suggestionsError = ref<string | null>(null)

  const speciesByName = computed(() => new Map(allSpecies.value.map((s) => [s.name, s])))

  /** Maps a Pokémon (which may be a form, e.g. `basculin-red-striped`) to its species. */
  function toSpecies(pokemonName: string): NamedResource | undefined {
    const exact = speciesByName.value.get(pokemonName)
    if (exact) return exact
    return allSpecies.value
      .filter((s) => pokemonName.startsWith(`${s.name}-`))
      .sort((a, b) => b.name.length - a.name.length)[0]
  }

  const toOption = (s: NamedResource): PokemonOption => ({
    name: s.name,
    id: idFromUrl(s.url),
    label: formatSlug(s.name),
  })

  /** Species found at this location (forms merged into their species), de-duplicated, dex order. */
  const suggestions = computed(() => {
    const seen = new Set<string>()
    const out: PokemonOption[] = []
    for (const p of locationPokemon.value) {
      const s = toSpecies(p.name)
      if (!s || seen.has(s.name)) continue
      seen.add(s.name)
      out.push(toOption(s))
    }
    return out.sort((a, b) => a.id - b.id)
  })

  const allOptions = computed(() => allSpecies.value.map(toOption))

  async function load() {
    const [speciesResult, locationResult] = await Promise.allSettled([
      listSpecies(),
      getLocationSpecies(locationSlug(), B2W2_VERSIONS),
    ])

    if (speciesResult.status === 'fulfilled') allSpecies.value = speciesResult.value
    else speciesError.value = 'Could not load the Pokémon list. Close and try again.'

    if (locationResult.status === 'fulfilled') locationPokemon.value = locationResult.value
    else suggestionsError.value = 'Could not load suggestions for this location.'
    loading.value = false
  }

  return {
    allSpecies,
    speciesByName,
    suggestions,
    allOptions,
    loading,
    speciesError,
    suggestionsError,
    load,
  }
}
