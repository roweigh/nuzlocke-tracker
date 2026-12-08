/** A shared run's link: `?run=<id>`. Without it, the page shows this browser's own tracker. */
export const RUN_PARAM = 'run'

/** The shared run in the address bar, if any. */
export function currentRun(): string | null {
  return new URLSearchParams(window.location.search).get(RUN_PARAM) || null
}

/** Shows (or removes) `?run=<id>` in the address bar without reloading. */
export function setRunParam(id: string | null) {
  const url = new URL(window.location.href)
  if (id) url.searchParams.set(RUN_PARAM, id)
  else url.searchParams.delete(RUN_PARAM)
  window.history.replaceState(window.history.state, '', url)
}

/**
 * Where the stores' data is saved. This browser's own tracker is in localStorage. A shared run is
 * kept apart, in the tab's sessionStorage (so it shows straight away on a reload): the own tracker
 * is never touched by it, even with both open in different tabs.
 */
export function readSaved(key: string): string | null {
  const run = currentRun()
  return run ? sessionStorage.getItem(`${key}@${run}`) : localStorage.getItem(key)
}

export function writeSaved(key: string, value: string) {
  const run = currentRun()
  if (run) sessionStorage.setItem(`${key}@${run}`, value)
  else localStorage.setItem(key, value)
}
