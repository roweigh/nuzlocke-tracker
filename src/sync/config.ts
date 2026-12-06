/** Firebase web config, from `.env.local` (see `.env.example`). */
export const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY as string | undefined,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN as string | undefined,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID as string | undefined,
  appId: import.meta.env.VITE_FIREBASE_APP_ID as string | undefined,
}

/** Sharing needs at least the API key and project ID. */
export const syncConfigured = !!(firebaseConfig.apiKey && firebaseConfig.projectId)
