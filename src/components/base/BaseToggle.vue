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
label {
  flex: 1;
  cursor: pointer;
  user-select: none;
}

label:has(input:disabled) {
  opacity: 0.45;
  cursor: not-allowed;
}

/* No hover effect. */
label:has(input:disabled:not(:checked)) {
  background: var(--color-background-soft);
}

input {
  position: absolute;
  opacity: 0;
  pointer-events: none;
}
</style>
