import { beforeEach, describe, expect, it } from 'vitest';
import { createAuthService } from '../lib/auth/service';
import { createMemoryUserRepository } from '../lib/auth/memoryRepository';
import { createSessionStore, SESSION_KEY } from './sessionStore';

const registration = {
  fullName: 'Jordan Lee',
  email: 'jordan@example.test',
  password: 'Sample-pass-42',
  confirmPassword: 'Sample-pass-42',
  organisation: 'Example Client Ltd',
  role: 'client' as const,
};

function memoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, v),
    removeItem: (k: string) => void map.delete(k),
    raw: map,
  };
}

describe('session store', () => {
  let storage: ReturnType<typeof memoryStorage>;
  let service: ReturnType<typeof createAuthService>;

  beforeEach(() => {
    storage = memoryStorage();
    service = createAuthService(createMemoryUserRepository());
  });

  it('starts a session on registration and persists it without password material', async () => {
    const store = createSessionStore(() => service, storage);
    const user = await store.getState().register(registration);
    expect(store.getState().user?.id).toBe(user.id);
    const saved = storage.getItem(SESSION_KEY)!;
    expect(JSON.parse(saved).user.role).toBe('client');
    expect(saved).not.toMatch(/password/i);
  });

  it('restores a saved session when the app is reopened', async () => {
    const first = createSessionStore(() => service, storage);
    await first.getState().register(registration);

    const reopened = createSessionStore(() => service, storage);
    expect(reopened.getState().user?.email).toBe('jordan@example.test');
    await reopened.getState().restore();
    expect(reopened.getState().status).toBe('ready');
    expect(reopened.getState().user?.fullName).toBe('Jordan Lee');
  });

  it('ends a restored session if the account was deleted elsewhere', async () => {
    const first = createSessionStore(() => service, storage);
    const user = await first.getState().register(registration);
    await service.deleteAccount(user.id, registration.password);

    const reopened = createSessionStore(() => service, storage);
    await reopened.getState().restore();
    expect(reopened.getState().user).toBeNull();
    expect(storage.getItem(SESSION_KEY)).toBeNull();
  });

  it('logs in, updates the profile and logs out', async () => {
    await service.register(registration);
    const store = createSessionStore(() => service, storage);
    await store.getState().login({ email: registration.email, password: registration.password });
    await store.getState().updateProfile({ fullName: 'Jordan A. Lee', organisation: 'Example Client Ltd' });
    expect(JSON.parse(storage.getItem(SESSION_KEY)!).user.fullName).toBe('Jordan A. Lee');
    store.getState().logout();
    expect(store.getState().user).toBeNull();
    expect(storage.getItem(SESSION_KEY)).toBeNull();
  });

  it('keeps no session after a failed login', async () => {
    await service.register(registration);
    const store = createSessionStore(() => service, storage);
    await expect(store.getState().login({ email: registration.email, password: 'Wrong-pass-1' })).rejects.toMatchObject({
      code: 'invalid-credentials',
    });
    expect(store.getState().user).toBeNull();
    expect(storage.getItem(SESSION_KEY)).toBeNull();
  });
});
