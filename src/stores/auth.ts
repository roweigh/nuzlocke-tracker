import { ref } from 'vue'
import { acceptHMRUpdate, defineStore } from 'pinia'
import { syncConfigured } from '@/sync/config'
import { getAuthApi, type AuthApi, type User } from '@/sync/auth'

const message = (e: unknown) => (e instanceof Error ? e.message : String(e))

const NOT_ENABLED =
  "Google sign-in isn't enabled for this site yet (Firebase console → Authentication → Sign-in method → Google)."

/** Firebase errors that mean the project isn't set up yet, in plain words. */
const SETUP_ERRORS: Record<string, string> = {
  'auth/configuration-not-found': NOT_ENABLED,
  'auth/operation-not-allowed': NOT_ENABLED,
  'auth/unauthorized-domain':
    "This site's domain isn't allowed to sign in yet (Firebase console → Authentication → Settings → Authorized domains).",
  'auth/popup-blocked': 'The sign-in popup was blocked: allow popups for this site and try again.',
}

/** Google sign-in. Only needed for shared runs: local tracking works signed out. */
export const useAuthStore = defineStore('auth', () => {
  const user = ref<User | null>(null)
  /** True once we know whether someone is signed in. */
  const ready = ref(false)
  const busy = ref(false)
  const error = ref<string | null>(null)

  let api: AuthApi | null = null
  let started: Promise<void> | null = null

  /** Loads sign-in (if sharing is set up) and follows the signed-in user. */
  function init(): Promise<void> {
    started ??= (async () => {
      if (!syncConfigured) {
        ready.value = true
        return
      }
      try {
        api = await getAuthApi()
      } catch (e) {
        error.value = `Couldn't load sign-in: ${message(e)}`
        ready.value = true
        return
      }
      await new Promise<void>((resolve) => {
        api!.onUser((u) => {
          user.value = u
          ready.value = true
          resolve()
        })
      })
    })()
    return started
  }

  async function signIn() {
    await init()
    if (!api) return
    busy.value = true
    error.value = null
    try {
      await api.signIn()
    } catch (e) {
      const code = (e as { code?: string } | null)?.code
      // Closing the popup isn't an error worth showing.
      if (code !== 'auth/popup-closed-by-user' && code !== 'auth/cancelled-popup-request') {
        error.value = (code && SETUP_ERRORS[code]) ?? `Couldn't sign in: ${message(e)}`
      }
    } finally {
      busy.value = false
    }
  }

  async function signOut() {
    await api?.signOut()
  }

  return { user, ready, busy, error, init, signIn, signOut }
})

if (import.meta.hot) import.meta.hot.accept(acceptHMRUpdate(useAuthStore, import.meta.hot))
