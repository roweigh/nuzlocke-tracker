import {
  arrayRemove,
  arrayUnion,
  deleteField,
  doc,
  FieldPath,
  getFirestore,
  onSnapshot,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore'
import { getFirebaseApp } from './firebaseApp'
import type { Remote } from './remote'
import { checkConflicts, DELETE } from './snapshot'

/** Shared runs as Firestore documents: `runs/{shareId}`. */
export function createFirestoreRemote(): Remote {
  const db = getFirestore(getFirebaseApp())
  const ref = (id: string) => doc(db, 'runs', id)

  return {
    async create(id, data) {
      await setDoc(ref(id), { ...data, updatedAt: serverTimestamp() })
    },

    async join(id, uid, name, email) {
      const extra = email ? [new FieldPath('memberEmails', uid), email] : []
      await updateDoc(ref(id), new FieldPath('members', uid), name, ...extra)
    },

    async invite(id, email) {
      await updateDoc(ref(id), 'invites', arrayUnion(email))
    },

    async removeMember(id, uid, email) {
      const invite = email ? ['invites', arrayRemove(email)] : []
      await updateDoc(
        ref(id),
        new FieldPath('members', uid),
        deleteField(),
        new FieldPath('memberEmails', uid),
        deleteField(),
        ...invite,
      )
    },

    subscribe(id, onData, onError) {
      return onSnapshot(
        ref(id),
        (snap) => onData(snap.exists() ? snap.data() : null),
        (e) => onError(e),
      )
    },

    commit(id, commits) {
      // A transaction re-reads and retries if the run changes underneath it, so the check and the
      // write happen as one step.
      return runTransaction(db, async (tx) => {
        const snap = await tx.get(ref(id))
        if (!snap.exists()) throw new Error('The shared run no longer exists.')
        const { accepted, rejected } = checkConflicts(snap.data(), commits)
        const fields: unknown[] = []
        for (const change of accepted.flatMap((c) => c.changes)) {
          fields.push(
            new FieldPath(...change.path),
            change.value === DELETE ? deleteField() : change.value,
          )
        }
        if (fields.length) tx.update(ref(id), 'updatedAt', serverTimestamp(), ...fields)
        return { rejected: rejected.map((c) => c.group) }
      })
    },
  }
}
