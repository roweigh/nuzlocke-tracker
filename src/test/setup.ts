// jsdom doesn't implement <dialog> modal methods; provide minimal stand-ins for tests.
if (typeof HTMLDialogElement !== 'undefined' && !HTMLDialogElement.prototype.showModal) {
  HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) {
    this.open = true
  }
  HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) {
    this.open = false
    this.dispatchEvent(new Event('close'))
  }
}

// Node 25+ defines its own global `localStorage`/`sessionStorage` (undefined unless started with
// --localstorage-file), which hides jsdom's working implementation. Point them back at jsdom's.
const jsdomWindow = (globalThis as { jsdom?: { window: Window } }).jsdom?.window
for (const key of ['localStorage', 'sessionStorage'] as const) {
  if (globalThis[key] === undefined && jsdomWindow) {
    Object.defineProperty(globalThis, key, { value: jsdomWindow[key], configurable: true })
  }
}

// jsdom doesn't lay anything out, so it has no scrollIntoView.
if (typeof Element !== 'undefined' && !Element.prototype.scrollIntoView) {
  Element.prototype.scrollIntoView = () => {}
}
