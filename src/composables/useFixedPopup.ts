import { onBeforeUnmount, ref, watch, type Ref } from 'vue'

const GAP = 4
const MARGIN = 8
const MAX_LIST_HEIGHT = 256
const MIN_ROOM_BELOW = 160

/**
 * Positions a popup with `position: fixed` below an anchor element (above if there's no room), so
 * it floats over everything: it isn't clipped by (and doesn't grow the scroll area of) any
 * scrolling parent, such as a dialog. Re-measures on resize and on any scroll while open.
 */
export function useFixedPopup(anchor: Ref<HTMLElement | null>, open: Ref<boolean>) {
  const style = ref<Record<string, string>>({ position: 'fixed' })

  function update() {
    const el = anchor.value
    if (!el) return
    const r = el.getBoundingClientRect()
    const vh = window.innerHeight
    const roomBelow = vh - r.bottom - GAP - MARGIN
    const roomAbove = r.top - GAP - MARGIN
    const flip = roomBelow < MIN_ROOM_BELOW && roomAbove > roomBelow
    const room = Math.max(0, flip ? roomAbove : roomBelow)
    style.value = {
      position: 'fixed',
      left: `${r.left}px`,
      width: `${r.width}px`,
      maxHeight: `${Math.min(MAX_LIST_HEIGHT, room)}px`,
      ...(flip ? { bottom: `${vh - r.top + GAP}px` } : { top: `${r.bottom + GAP}px` }),
    }
  }

  function listen(on: boolean) {
    const method = on ? 'addEventListener' : 'removeEventListener'
    window[method]('resize', update)
    window[method]('scroll', update, true)
  }

  watch(
    open,
    (isOpen, wasOpen) => {
      if (isOpen) {
        update()
        if (!wasOpen) listen(true)
      } else if (wasOpen) {
        listen(false)
      }
    },
    { immediate: true },
  )

  onBeforeUnmount(() => {
    if (open.value) listen(false)
  })

  return { style, update }
}
