import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  updateDoc,
  where,
  type Firestore,
} from 'firebase/firestore';
import type { UserRecord, UserRepository } from './types';

/** The only Firestore collection the application uses. */
export const USERS_COLLECTION = 'users';

type StoredUser = Omit<UserRecord, 'id'>;

/** Firestore CRUD for account records. Used exclusively for registration, login and account management. */
export function createFirestoreUserRepository(db: Firestore): UserRepository {
  const users = () => collection(db, USERS_COLLECTION);
  const userDoc = (id: string) => doc(db, USERS_COLLECTION, id);

  return {
    async findByEmail(emailLower) {
      const snapshot = await getDocs(query(users(), where('emailLower', '==', emailLower), limit(1)));
      if (snapshot.empty) return null;
      const first = snapshot.docs[0];
      return { id: first.id, ...(first.data() as StoredUser) };
    },

    async getById(id) {
      const snapshot = await getDoc(userDoc(id));
      return snapshot.exists() ? { id: snapshot.id, ...(snapshot.data() as StoredUser) } : null;
    },

    async create(data) {
      const ref = await addDoc(users(), data);
      return { id: ref.id, ...data };
    },

    async update(id, patch) {
      await updateDoc(userDoc(id), patch);
    },

    async remove(id) {
      await deleteDoc(userDoc(id));
    },
  };
}
