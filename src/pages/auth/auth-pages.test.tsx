// Integration tests: registration, login and account management through the real pages, session store and
// auth service. Firestore is replaced with the in-memory user repository, so no test reaches the network.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const repo = vi.hoisted(() => ({ current: null as null | import('../../lib/auth/types').UserRepository }));

vi.mock('../../lib/firebase', () => ({ getDb: () => ({}), isFirebaseConfigured: true, missingFirebaseKeys: [] }));
vi.mock('../../lib/auth/firestoreRepository', async () => {
  const { createMemoryUserRepository } = await import('../../lib/auth/memoryRepository');
  repo.current = createMemoryUserRepository();
  return { USERS_COLLECTION: 'users', createFirestoreUserRepository: () => repo.current };
});

import App from '../../App';
import { SESSION_KEY, sessionStore } from '../../store/sessionStore';
import { appStore } from '../../store/appStore';

let seq = 0;
const uniqueEmail = () => `person${++seq}-${Date.now().toString(36)}@example.test`;
const PASSWORD = 'demo-pass-42';

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  );
}

const field = (label: RegExp) => screen.getByLabelText(label);

async function registerThroughForm(opts: { name: string; email: string; organisation: string; role: RegExp; password?: string; confirm?: string }) {
  renderAt('/register');
  await screen.findByRole('heading', { level: 1, name: /create your account/i });
  fireEvent.click(screen.getByRole('radio', { name: opts.role }));
  fireEvent.change(field(/^full name/i), { target: { value: opts.name } });
  fireEvent.change(field(/^organisation/i), { target: { value: opts.organisation } });
  fireEvent.change(field(/^work email/i), { target: { value: opts.email } });
  fireEvent.change(field(/^password/i), { target: { value: opts.password ?? PASSWORD } });
  fireEvent.change(field(/^confirm password/i), { target: { value: opts.confirm ?? opts.password ?? PASSWORD } });
  fireEvent.click(screen.getByRole('button', { name: /create account/i }));
}

beforeEach(() => {
  window.scrollTo = vi.fn() as unknown as typeof window.scrollTo;
  localStorage.clear();
  sessionStore.setState({ user: null, status: 'ready' });
  appStore.getState().resetDemo();
});

describe('registration', () => {
  it('validates the required fields and email format before contacting the account service', async () => {
    renderAt('/register');
    await screen.findByRole('heading', { level: 1, name: /create your account/i });
    fireEvent.change(field(/^work email/i), { target: { value: 'not-an-email' } });
    fireEvent.click(screen.getByRole('button', { name: /create account/i }));
    expect(await screen.findByText('Enter your full name.')).toBeInTheDocument();
    expect(screen.getByText('Enter a valid email address.')).toBeInTheDocument();
    expect(screen.getByText('Enter your organisation.')).toBeInTheDocument();
    expect(screen.getByText('Enter a password.')).toBeInTheDocument();
    expect(sessionStore.getState().user).toBeNull();
  });

  it('creates the account with a hashed password and opens the chosen role’s dashboard', async () => {
    const email = uniqueEmail();
    await registerThroughForm({ name: 'Rowan Approver', email, organisation: 'Northbank Capital', role: /client approver/i });

    expect(await screen.findByText(/client approver dashboard/i, undefined, { timeout: 8000 })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: /good to see you, rowan/i })).toBeInTheDocument();

    const stored = await repo.current!.findByEmail(email);
    expect(stored).toMatchObject({ fullName: 'Rowan Approver', organisation: 'Northbank Capital', role: 'client', hashAlgorithm: 'PBKDF2-SHA256' });
    expect(JSON.stringify(stored)).not.toContain(PASSWORD);
    // The persisted browser session holds the profile only, never password material.
    const saved = localStorage.getItem(SESSION_KEY)!;
    expect(saved).toContain(email);
    expect(saved).not.toMatch(/password/i);
  });

  it('refuses an email that is already registered', async () => {
    const email = uniqueEmail();
    await registerThroughForm({ name: 'First Person', email, organisation: 'Studio Arca', role: /designer/i });
    await screen.findByText(/designer dashboard/i, undefined, { timeout: 8000 });
    sessionStore.getState().logout();
    document.body.innerHTML = '';

    await registerThroughForm({ name: 'Second Person', email: email.toUpperCase(), organisation: 'Studio Arca', role: /contractor/i });
    expect(await screen.findByText('This email is already registered.', undefined, { timeout: 8000 })).toBeInTheDocument();
    expect(sessionStore.getState().user).toBeNull();
  });
});

describe('login', () => {
  it('shows a clear error when the credentials do not match, then signs in to the role dashboard', async () => {
    const email = uniqueEmail();
    await registerThroughForm({ name: 'Morgan Builder', email, organisation: 'Halden Interiors', role: /contractor/i });
    await screen.findByText(/contractor dashboard/i, undefined, { timeout: 8000 });
    sessionStore.getState().logout();
    document.body.innerHTML = '';

    renderAt('/login');
    await screen.findByRole('heading', { level: 1, name: /log in/i });
    fireEvent.change(field(/^email/i), { target: { value: email } });
    fireEvent.change(field(/^password/i), { target: { value: 'wrong-pass-1' } });
    fireEvent.click(screen.getByRole('button', { name: /^log in$/i }));
    expect(await screen.findByText('The email or password you entered is incorrect.', undefined, { timeout: 8000 })).toBeInTheDocument();
    expect(sessionStore.getState().user).toBeNull();

    fireEvent.change(field(/^password/i), { target: { value: PASSWORD } });
    fireEvent.click(screen.getByRole('button', { name: /^log in$/i }));
    expect(await screen.findByText(/contractor dashboard/i, undefined, { timeout: 8000 })).toBeInTheDocument();
    expect(sessionStore.getState().user?.role).toBe('contractor');
  });
});

describe('account management', () => {
  it('updates the profile and deletes the account record', async () => {
    const email = uniqueEmail();
    await registerThroughForm({ name: 'Avery Designer', email, organisation: 'Studio Arca', role: /designer/i });
    await screen.findByText(/designer dashboard/i, undefined, { timeout: 8000 });
    document.body.innerHTML = '';

    renderAt('/app/account');
    await screen.findByRole('heading', { level: 1, name: /account settings/i });
    fireEvent.change(field(/^full name/i), { target: { value: 'Avery Hart' } });
    fireEvent.click(screen.getByRole('button', { name: /save profile/i }));
    await waitFor(() => expect(sessionStore.getState().user?.fullName).toBe('Avery Hart'), { timeout: 8000 });
    expect((await repo.current!.findByEmail(email))?.fullName).toBe('Avery Hart');

    fireEvent.click(screen.getByRole('button', { name: /delete my account/i }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText(/confirm with your password/i), { target: { value: PASSWORD } });
    fireEvent.click(within(dialog).getByRole('button', { name: /delete account/i }));
    await waitFor(() => expect(sessionStore.getState().user).toBeNull(), { timeout: 8000 });
    expect(await repo.current!.findByEmail(email)).toBeNull();
    expect(localStorage.getItem(SESSION_KEY)).toBeNull();
  });

  it('logs out from the account menu', async () => {
    await registerThroughForm({ name: 'Quinn Client', email: uniqueEmail(), organisation: 'Northbank Capital', role: /client approver/i });
    await screen.findByText(/client approver dashboard/i, undefined, { timeout: 8000 });
    fireEvent.click(screen.getByRole('button', { name: /account menu/i }));
    fireEvent.click(screen.getByRole('menuitem', { name: /log out/i }));
    await waitFor(() => expect(sessionStore.getState().user).toBeNull());
    expect(localStorage.getItem(SESSION_KEY)).toBeNull();
  });
});

describe('public pages', () => {
  const DISCLAIMER = /demonstration|prototype|simulated|not production|\bdemo\b/i;
  it.each(['/', '/product', '/pricing', '/pilot', '/login', '/register', '/no-such-page'])('%s carries no demonstration or prototype wording', async (path) => {
    renderAt(path);
    await screen.findByRole('heading', { level: 1 }, { timeout: 8000 });
    expect(document.body.textContent ?? '').not.toMatch(DISCLAIMER);
    // Image descriptions are read aloud, so they count too.
    for (const img of document.querySelectorAll('img[alt], [aria-label]')) {
      expect(img.getAttribute('alt') ?? img.getAttribute('aria-label') ?? '', path).not.toMatch(DISCLAIMER);
    }
  });

  it('sends a pilot enquiry without a demonstration tick-box', async () => {
    renderAt('/pilot');
    await screen.findByRole('heading', { level: 1 }, { timeout: 8000 });
    expect(screen.queryByRole('checkbox')).toBeNull();
  });
});
