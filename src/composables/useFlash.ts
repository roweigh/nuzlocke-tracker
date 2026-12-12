import { onUnmounted, ref } from 'vue'

/** A short confirmation ("Copied!"): `on` is true for a moment after each `flash()`. */
export function useFlash(ms = 1500) {
  const on = ref(false)
  let timer: ReturnType<typeof setTimeout> | undefined

  function flash() {
    on.value = true
    clearTimeout(timer)
    timer = setTimeout(() => (on.value = false), ms)
  }

  onUnmounted(() => clearTimeout(timer))

  return { on, flash }
}
