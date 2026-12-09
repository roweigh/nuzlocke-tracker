import { h } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, type Pinia } from 'pinia'
import { createMemoryHistory, createRouter, RouterView } from 'vue-router'
import { useNextCapScroll } from '@/composables/useNextCapScroll'
import { routes } from '@/router'

/**
 * Mounts the app's pages as the app does (run layout + page) at `path`, with a fresh pinia unless
 * one is given. Returns the wrapper, pinia and router.
 */
export async function mountRunPage(
  path = '/',
  { pinia = createPinia(), attach = false }: { pinia?: Pinia; attach?: boolean } = {},
) {
  useNextCapScroll().done() // module state: don't carry a request over from another test
  const router = createRouter({ history: createMemoryHistory(), routes })
  await router.push(path)
  await router.isReady()
  const wrapper = mount(
    { render: () => h(RouterView) },
    { global: { plugins: [pinia, router] }, attachTo: attach ? document.body : undefined },
  )
  await flushPromises()
  return { wrapper, pinia, router }
}
