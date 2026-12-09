import { ref } from 'vue'

/**
 * A request to scroll the tracker's list to the next level cap. The next-cap button is in the run
 * layout, the list in the tracker page (which may not be showing yet): the button asks, the
 * tracker page scrolls once its list is there.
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
