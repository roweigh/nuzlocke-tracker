import { ref } from 'vue'

/**
 * A request to scroll the encounter list to the next level cap. The next-cap button is in the run
 * header, outside the list (which may still be loading): the button asks, and the list scrolls
 * once it's there.
 */
const pending = ref(false)

export function useNextCapScroll() {
  return {
    pending,
    request: () => {
      pending.value = true
    },
    done: () => {
      pending.value = false
    },
  }
}
