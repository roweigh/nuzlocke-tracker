import { createRouter, createWebHistory, type RouteRecordRaw } from 'vue-router'
import RunLayout from '../layouts/RunLayout.vue'
import type { Page } from '../stores/trackerStorage'
import HomeView from '../views/HomeView.vue'

declare module 'vue-router' {
  interface RouteMeta {
    /** Which page of the run this is (see trackerStorage). */
    page?: Page
  }
}

const PairsView = () => import('../views/PairsView.vue')

/** The pages of a run: the tracker, the box and the graveyard. */
const pages = (prefix: string): RouteRecordRaw[] => [
  { path: '', name: prefix || 'home', component: HomeView, meta: { page: '' } },
  {
    path: 'box',
    name: `${prefix && `${prefix}-`}box`,
    component: PairsView,
    props: { kind: 'box' },
    meta: { page: 'box' },
  },
  {
    path: 'graveyard',
    name: `${prefix && `${prefix}-`}graveyard`,
    component: PairsView,
    props: { kind: 'graveyard' },
    meta: { page: 'graveyard' },
  },
]

/**
 * The own tracker's pages, and the same pages in a shared run (the stores read the run's ID from
 * the address bar, see trackerStorage). Both share the run layout.
 */
export const routes: RouteRecordRaw[] = [
  { path: '/', component: RunLayout, children: pages('') },
  { path: '/run/:id', component: RunLayout, children: pages('run') },
]

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes,
})

export default router
