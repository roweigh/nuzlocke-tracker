import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
} from 'firebase/auth'
import type { AuthApi } from './auth'
import { getFirebaseApp } from './firebaseApp'

/** Google sign-in through Firebase Auth (remembered across reloads). */
export function createFirebaseAuth(): AuthApi {
  const auth = getAuth(getFirebaseApp())
  return {
    onUser(cb) {
      return onAuthStateChanged(auth, (u) =>
        cb(
          u
            ? {
                uid: u.uid,
                name: u.displayName || u.email || 'Player',
                email: u.email?.toLowerCase() ?? null,
                photo: u.photoURL ?? null,
              }
            : null,
        ),
      )
    },
    async signIn() {
      await signInWithPopup(auth, new GoogleAuthProvider())
    },
    signOut: () => signOut(auth),
  }
}
