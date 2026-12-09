/** A signed-in person. */
export interface User {
  uid: string
  name: string
  /** The Google account's email (what the owner of a shared run invites). */
  email: string | null
  photo: string | null
}

/** Sign-in (Firebase Auth in the app, a fake in tests). */
export interface AuthApi {
  /** Calls `cb` with the current user now and whenever it changes. Returns an unsubscribe. */
  onUser(cb: (user: User | null) => void): () => void
  signIn(): Promise<void>
  signOut(): Promise<void>
}

let api: Promise<AuthApi> | null = null

/** Firebase Auth, loaded on first use so the SDK isn't in the main bundle. */
export function getAuthApi(): Promise<AuthApi> {
  api ??= import('./firebaseAuth').then((m) => m.createFirebaseAuth())
  return api
}
