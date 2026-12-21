import { beforeEach, describe, expect, it } from 'vitest';
import { validateRegistration, validateEmail, validateLogin } from './validation';
import { hashPassword, verifyPassword } from './password';
import { AuthError, createAuthService } from './service';
import { createMemoryUserRepository } from './memoryRepository';
import type { UserRepository } from './types';

const validInput = {
  fullName: 'Alex Morgan',
  email: 'Alex.Morgan@Example.test',
  password: 'Sample-pass-42',
  confirmPassword: 'Sample-pass-42',
  organisation: 'Studio Example',
  role: 'designer' as const,
};

describe('validation', () => {
  it('accepts a complete registration', () => {
    expect(validateRegistration(validInput)).toEqual({});
  });

  it('flags every missing required field', () => {
    const errors = validateRegistration({
      fullName: ' ',
      email: '',
      password: '',
      confirmPassword: '',
      organisation: '',
      role: '' as never,
    });
    expect(Object.keys(errors).sort()).toEqual(['email', 'fullName', 'organisation', 'password', 'role']);
  });

  it('rejects malformed email addresses', () => {
    expect(validateEmail('not-an-email')).toBe(false);
    expect(validateEmail('a@b')).toBe(false);
    expect(validateEmail('name@company.co.uk')).toBe(true);
    expect(validateRegistration({ ...validInput, email: 'bad@' }).email).toMatch(/valid email/i);
  });

  it('requires passwords of at least 8 characters with a number', () => {
    expect(validateRegistration({ ...validInput, password: 'short1', confirmPassword: 'short1' }).password).toBeDefined();
    expect(validateRegistration({ ...validInput, password: 'longenough', confirmPassword: 'longenough' }).password).toBeDefined();
  });

  it('requires matching confirmation', () => {
    expect(validateRegistration({ ...validInput, confirmPassword: 'Different-1' }).confirmPassword).toBeDefined();
  });

  it('only allows the three application roles', () => {
    expect(validateRegistration({ ...validInput, role: 'admin' as never }).role).toBeDefined();
    for (const role of ['designer', 'client', 'contractor'] as const) {
      expect(validateRegistration({ ...validInput, role }).role).toBeUndefined();
    }
  });

  it('validates login input', () => {
    expect(validateLogin({ email: '', password: '' })).toEqual({
      email: expect.any(String),
      password: expect.any(String),
    });
    expect(validateLogin({ email: 'a@b.co', password: 'x' })).toEqual({});
  });
});

describe('password hashing', () => {
  it('is deterministic for the same salt and never contains the plaintext', async () => {
    const first = await hashPassword('Sample-pass-42');
    const again = await hashPassword('Sample-pass-42', first.salt, first.iterations);
    expect(again.hash).toBe(first.hash);
    expect(first.hash).not.toContain('Sample-pass-42');
    expect(first.hash).toMatch(/^[0-9a-f]{64}$/);
  });

  it('uses a random salt per hash', async () => {
    const a = await hashPassword('Sample-pass-42');
    const b = await hashPassword('Sample-pass-42');
    expect(a.salt).not.toBe(b.salt);
    expect(a.hash).not.toBe(b.hash);
  });

  it('verifies only the correct password', async () => {
    const stored = await hashPassword('Sample-pass-42');
    expect(await verifyPassword('Sample-pass-42', stored)).toBe(true);
    expect(await verifyPassword('sample-pass-42', stored)).toBe(false);
  });
});

describe('auth service (register, login, update, delete)', () => {
  let repo: UserRepository;
  let auth: ReturnType<typeof createAuthService>;

  beforeEach(() => {
    repo = createMemoryUserRepository();
    auth = createAuthService(repo);
  });

  it('registers a user without storing the plaintext password', async () => {
    const user = await auth.register(validInput);
    expect(user).toMatchObject({ fullName: 'Alex Morgan', email: 'alex.morgan@example.test', role: 'designer' });
    expect(user).not.toHaveProperty('passwordHash');
    const stored = await repo.findByEmail('alex.morgan@example.test');
    expect(stored?.passwordHash).toBeDefined();
    expect(JSON.stringify(stored)).not.toContain('Sample-pass-42');
  });

  it('rejects a duplicate email regardless of case', async () => {
    await auth.register(validInput);
    await expect(auth.register({ ...validInput, email: 'ALEX.MORGAN@example.test' })).rejects.toMatchObject({
      code: 'email-in-use',
    });
  });

  it('rejects invalid registration input before touching storage', async () => {
    await expect(auth.register({ ...validInput, email: 'nope' })).rejects.toBeInstanceOf(AuthError);
    expect(await repo.findByEmail('nope')).toBeNull();
  });

  it('logs in with matching credentials', async () => {
    const created = await auth.register(validInput);
    const user = await auth.login({ email: '  alex.morgan@EXAMPLE.test ', password: 'Sample-pass-42' });
    expect(user.id).toBe(created.id);
    expect(user).not.toHaveProperty('passwordSalt');
  });

  it('returns the same generic error for a wrong password or unknown email', async () => {
    await auth.register(validInput);
    const wrongPassword = await auth.login({ email: validInput.email, password: 'Wrong-pass-1' }).catch((e) => e);
    const unknownEmail = await auth.login({ email: 'nobody@example.test', password: 'Sample-pass-42' }).catch((e) => e);
    expect(wrongPassword).toMatchObject({ code: 'invalid-credentials' });
    expect(unknownEmail).toMatchObject({ code: 'invalid-credentials' });
    expect(wrongPassword.message).toBe(unknownEmail.message);
  });

  it('updates profile details', async () => {
    const created = await auth.register(validInput);
    const updated = await auth.updateProfile(created.id, { fullName: 'Alex M. Morgan', organisation: 'New Studio' });
    expect(updated).toMatchObject({ fullName: 'Alex M. Morgan', organisation: 'New Studio', role: 'designer' });
    await expect(auth.updateProfile(created.id, { fullName: '', organisation: 'X' })).rejects.toMatchObject({
      code: 'validation',
    });
  });

  it('changes the password only when the current password is correct', async () => {
    const created = await auth.register(validInput);
    await expect(auth.changePassword(created.id, 'Wrong-pass-1', 'Another-pass-9')).rejects.toMatchObject({
      code: 'invalid-credentials',
    });
    await auth.changePassword(created.id, 'Sample-pass-42', 'Another-pass-9');
    await expect(auth.login({ email: validInput.email, password: 'Another-pass-9' })).resolves.toBeTruthy();
  });

  it('deletes an account after confirming the password', async () => {
    const created = await auth.register(validInput);
    await expect(auth.deleteAccount(created.id, 'Wrong-pass-1')).rejects.toMatchObject({ code: 'invalid-credentials' });
    await auth.deleteAccount(created.id, 'Sample-pass-42');
    expect(await repo.getById(created.id)).toBeNull();
    await expect(auth.login({ email: validInput.email, password: 'Sample-pass-42' })).rejects.toMatchObject({
      code: 'invalid-credentials',
    });
  });

  it('refreshes a session user and reports deleted accounts', async () => {
    const created = await auth.register(validInput);
    expect((await auth.refresh(created.id))?.fullName).toBe('Alex Morgan');
    await repo.remove(created.id);
    expect(await auth.refresh(created.id)).toBeNull();
  });
});
