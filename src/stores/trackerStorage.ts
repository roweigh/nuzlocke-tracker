import { watch } from 'vue'

/**
 * A shared run's link: `/run/<id>` (under the app's base path), optionally followed by a page
 * (`/run/<id>/box`). Without it, the page shows this browser's own tracker (`/`, `/box`).
 */
const PATH = /^(?:run\/([^/]+)\/?)?(box|graveyard)?\/?$/

/** A page of the app: the tracker (`''`), the box or the graveyard. */
export type Page = '' | 'box' | 'graveyard'

function parsePath(): { run: string | null; page: Page } {
  const base = import.meta.env.BASE_URL
  const path = window.location.pathname
  const match = path.startsWith(base) ? PATH.exec(path.slice(base.length)) : null
  if (!match) return { run: null, page: '' }
  let run: string | null = null
  try {
    run = match[1] ? decodeURIComponent(match[1]) || null : null
  } catch {
    // Malformed ID: treated as no run.
  }
  return { run, page: (match[2] as Page | undefined) ?? '' }
}

/** The shared run in the address bar, if any. */
export const currentRun = (): string | null => parsePath().run

/** The page in the address bar. */
export const currentPage = (): Page => parsePath().page

/** A page's address for the router (without the base path), in a shared run or the own tracker. */
export function routePath(id: string | null, page: Page = currentPage()): string {
  const run = id ? `/run/${encodeURIComponent(id)}` : ''
  return `${run}${page ? `/${page}` : ''}` || '/'
}

/** A page's full address (with the base path). Defaults to the page being shown. */
export function runPath(id: string | null, page: Page = currentPage()): string {
  return import.meta.env.BASE_URL + routePath(id, page).slice(1)
}

/** Shows `/run/<id>` (or the own tracker's address) in the address bar without reloading. */
export function setRunPath(id: string | null) {
  const { search, hash } = window.location
  window.history.replaceState(window.history.state, '', runPath(id) + search + hash)
}

/** Older links were `?run=<id>`: moves them to `/run/<id>`. Call before the app starts. */
export function migrateRunQuery() {
  const url = new URL(window.location.href)
  const id = url.searchParams.get('run')
  if (!id) return
  url.searchParams.delete('run')
  window.history.replaceState(window.history.state, '', runPath(id) + url.search + url.hash)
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

/** Saves what `source` returns (as JSON) under `key` whenever it changes. Call from a store. */
export function persist(key: string, source: () => unknown) {
  watch(
    source,
    (value) => {
      try {
        writeSaved(key, JSON.stringify(value))
      } catch {
        // Storage full or blocked (private mode): keep working in memory.
      }
    },
    { deep: true },
  )
}
