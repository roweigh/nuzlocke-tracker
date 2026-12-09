import type { Commit, Path } from './snapshot'

/** Where shared runs live (Firestore in the app, an in-memory fake in tests). */
export interface Remote {
  /** Creates a shared run from a document (see `toDoc`). */
  create(id: string, doc: Record<string, unknown>): Promise<void>
  /**
   * Adds a signed-in person to a run's members, with their email (so an invite can be matched to
   * them). Throws (`permission-denied`) if they weren't invited, or the run doesn't exist.
   */
  join(id: string, uid: string, name: string, email: string | null): Promise<void>
  /** Invites an email to the run (owner only). */
  invite(id: string, email: string): Promise<void>
  /** Removes a member, and takes back the invite of their `email` (owner only). */
  removeMember(id: string, uid: string, email: string | null): Promise<void>
  /**
   * Calls `onData` with the run now and on every change (`null` if it doesn't exist). Returns a
   * function that stops listening.
   */
  subscribe(id: string, onData: (data: unknown) => void, onError: (e: Error) => void): () => void
  /**
   * Atomically writes the commits whose group is unchanged on the server since the editor saw it
   * (see `checkConflicts`), and returns the groups that were refused. Throws when offline.
   */
  commit(id: string, commits: Commit[]): Promise<{ rejected: Path[] }>
}

let remote: Promise<Remote> | null = null

/** The Firestore remote, loaded on first use so the Firebase SDK isn't in the main bundle. */
export function getRemote(): Promise<Remote> {
  remote ??= import('./firestoreRemote').then((m) => m.createFirestoreRemote())
  return remote
}
