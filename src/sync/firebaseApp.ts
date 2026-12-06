import { getApp, getApps, initializeApp, type FirebaseApp } from 'firebase/app'
import { firebaseConfig } from './config'

/** The one Firebase app, shared by Firestore and Auth. */
export function getFirebaseApp(): FirebaseApp {
  return getApps().length ? getApp() : initializeApp(firebaseConfig)
}
