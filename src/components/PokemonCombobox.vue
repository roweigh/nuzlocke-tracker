<script setup lang="ts">
import { computed, nextTick, ref, useId, watch } from 'vue'
import { spriteUrl } from '@/api/pokeapi'
import PokemonSprite from './PokemonSprite.vue'
import { useFixedPopup } from '@/composables/useFixedPopup'

export interface PokemonOption {
  /** Species slug, e.g. `mr-mime`. */
  name: string
  /** National Dex number. */
  id: number
  label: string
}

const props = defineProps<{
  /** Shown first under "Found here", in the given order. */
  suggested: PokemonOption[]
  /** Every pickable species; shown under "All Pokémon" in dex order, minus the suggested ones. */
  all: PokemonOption[]
  loading?: boolean
  /** id for the text input, so an outside `<label for>` can point at it. */
  inputId?: string
  /** `name` attribute for the text input (default `species`). */
  name?: string
  /** Preview the selected Pokémon's shiny sprite. */
  shiny?: boolean
}>()

/** Selected species slug, or null when nothing valid is picked. */
const model = defineModel<string | null>({ default: null })

const uid = useId()
const listboxId = `${uid}-listbox`
const optionId = (name: string) => `${uid}-opt-${name}`

const input = ref<HTMLInputElement | null>(null)
const listbox = ref<HTMLUListElement | null>(null)
const open = ref(false)
const activeIndex = ref(-1)

// The list floats (position: fixed) below the field, independent of any scrolling parent.
const field = ref<HTMLElement | null>(null)
const { style: popupStyle } = useFixedPopup(field, open, () => 'below')

const byName = computed(() => {
  const map = new Map<string, PokemonOption>()
  for (const o of [...props.all, ...props.suggested]) map.set(o.name, o)
  return map
})

const selected = computed(() => (model.value ? byName.value.get(model.value) : undefined))
const query = ref('')

// Keep the text in sync when the selection is set from outside (e.g. prefill once data loads).
watch(
  selected,
  (opt) => {
    if (opt) query.value = opt.label
  },
  { immediate: true },
)

const normalize = (v: string) =>
  v
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, ' ')

function matches(o: PokemonOption, q: string): boolean {
  if (!q) return true
  if (normalize(o.label).includes(q)) return true
  const num = q.replace(/^#/, '')
  return /^\d+$/.test(num) && String(o.id).padStart(3, '0').includes(num.padStart(3, '0'))
}

/** Filter text; after a pick the input shows the full name, so treat that as "show everything". */
const filter = computed(() => {
  const q = normalize(query.value)
  return selected.value && q === normalize(selected.value.label) ? '' : q
})

const foundHere = computed(() => props.suggested.filter((o) => matches(o, filter.value)))

const others = computed(() => {
  const suggestedNames = new Set(props.suggested.map((o) => o.name))
  return props.all
    .filter((o) => !suggestedNames.has(o.name) && matches(o, filter.value))
    .sort((a, b) => a.id - b.id)
})

/** Flat list in display order, for keyboard navigation. */
const flat = computed(() => [...foundHere.value, ...others.value])
const activeOption = computed(() => flat.value[activeIndex.value])

function show() {
  if (open.value) return
  open.value = true
  const i = selected.value ? flat.value.findIndex((o) => o.name === selected.value!.name) : -1
  activeIndex.value = i >= 0 ? i : 0
  scrollActiveIntoView()
}

function hide() {
  open.value = false
  activeIndex.value = -1
}

function pick(o: PokemonOption) {
  model.value = o.name
  query.value = o.label
  hide()
}

function onInput() {
  model.value = null
  open.value = true
  activeIndex.value = 0
}

function move(delta: number) {
  if (!open.value) return show()
  const n = flat.value.length
  if (!n) return
  activeIndex.value = (activeIndex.value + delta + n) % n
  scrollActiveIntoView()
}

function onEnter(e: KeyboardEvent) {
  if (!open.value || !activeOption.value) return
  e.preventDefault() // don't submit the form
  pick(activeOption.value)
}

function onEscape(e: KeyboardEvent) {
  if (!open.value) return // let the dialog close
  e.preventDefault()
  e.stopPropagation()
  hide()
}

function onBlur() {
  hide()
  if (model.value) return
  const q = normalize(query.value)
  const exact = q ? [...byName.value.values()].find((o) => normalize(o.label) === q) : undefined
  if (exact) pick(exact)
}

/**
 * Scrolls only the listbox so the active option is visible (below the sticky group title).
 * Not `scrollIntoView`, which would also scroll the dialog around it.
 */
async function scrollActiveIntoView() {
  await nextTick()
  const o = activeOption.value
  const list = listbox.value
  if (!o || !list) return
  const el = list.querySelector<HTMLElement>(`#${CSS.escape(optionId(o.name))}`)
  if (!el) return
  const listRect = list.getBoundingClientRect()
  const rect = el.getBoundingClientRect()
  const titleHeight =
    el.closest('[role="group"]')?.querySelector<HTMLElement>('.group-title')?.offsetHeight ?? 0
  const top = rect.top - listRect.top + list.scrollTop
  if (rect.top < listRect.top + titleHeight) list.scrollTop = top - titleHeight
  else if (rect.bottom > listRect.bottom) list.scrollTop = top + rect.height - list.clientHeight
}

defineExpose({ focus: () => input.value?.focus() })
</script>

<template>
  <div ref="field" class="combobox">
    <input
      :id="inputId"
      ref="input"
      v-model="query"
      :name="name ?? 'species'"
      role="combobox"
      autocomplete="off"
      placeholder="Search by name or dex number"
      aria-autocomplete="list"
      :aria-expanded="open"
      :aria-controls="listboxId"
      :aria-activedescendant="open && activeOption ? optionId(activeOption.name) : undefined"
      @click="show"
      @input="onInput"
      @blur="onBlur"
      @keydown.down.prevent="move(1)"
      @keydown.up.prevent="move(-1)"
      @keydown.enter="onEnter"
      @keydown.esc="onEscape"
    />
    <span v-if="selected" class="selected-sprite">
      <PokemonSprite :id="selected.id" :shiny="shiny" :size="32" />
    </span>

    <ul
      v-show="open"
      :id="listboxId"
      ref="listbox"
      class="listbox"
      role="listbox"
      :style="popupStyle"
    >
      <li v-if="loading && !flat.length" class="note">Loading Pokémon…</li>
      <li v-else-if="!flat.length" class="note">No matches</li>

      <template
        v-for="group in [
          { key: 'found', title: 'Found here', items: foundHere },
          { key: 'all', title: 'All Pokémon', items: others },
        ]"
        :key="group.key"
      >
        <li
          v-if="group.items.length"
          role="group"
          :aria-labelledby="`${uid}-${group.key}`"
          :data-group="group.key"
        >
          <div :id="`${uid}-${group.key}`" class="group-title">{{ group.title }}</div>
          <ul class="options" role="presentation">
            <li
              v-for="o in group.items"
              :id="optionId(o.name)"
              :key="o.name"
              role="option"
              class="option"
              :class="{ active: activeOption?.name === o.name }"
              :aria-selected="model === o.name"
              @mousedown.prevent="pick(o)"
              @mousemove="activeIndex = flat.indexOf(o)"
            >
              <img :src="spriteUrl(o.id)" alt="" width="32" height="32" loading="lazy" />
              <span class="num">#{{ String(o.id).padStart(3, '0') }}</span>
              <span class="label">{{ o.label }}</span>
            </li>
          </ul>
        </li>
      </template>
    </ul>
  </div>
</template>

<style scoped>
.combobox {
  position: relative;
}

input {
  width: 100%;
  padding: 0.4rem 0.6rem;
  border: 1px solid var(--color-border);
  border-radius: 6px;
  background: var(--color-background-soft);
  color: var(--color-text);
  font: inherit;
}

/* The selected Pokémon's sprite sits at the start of the input. */
.combobox:has(.selected-sprite) input {
  padding-left: 2.6rem;
}

.selected-sprite {
  position: absolute;
  left: 0.3rem;
  top: 50%;
  width: 32px;
  height: 32px;
  transform: translateY(-50%);
  pointer-events: none;
}

/* Position and size come from useFixedPopup (position: fixed). */
.listbox {
  z-index: 1000;
  overflow-y: auto;
  margin: 0;
  padding: 0 0 0.25rem;
  list-style: none;
  border: 1px solid var(--color-border);
  border-radius: 6px;
  background: var(--color-background);
  box-shadow: 0 6px 20px rgb(0 0 0 / 0.25);
}

.group-title {
  position: sticky;
  top: 0;
  padding: 0.3rem 0.75rem;
  font-size: 0.75rem;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  /* Muted text without opacity, so the sticky background stays solid. */
  color: color-mix(in srgb, var(--color-text) 75%, transparent);
  background: var(--color-background);
}

.options {
  margin: 0;
  padding: 0;
  list-style: none;
}

.option {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0 0.75rem 0 0.4rem;
  cursor: pointer;
}

.option img {
  image-rendering: pixelated;
}

.option.active {
  background: var(--color-background-mute);
}

.option[aria-selected='true'] .label {
  font-weight: 600;
}

.num {
  min-width: 2.5rem;
  opacity: 0.6;
  font-size: 0.85rem;
  font-variant-numeric: tabular-nums;
}

.note {
  padding: 0.5rem 0.75rem;
  opacity: 0.6;
}
</style>
