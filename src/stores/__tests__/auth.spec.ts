import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useAuthStore } from '../auth'

const fake = vi.hoisted(() => ({
  signInError: null as unknown,
  user: null as { uid: string; name: string; photo: null } | null,
  listener: null as ((u: unknown) => void) | null,
}))

vi.mock('@/sync/config', () => ({ syncConfigured: true, firebaseConfig: {} }))
vi.mock('@/sync/auth', () => ({
  getAuthApi: () =>
    Promise.resolve({
      onUser(cb: (u: unknown) => void) {
        fake.listener = cb
        cb(fake.user)
        return () => {}
      },
      async signIn() {
        if (fake.signInError) throw fake.signInError
        fake.user = { uid: 'u1', name: 'Roy', photo: null }
        fake.listener?.(fake.user)
      },
      async signOut() {},
    }),
}))

const firebaseError = (code: string) =>
  Object.assign(new Error(`Firebase: Error (${code}).`), { code })

beforeEach(() => {
  setActivePinia(createPinia())
  fake.signInError = null
  fake.user = null
})

describe('auth store', () => {
  it('signs in with Google', async () => {
    const auth = useAuthStore()
    await auth.init()
    expect(auth.ready).toBe(true)
    expect(auth.user).toBeNull()

    await auth.signIn()
    expect(auth.user).toEqual({ uid: 'u1', name: 'Roy', photo: null })
    expect(auth.error).toBeNull()
  })

  it('explains a Firebase project without Google sign-in set up', async () => {
    fake.signInError = firebaseError('auth/configuration-not-found')
    const auth = useAuthStore()
    await auth.signIn()
    expect(auth.error).toMatch(/isn't enabled.*Sign-in method → Google/)
  })

  it('explains a domain that is not authorized', async () => {
    fake.signInError = firebaseError('auth/unauthorized-domain')
    const auth = useAuthStore()
    await auth.signIn()
    expect(auth.error).toMatch(/Authorized domains/)
  })

  it('shows nothing when the popup is closed', async () => {
    fake.signInError = firebaseError('auth/popup-closed-by-user')
    const auth = useAuthStore()
    await auth.signIn()
    expect(auth.error).toBeNull()
  })

  it('shows other errors as they are', async () => {
    fake.signInError = new Error('network down')
    const auth = useAuthStore()
    await auth.signIn()
    expect(auth.error).toBe("Couldn't sign in: network down")
  })
})
