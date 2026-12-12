<script setup lang="ts">
/** An on/off setting: its label and explanation on the left, a switch on the right. */
defineProps<{
  label: string
  hint: string
  /** The checkbox's `name`. */
  name: string
}>()

const model = defineModel<boolean>({ required: true })
</script>

<template>
  <label class="switch-row">
    <span class="switch-text">
      <span class="label-strong">{{ label }}</span>
      <span class="muted">{{ hint }}</span>
    </span>
    <input v-model="model" type="checkbox" :name="name" class="switch" role="switch" />
  </label>
</template>

<style scoped>
.switch-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  cursor: pointer;
}

.switch-text {
  display: flex;
  flex-direction: column;
}

.label-strong {
  font-weight: 600;
}

/* Checkbox styled as a switch. */
.switch {
  appearance: none;
  position: relative;
  flex: none;
  width: 2.4rem;
  height: 1.35rem;
  margin: 0;
  border-radius: 999px;
  background: var(--color-border);
  cursor: pointer;
  transition: background-color 0.15s ease;
}

.switch::after {
  content: '';
  position: absolute;
  top: 0.15rem;
  left: 0.15rem;
  width: 1.05rem;
  height: 1.05rem;
  border-radius: 50%;
  background: #fff;
  transition: transform 0.15s ease;
}

.switch:checked {
  background: var(--color-primary);
}

.switch:checked::after {
  transform: translateX(1.05rem);
}

.switch:focus-visible {
  outline: 2px solid var(--color-accent);
  outline-offset: 2px;
}
</style>
