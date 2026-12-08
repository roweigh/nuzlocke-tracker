import { computed, onMounted, ref } from 'vue'
import {
  formatSlug,
  getLocationSpecies,
  idFromUrl,
  listSpecies,
  type NamedResource,
} from '@/api/pokeapi'
import { B2W2_VERSIONS } from '@/data/progression/b2w2'
import { B2W2_STARTERS, STARTER_LOCATION_SLUG, STARTER_SLUG } from '@/data/progression/starter'
import type { PokemonOption } from '@/components/PokemonCombobox.vue'
import { useSettingsStore } from '@/stores/settings'

/**
 * Species options for a Pokémon picker at a location: the species found there first
 * (`suggestions`), and every Gen I–V species (`allOptions`). Loads when the component mounts.
 */
export function usePokemonOptions(locationSlug: () => string) {
  const settings = useSettingsStore()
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

  /**
   * Pokémon found at a location. The Starter row offers just the starters; Aspertia City (where
   * PokéAPI lists the starters as gifts) leaves them out.
   */
  async function locationSuggestions(slug: string): Promise<NamedResource[]> {
    // Randomizer runs: what's found where is random, so there's no "Found here" group.
    if (settings.randomized) return []
    if (slug === STARTER_SLUG) return B2W2_STARTERS
    const found = await getLocationSpecies(slug, B2W2_VERSIONS)
    if (slug !== STARTER_LOCATION_SLUG) return found
    const starters = new Set(B2W2_STARTERS.map((s) => s.name))
    return found.filter((p) => !starters.has(p.name))
  }

  async function load() {
    const [speciesResult, locationResult] = await Promise.allSettled([
      listSpecies(),
      locationSuggestions(locationSlug()),
    ])

    if (speciesResult.status === 'fulfilled') allSpecies.value = speciesResult.value
    else speciesError.value = 'Could not load the Pokémon list. Close and try again.'

    if (locationResult.status === 'fulfilled') locationPokemon.value = locationResult.value
    else suggestionsError.value = 'Could not load suggestions for this location.'
    loading.value = false
  }

  onMounted(load)

  return {
    speciesByName,
    suggestions,
    allOptions,
    loading,
    speciesError,
    suggestionsError,
  }
}
