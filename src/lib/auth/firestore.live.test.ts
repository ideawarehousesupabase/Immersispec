// Opt-in live integration test: runs the real auth service and Firestore repository against the
// Firebase project configured in .env. It creates one clearly labelled test account in the `users`
// collection and deletes it again at the end. It is excluded from `npm test`; run it with
// `npm run test:live`.
import { afterAll, describe, expect, it } from 'vitest';
import { terminate } from 'firebase/firestore';
import { getDb } from '../firebase';
import { createFirestoreUserRepository } from './firestoreRepository';
import { createAuthService } from './service';
import { AuthError } from './errors';

const db = getDb();
const repo = createFirestoreUserRepository(db);
const auth = createAuthService(repo);

const stamp = Date.now().toString(36);
const email = `Live-Test-${stamp}@Example.test`;
const password = `live-${stamp}-pass9`;
const newPassword = `live-${stamp}-next7`;
let userId: string | null = null;

async function failureCode(action: Promise<unknown>) {
  try {
    await action;
    return 'succeeded';
  } catch (error) {
    return error instanceof AuthError ? error.code : String(error);
  }
}

afterAll(async () => {
  if (userId && (await repo.getById(userId))) await repo.remove(userId);
  await terminate(db);
});

describe('live Firestore account flow (users collection only)', () => {
  it('registers an account and stores only a password hash', async () => {
    const user = await auth.register({
      fullName: 'Live Test Account',
      email,
      password,
      confirmPassword: password,
      organisation: 'ImmersiSpec QA',
      role: 'designer',
    });
    userId = user.id;
    expect(user.email).toBe(email.toLowerCase());
    expect(user.role).toBe('designer');

    const stored = await repo.getById(user.id);
    expect(stored).not.toBeNull();
    expect(JSON.stringify(stored)).not.toContain(password);
    expect(stored!.passwordHash).toMatch(/^[0-9a-f]{64}$/);
    expect(stored!.hashAlgorithm).toBe('PBKDF2-SHA256');
  });

  it('refuses a second registration with the same email, in any letter case', async () => {
    const code = await failureCode(
      auth.register({
        fullName: 'Duplicate',
        email: email.toUpperCase(),
        password,
        confirmPassword: password,
        organisation: 'ImmersiSpec QA',
        role: 'client',
      }),
    );
    expect(code).toBe('email-in-use');
  });

  it('logs in with the right password and rejects a wrong one', async () => {
    const user = await auth.login({ email, password });
    expect(user.id).toBe(userId);
    expect(await failureCode(auth.login({ email, password: `${password}x` }))).toBe('invalid-credentials');
  });

  it('updates the profile and restores the session from Firestore', async () => {
    const updated = await auth.updateProfile(userId!, { fullName: 'Live Test Renamed', organisation: 'ImmersiSpec QA Ltd' });
    expect(updated.fullName).toBe('Live Test Renamed');
    const restored = await auth.refresh(userId!);
    expect(restored).toMatchObject({ fullName: 'Live Test Renamed', organisation: 'ImmersiSpec QA Ltd', role: 'designer' });
  });

  it('changes the password', async () => {
    expect(await failureCode(auth.changePassword(userId!, 'wrong-password-1', newPassword))).toBe('invalid-credentials');
    await auth.changePassword(userId!, password, newPassword);
    expect(await failureCode(auth.login({ email, password }))).toBe('invalid-credentials');
    expect((await auth.login({ email, password: newPassword })).id).toBe(userId);
  });

  it('deletes the account record', async () => {
    expect(await failureCode(auth.deleteAccount(userId!, password))).toBe('invalid-credentials');
    await auth.deleteAccount(userId!, newPassword);
    expect(await repo.getById(userId!)).toBeNull();
    expect(await auth.refresh(userId!)).toBeNull();
    expect(await failureCode(auth.login({ email, password: newPassword }))).toBe('invalid-credentials');
  });
});
