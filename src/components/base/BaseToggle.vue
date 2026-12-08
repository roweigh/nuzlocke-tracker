<script setup lang="ts" generic="T extends string">
/** Segmented toggle: native radios (for keyboard + screen readers), styled as joined buttons. */
defineProps<{
  options: readonly {
    value: T
    label: string
    /** Background while picked (default: the app's green). */
    color?: string
    disabled?: boolean
  }[]
  /** The radios' `name`. */
  name: string
  /** Says what's being picked, for screen readers. Not needed inside a fieldset with a legend. */
  label?: string
  small?: boolean
}>()

const model = defineModel<T>({ required: true })
</script>

<template>
  <div
    class="segments"
    :class="{ small }"
    :role="label ? 'radiogroup' : undefined"
    :aria-label="label"
  >
    <label v-for="o in options" :key="o.value" :style="{ '--picked': o.color }">
      <input v-model="model" type="radio" :name="name" :value="o.value" :disabled="o.disabled" />
      {{ o.label }}
    </label>
  </div>
</template>

<style scoped>
.segments {
  display: flex;
}

label {
  flex: 1;
  position: relative;
  padding: 0.45rem 0.75rem;
  border: 1px solid var(--color-border);
  background: var(--color-background-soft);
  text-align: center;
  cursor: pointer;
  user-select: none;
}

.small label {
  padding-block: 0.35rem;
  font-size: var(--text-sm);
}

label + label {
  border-left: 0;
}

label:first-child {
  border-radius: 6px 0 0 6px;
}

label:last-child {
  border-radius: 0 6px 6px 0;
}

label:hover {
  background: var(--color-background-mute);
}

label:has(input:disabled) {
  background: var(--color-background-soft);
  opacity: 0.45;
  cursor: not-allowed;
}

label:has(input:checked) {
  background: var(--picked, var(--color-primary));
  color: #fff;
  font-weight: 600;
}

label:has(input:focus-visible) {
  outline: 2px solid var(--color-accent);
  outline-offset: 2px;
  z-index: 1;
}

input {
  position: absolute;
  opacity: 0;
  pointer-events: none;
}
</style>
