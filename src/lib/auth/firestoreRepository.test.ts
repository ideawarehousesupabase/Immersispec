import { beforeEach, describe, expect, it, vi } from 'vitest';

// Integration test of the Firestore user repository against a mocked Firestore SDK:
// checks it only ever touches the `users` collection and uses the expected CRUD calls.
const calls: { fn: string; args: unknown[] }[] = [];
const docs = new Map<string, Record<string, unknown>>();
let nextId = 1;

vi.mock('firebase/firestore', () => {
  const record = (fn: string) => (...args: unknown[]) => {
    calls.push({ fn, args });
  };
  return {
    collection: (_db: unknown, name: string) => {
      record('collection')(name);
      return { kind: 'collection', name };
    },
    doc: (_db: unknown, name: string, id: string) => {
      record('doc')(name, id);
      return { kind: 'doc', name, id };
    },
    where: (field: string, op: string, value: unknown) => ({ field, op, value }),
    limit: (n: number) => ({ limit: n }),
    query: (col: { name: string }, ...constraints: unknown[]) => ({ col, constraints }),
    getDocs: async (q: { constraints: { field?: string; value?: unknown }[] }) => {
      record('getDocs')(q);
      const where = q.constraints.find((c) => c.field);
      const matches = [...docs.entries()].filter(([, data]) => data[where!.field!] === where!.value);
      return { empty: matches.length === 0, docs: matches.map(([id, data]) => ({ id, data: () => data })) };
    },
    getDoc: async (ref: { id: string }) => {
      record('getDoc')(ref.id);
      const data = docs.get(ref.id);
      return { exists: () => !!data, id: ref.id, data: () => data };
    },
    addDoc: async (_col: unknown, data: Record<string, unknown>) => {
      record('addDoc')(data);
      const id = `u${nextId++}`;
      docs.set(id, data);
      return { id };
    },
    updateDoc: async (ref: { id: string }, patch: Record<string, unknown>) => {
      record('updateDoc')(ref.id, patch);
      docs.set(ref.id, { ...docs.get(ref.id), ...patch });
    },
    deleteDoc: async (ref: { id: string }) => {
      record('deleteDoc')(ref.id);
      docs.delete(ref.id);
    },
  };
});

const { createFirestoreUserRepository } = await import('./firestoreRepository');
const { createAuthService } = await import('./service');

describe('Firestore user repository', () => {
  beforeEach(() => {
    calls.length = 0;
    docs.clear();
    nextId = 1;
  });

  it('performs register, login, update and delete against the users collection only', async () => {
    const repo = createFirestoreUserRepository({} as never);
    const auth = createAuthService(repo);

    const user = await auth.register({
      fullName: 'Sam Patel',
      email: 'sam@example.test',
      password: 'Sample-pass-42',
      confirmPassword: 'Sample-pass-42',
      organisation: 'Example Contracting',
      role: 'contractor',
    });
    expect(user.id).toBe('u1');

    const stored = docs.get('u1')!;
    expect(stored.emailLower).toBe('sam@example.test');
    expect(stored).not.toHaveProperty('password');
    expect(stored.passwordHash).toEqual(expect.any(String));

    await auth.login({ email: 'sam@example.test', password: 'Sample-pass-42' });
    await auth.updateProfile('u1', { fullName: 'Sam K. Patel', organisation: 'Example Contracting Ltd' });
    expect(docs.get('u1')!.fullName).toBe('Sam K. Patel');
    await auth.deleteAccount('u1', 'Sample-pass-42');
    expect(docs.has('u1')).toBe(false);

    const collections = new Set(
      calls.filter((c) => c.fn === 'collection' || c.fn === 'doc').map((c) => c.args[0]),
    );
    expect([...collections]).toEqual(['users']);
    const fns = new Set(calls.map((c) => c.fn));
    for (const fn of ['addDoc', 'getDocs', 'updateDoc', 'deleteDoc']) expect(fns.has(fn)).toBe(true);
  });
});
