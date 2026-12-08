import { computed, nextTick, reactive, watch, type Ref } from 'vue'
import { idFromUrl, type NamedResource } from '@/api/pokeapi'
import type { PlayerPokemon } from '@/stores/encounters'
import { usePokemonTypes } from './usePokemonTypes'

/** One player's Pokémon while it's being edited (see PokemonFields.vue). */
export interface PokemonDraft {
  species: string | null
  level: number | ''
  nature: string
  shiny: boolean
}

/** Editing one player's Pokémon, starting from `initial` (if any). */
export function usePokemonDraft(
  initial: () => PlayerPokemon | null | undefined,
  speciesByName: Ref<Map<string, NamedResource>>,
) {
  const start = initial()
  const draft = reactive<PokemonDraft>({
    species: start?.species ?? null,
    level: start?.level ?? '',
    nature: start?.nature ?? '',
    shiny: !!start?.shiny,
  })

  /** The picked species, once the list has loaded. */
  const picked = computed(() =>
    draft.species ? speciesByName.value.get(draft.species) : undefined,
  )

  /** Dex id of the picked species (falls back to the initial one while the list loads). */
  const speciesId = computed(() => {
    if (picked.value) return idFromUrl(picked.value.url)
    const p = initial()
    return p && p.species === draft.species ? p.speciesId : undefined
  })

  // Gen V primary type, saved for the party's dupe-type warning. Only looked up if not saved yet.
  const savedType = computed(() => {
    const p = initial()
    return p && p.speciesId === speciesId.value ? p.primaryType : undefined
  })
  const { types, loading } = usePokemonTypes(() => (savedType.value ? undefined : speciesId.value))

  /** Resolves once the picked Pokémon's type is known (or couldn't be loaded). */
  async function typeSettled(): Promise<void> {
    await nextTick() // let the lookup start, if the species was only just picked
    if (!loading.value) return
    await new Promise<void>((resolve) => {
      const stop = watch(loading, (busy) => {
        if (busy) return
        stop()
        resolve()
      })
    })
  }

  /** Blank, or a whole number from 1 to 100. */
  const levelValid = computed(() => {
    if (draft.level === '') return true
    const level = Number(draft.level)
    return Number.isInteger(level) && level >= 1 && level <= 100
  })

  /** The Pokémon to save, or null if none is picked. */
  function toPokemon(): PlayerPokemon | null {
    if (!picked.value) return null
    return {
      species: picked.value.name,
      speciesId: idFromUrl(picked.value.url),
      level: draft.level === '' ? undefined : Number(draft.level),
      nature: draft.nature || undefined,
      primaryType: savedType.value ?? types.value[0]?.name,
      ...(draft.shiny ? { shiny: true } : {}),
    }
  }

  return { draft, speciesId, typeSettled, levelValid, toPokemon }
}
