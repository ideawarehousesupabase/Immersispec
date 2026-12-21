// Integration tests: the routed app pages with the real demo store, session store and role gates.
// Firestore is replaced with a failing stub so no test ever reaches the network.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

vi.mock('../../lib/firebase', () => ({
  getDb: () => {
    throw new Error('Firestore is not used in page tests');
  },
  isFirebaseConfigured: false,
  missingFirebaseKeys: [],
}));

import App from '../../App';
import { sessionStore } from '../../store/sessionStore';
import { appStore } from '../../store/appStore';
import { useUi } from '../../store/uiStore';
import { approvalInbox, procurementRows } from '../../domain/selectors';
import type { Role } from '../../domain/types';

function signIn(role: Role) {
  sessionStore.setState({
    user: {
      id: `test-${role}`,
      fullName: 'Taylor Tester',
      email: `${role}@example.test`,
      organisation: 'Example Studio',
      role,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    },
    status: 'ready',
  });
}

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  );
}

const h1 = (name: RegExp | string) => screen.findByRole('heading', { level: 1, name }, { timeout: 8000 });

beforeEach(() => {
  window.scrollTo = vi.fn() as unknown as typeof window.scrollTo;
  appStore.getState().resetDemo();
  useUi.setState({ activeProjectId: 'PRJ-LON' });
});

describe('Designer pages', () => {
  const routes: [string, RegExp][] = [
    ['/app', /good to see you, taylor/i],
    ['/app/projects', /^projects$/i],
    ['/app/projects/PRJ-LON', /london office fit-out/i],
    ['/app/projects/PRJ-LON/review', /3d option review/i],
    ['/app/decisions', /decision register/i],
    ['/app/decisions/DEC-LON-002', /reception feature wall panelling/i],
    ['/app/decisions/new', /new decision/i],
    ['/app/projects/PRJ-LON/revisions', /model revisions/i],
    ['/app/projects/PRJ-LON/readiness', /readiness and decision integrity/i],
    ['/app/alerts', /last-responsible-moment alerts/i],
    ['/app/receipts', /signed decision receipts/i],
    ['/app/activity', /^activity$/i],
    ['/app/account', /account settings/i],
  ];

  it.each(routes)('%s renders its page', async (path, heading) => {
    signIn('designer');
    renderAt(path);
    expect(await h1(heading)).toBeInTheDocument();
  });

  it('shows a fallback instead of the 3D model when WebGL is unavailable', async () => {
    signIn('designer');
    renderAt('/app/projects/PRJ-LON/review');
    await h1(/3d option review/i);
    expect(await screen.findByText(/does not support webgl/i, undefined, { timeout: 4000 })).toBeInTheDocument();
  });

  it('cannot open the procurement export', async () => {
    signIn('designer');
    renderAt('/app/procurement');
    expect(await screen.findByText(/not available for your role/i, undefined, { timeout: 4000 })).toBeInTheDocument();
  });
});

describe('Client Approver pages', () => {
  it('lists every pending decision within their authority in the approval inbox', async () => {
    signIn('client');
    renderAt('/app/approvals');
    await h1(/approval inbox/i);
    const pending = approvalInbox(appStore.getState().data, 'PRJ-LON');
    expect(pending.length).toBeGreaterThan(0);
    expect(screen.getAllByRole('button', { name: /^approve$/i })).toHaveLength(pending.length);
  });

  it('requires a cost note to approve above allowance, then approves and issues a receipt', async () => {
    signIn('client');
    renderAt('/app/decisions/DEC-LON-012');
    await h1(/meeting room acoustic wall panels/i);
    fireEvent.click(screen.getByRole('button', { name: /^approve$/i }));

    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: /approve and issue receipt/i }));
    expect(await within(dialog).findByText(/a cost note is required when approving above the allowance/i)).toBeInTheDocument();
    expect(appStore.getState().data.decisions['DEC-LON-012'].status).toBe('Pending');

    fireEvent.change(within(dialog).getByRole('textbox'), { target: { value: 'Covered by the meeting room contingency.' } });
    fireEvent.click(within(dialog).getByRole('button', { name: /approve and issue receipt/i }));
    await waitFor(() => expect(appStore.getState().data.decisions['DEC-LON-012'].status).toBe('Approved'));
    expect(appStore.getState().data.decisions['DEC-LON-012'].receiptIds.length).toBeGreaterThan(0);
  });
});

describe('Contractor pages', () => {
  it('sees only approved and re-opened decisions in the register', async () => {
    signIn('contractor');
    renderAt('/app/decisions');
    await h1(/approved specifications/i);
    const tabs = screen.getAllByRole('tab').map((t) => t.textContent ?? '');
    expect(tabs.some((t) => t.startsWith('Approved'))).toBe(true);
    expect(tabs.some((t) => t.startsWith('Re-opened'))).toBe(true);
    expect(tabs.some((t) => t.startsWith('Pending'))).toBe(false);
  });

  it('cannot open the approval inbox', async () => {
    signIn('contractor');
    renderAt('/app/approvals');
    expect(await screen.findByText(/not available for your role/i, undefined, { timeout: 4000 })).toBeInTheDocument();
  });

  it('offers only approved decisions for export and lists re-opened ones as excluded', async () => {
    signIn('contractor');
    renderAt('/app/procurement');
    await h1(/procurement export/i);
    const rows = procurementRows(appStore.getState().data, 'PRJ-LON');
    const approved = rows.filter((r) => !r.excluded);
    const excluded = rows.filter((r) => r.excluded);
    expect(excluded.length).toBeGreaterThan(0);
    for (const r of approved) expect(screen.getByRole('checkbox', { name: `Select ${r.decision.id}` })).toBeChecked();
    for (const r of excluded) expect(screen.queryByRole('checkbox', { name: `Select ${r.decision.id}` })).toBeNull();
    const excludedCard = screen.getByRole('heading', { name: /excluded from export/i }).closest('div.rounded-xl') as HTMLElement;
    for (const r of excluded) expect(within(excludedCard).getAllByText(r.decision.id).length).toBeGreaterThan(0);
  });
});

describe('No demonstration disclaimers in the app', () => {
  const DISCLAIMER = /demonstration|prototype|simulated/i;
  const pagesByRole: [Role, string[]][] = [
    ['designer', ['/app', '/app/projects', '/app/projects/PRJ-LON', '/app/projects/PRJ-LON/review', '/app/projects/PRJ-LON/revisions', '/app/decisions/DEC-LON-008', '/app/account']],
    ['client', ['/app', '/app/approvals', '/app/decisions/DEC-LON-008', '/app/receipts/RCPT-LON-0001']],
    ['contractor', ['/app', '/app/procurement']],
  ];

  it.each(pagesByRole)('%s pages carry no demonstration wording and no reset button', async (role, paths) => {
    signIn(role);
    for (const path of paths) {
      const view = renderAt(path);
      await screen.findByRole('heading', { level: 1 }, { timeout: 8000 });
      expect(document.body.textContent ?? '', path).not.toMatch(DISCLAIMER);
      fireEvent.click(screen.getByRole('button', { name: /account menu/i }));
      expect(screen.queryByRole('menuitem', { name: /reset/i }), path).toBeNull();
      expect(screen.queryByRole('button', { name: /reset demonstration data/i }), path).toBeNull();
      view.unmount();
    }
  });

  it('keeps the Director dialog free of demonstration wording', async () => {
    signIn('client');
    renderAt('/app/approvals');
    await h1(/approval inbox/i);
    fireEvent.click(screen.getByRole('button', { name: /record director’s decision on DEC-LON-008/i }));
    const dialog = await screen.findByRole('dialog');
    expect(dialog.textContent).not.toMatch(DISCLAIMER);
  });
});

describe('Escalation to the Client Project Director', () => {
  it('records the Director’s approval of an escalated decision and issues a receipt in the Director’s name', async () => {
    signIn('client');
    renderAt('/app/decisions/DEC-LON-008');
    await h1(/breakout banquette seating/i);
    expect(screen.queryByRole('button', { name: /^approve$/i })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /record director’s decision/i }));

    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(/saved in the Director’s name and authority/i)).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: /record approval/i }));
    expect(await within(dialog).findByText(/required/i)).toBeInTheDocument();
    expect(appStore.getState().data.decisions['DEC-LON-008'].status).toBe('Escalated');

    fireEvent.change(within(dialog).getByRole('textbox'), { target: { value: 'Approved at the investment committee.' } });
    fireEvent.click(within(dialog).getByRole('button', { name: /record approval/i }));
    await waitFor(() => expect(appStore.getState().data.decisions['DEC-LON-008'].status).toBe('Approved'));
    const decision = appStore.getState().data.decisions['DEC-LON-008'];
    const receipt = appStore.getState().data.receipts[decision.receiptIds.at(-1)!];
    expect(receipt).toMatchObject({ approverName: 'Helen Carter', approverAuthority: 'Client Project Director' });
  });

  it('lets the Client Approver record the Director’s decision from the escalated list in the inbox', async () => {
    signIn('client');
    renderAt('/app/approvals');
    await h1(/approval inbox/i);
    fireEvent.click(screen.getByRole('button', { name: /record director’s decision on DEC-LON-008/i }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('radio', { name: /reject/i }));
    fireEvent.change(within(dialog).getByRole('textbox'), { target: { value: 'Over budget: choose a standard upholstery.' } });
    fireEvent.click(within(dialog).getByRole('button', { name: /record rejection/i }));
    await waitFor(() => expect(appStore.getState().data.decisions['DEC-LON-008'].status).toBe('Rejected'));
  });
});

describe('Dashboards cover every item in the specification', () => {
  it('Designer: assigned projects and total decisions', async () => {
    signIn('designer');
    renderAt('/app');
    await h1(/good to see you/i);
    const card = screen.getByRole('heading', { name: /assigned projects/i }).closest('div.rounded-xl') as HTMLElement;
    for (const p of Object.values(appStore.getState().data.projects)) expect(within(card).getByText(p.name)).toBeInTheDocument();
    expect(screen.getByText(/decisions recorded/i)).toBeInTheDocument();
  });

  it('Client Approver: recently approved or rejected decisions', async () => {
    signIn('client');
    renderAt('/app');
    await h1(/good to see you/i);
    const card = screen.getByRole('heading', { name: /recently approved or rejected/i }).closest('div.rounded-xl') as HTMLElement;
    expect(within(card).getByText('DEC-LON-009')).toBeInTheDocument();
    expect(within(card).getAllByText(/rejected/i).length).toBeGreaterThan(0);
  });

  it('Contractor: assigned projects and recently updated specifications', async () => {
    signIn('contractor');
    renderAt('/app');
    await h1(/good to see you/i);
    expect(screen.getByRole('heading', { name: /assigned projects/i })).toBeInTheDocument();
    const card = screen.getByRole('heading', { name: /recently updated specifications/i }).closest('div.rounded-xl') as HTMLElement;
    expect(within(card).getAllByRole('link').length).toBeGreaterThan(0);
  });
});

describe('Projects, register, receipts and revisions show the specified fields', () => {
  it('lists each project with its type and number of rooms', async () => {
    signIn('designer');
    renderAt('/app/projects');
    await h1(/^projects$/i);
    expect(screen.getByText(/office fit-out \(cat b\)/i)).toBeInTheDocument();
    expect(screen.getAllByText(/4 rooms/i).length).toBeGreaterThan(0);
  });

  it('links the project overview to the decision register and shows recent project activity', async () => {
    signIn('designer');
    renderAt('/app/projects/PRJ-LON');
    await h1(/london office fit-out/i);
    expect(within(screen.getByRole('main')).getByRole('link', { name: /decision register/i })).toHaveAttribute('href', '/app/decisions');
    expect(screen.getByRole('heading', { name: /recent activity/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /approval progress/i })).toBeInTheDocument();
  });

  it('shows the project of every decision in the register', async () => {
    signIn('designer');
    renderAt('/app/decisions');
    await h1(/decision register/i);
    expect(screen.getByRole('columnheader', { name: /project/i })).toBeInTheDocument();
  });

  it('shows the decision status on a receipt', async () => {
    signIn('client');
    renderAt('/app/receipts/RCPT-LON-0001');
    await h1(/receipt RCPT-LON-0001/i);
    const term = screen.getByText('Decision status');
    expect(term.parentElement).toHaveTextContent(/approved/i);
  });

  it('lists changed and unchanged elements with the re-approval status after a revision is processed', async () => {
    appStore.getState().simulateRevision('PRJ-LON', { id: 'u1', name: 'Dana Designer', role: 'designer' });
    signIn('designer');
    renderAt('/app/projects/PRJ-LON/revisions');
    await h1(/model revisions/i);
    const card = screen.getByRole('button', { name: /rev d/i }).closest('div.rounded-xl') as HTMLElement;
    const floor = within(card).getByText('FLOOR-001').closest('tr') as HTMLElement;
    expect(floor).toHaveTextContent(/approval retained/i);
    const wall = within(card).getByText('WALL-002').closest('tr') as HTMLElement;
    expect(wall).toHaveTextContent(/re-opened/i);
    expect(within(card).getByText(/re-approval status/i)).toBeInTheDocument();
  });
});

describe('3D option review keeps its state per project', () => {
  it('resets the room filter when the project is switched from the sidebar', async () => {
    signIn('designer');
    renderAt('/app/projects/PRJ-LON/review');
    await h1(/3d option review/i);
    fireEvent.click(screen.getByRole('tab', { name: 'Reception' }));
    fireEvent.change(screen.getByLabelText('Project', { selector: '#project-switcher' }), { target: { value: 'PRJ-MAN' } });
    await waitFor(() => expect(screen.getByRole('tab', { name: 'Whole floor' })).toHaveAttribute('aria-selected', 'true'));
    expect(screen.queryByText(/no elements in this room/i)).toBeNull();
    const manElement = Object.values(appStore.getState().data.elements).find((e) => e.projectId === 'PRJ-MAN')!;
    expect(screen.getAllByText(manElement.id).length).toBeGreaterThan(0);
  });
});

describe('Signed-out visitors', () => {
  it('are sent to the login page from the app', async () => {
    sessionStore.setState({ user: null, status: 'ready' });
    renderAt('/app/decisions');
    expect(await screen.findByRole('heading', { name: /log in/i }, { timeout: 4000 })).toBeInTheDocument();
  });
});
