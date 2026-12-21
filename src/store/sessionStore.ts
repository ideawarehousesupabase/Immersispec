import { createStore } from 'zustand/vanilla';
import { useStore } from 'zustand';
import type { AuthService } from '../lib/auth/service';
import type { LoginInput, ProfileInput, RegistrationInput, SessionUser } from '../lib/auth/types';

export const SESSION_KEY = 'immersispec.session.v1';

interface KeyValueStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface SessionState {
  user: SessionUser | null;
  status: 'restoring' | 'ready';
  restore(): Promise<void>;
  register(input: RegistrationInput): Promise<SessionUser>;
  login(input: LoginInput): Promise<SessionUser>;
  logout(): void;
  updateProfile(input: ProfileInput): Promise<SessionUser>;
  changePassword(current: string, next: string): Promise<void>;
  deleteAccount(password: string): Promise<void>;
}

function readSession(storage: KeyValueStorage): SessionUser | null {
  try {
    const raw = storage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { user?: SessionUser };
    return parsed.user?.id ? parsed.user : null;
  } catch {
    return null;
  }
}

/**
 * Browser session for the demonstration login. Only the non-sensitive profile is persisted locally so the
 * session can be restored when the app is reopened; it is re-validated against Firestore on restore.
 */
export function createSessionStore(getService: () => AuthService, storage: KeyValueStorage) {
  const saved = readSession(storage);

  return createStore<SessionState>()((set, get) => {
    const persist = (user: SessionUser | null) => {
      if (user) storage.setItem(SESSION_KEY, JSON.stringify({ user, savedAt: new Date().toISOString() }));
      else storage.removeItem(SESSION_KEY);
      set({ user });
    };

    const requireUser = () => {
      const user = get().user;
      if (!user) throw new Error('You are not logged in.');
      return user;
    };

    return {
      user: saved,
      status: saved ? 'restoring' : 'ready',

      async restore() {
        const current = get().user;
        if (!current) {
          set({ status: 'ready' });
          return;
        }
        try {
          const fresh = await getService().refresh(current.id);
          persist(fresh);
        } catch {
          // Offline or service unavailable: keep the cached session so the user can continue.
        }
        set({ status: 'ready' });
      },

      async register(input) {
        const user = await getService().register(input);
        persist(user);
        return user;
      },

      async login(input) {
        const user = await getService().login(input);
        persist(user);
        return user;
      },

      logout() {
        persist(null);
      },

      async updateProfile(input) {
        const user = await getService().updateProfile(requireUser().id, input);
        persist(user);
        return user;
      },

      async changePassword(current, next) {
        await getService().changePassword(requireUser().id, current, next);
      },

      async deleteAccount(password) {
        await getService().deleteAccount(requireUser().id, password);
        persist(null);
      },
    };
  });
}

// ---- Application instance -------------------------------------------------------------------------

let serviceInstance: AuthService | null = null;

async function loadService(): Promise<AuthService> {
  if (!serviceInstance) {
    const [{ getDb }, { createFirestoreUserRepository }, { createAuthService }] = await Promise.all([
      import('../lib/firebase'),
      import('../lib/auth/firestoreRepository'),
      import('../lib/auth/service'),
    ]);
    serviceInstance = createAuthService(createFirestoreUserRepository(getDb()));
  }
  return serviceInstance;
}

/** Lazily-initialised service proxy so Firebase only loads when an account action happens. */
const lazyService: AuthService = {
  register: async (input) => (await loadService()).register(input),
  login: async (input) => (await loadService()).login(input),
  refresh: async (id) => (await loadService()).refresh(id),
  updateProfile: async (id, input) => (await loadService()).updateProfile(id, input),
  changePassword: async (id, current, next) => (await loadService()).changePassword(id, current, next),
  deleteAccount: async (id, password) => (await loadService()).deleteAccount(id, password),
};

const browserStorage: KeyValueStorage =
  typeof window !== 'undefined' && window.localStorage
    ? window.localStorage
    : { getItem: () => null, setItem: () => {}, removeItem: () => {} };

export const sessionStore = createSessionStore(() => lazyService, browserStorage);

export function useSession<T>(selector: (state: SessionState) => T): T {
  return useStore(sessionStore, selector);
}
