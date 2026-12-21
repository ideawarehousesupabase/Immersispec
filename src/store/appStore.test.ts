import { beforeEach, describe, expect, it } from 'vitest';
import { createAppStore } from './appStore';
import {
  approvalInbox,
  decisionCost,
  decisionForElement,
  escalatedDecisions,
  eventsForRole,
  procurementRows,
  projectStats,
  roomStats,
  visibleDecisions,
} from '../domain/selectors';
import { verifyReceipt } from '../domain/receipt';
import type { Actor } from '../domain/types';

const designer: Actor = { id: 'u-designer', name: 'Dana Designer', role: 'designer' };
const client: Actor = { id: 'u-client', name: 'Chris Client', role: 'client' };
const contractor: Actor = { id: 'u-contractor', name: 'Casey Contractor', role: 'contractor' };

let store: ReturnType<typeof createAppStore>;
const data = () => store.getState().data;

beforeEach(() => {
  store = createAppStore();
});

describe('demonstration data', () => {
  it('links every decision to a real project, room, element, option and revision', () => {
    const d = data();
    for (const decision of Object.values(d.decisions)) {
      expect(d.projects[decision.projectId]).toBeDefined();
      expect(d.rooms[decision.roomId]).toBeDefined();
      expect(d.elements[decision.elementId].roomId).toBe(decision.roomId);
      expect(d.options[decision.selectedOptionId].elementId).toBe(decision.elementId);
      expect(d.revisions[decision.revisionId].projectId).toBe(decision.projectId);
    }
  });

  it('has at most one decision per element', () => {
    const elementIds = Object.values(data().decisions).map((d) => d.elementId);
    expect(new Set(elementIds).size).toBe(elementIds.length);
  });

  it('models the London Office Fit-out with the four required rooms', () => {
    const rooms = Object.values(data().rooms).filter((r) => r.projectId === 'PRJ-LON').map((r) => r.name).sort();
    expect(rooms).toEqual(['Breakout Area', 'Meeting Rooms', 'Open Office', 'Reception']);
  });

  it('starts the drift scenario with the four elements approved', () => {
    const d = data();
    const expectApproved = (elementId: string, optionName: string) => {
      const decision = decisionForElement(d, elementId)!;
      expect(decision.status).toBe('Approved');
      expect(d.options[decision.selectedOptionId].name).toBe(optionName);
    };
    expectApproved('WALL-002', 'Premium Oak');
    expectApproved('FLOOR-001', 'Carpet A');
    expectApproved('LIGHT-003', 'Light A');
    expectApproved('FURN-004', 'Chair A');
  });

  it('issues a valid receipt for every approved decision', () => {
    const d = data();
    for (const decision of Object.values(d.decisions).filter((x) => x.status === 'Approved')) {
      const receipt = d.receipts[decision.receiptIds.at(-1)!];
      expect(receipt.status).toBe('Valid');
      expect(verifyReceipt(receipt)).toBe(true);
    }
  });

  it('computes London room completeness from approvals', () => {
    const rooms = Object.fromEntries(
      Object.values(data().rooms)
        .filter((r) => r.projectId === 'PRJ-LON')
        .map((r) => [r.name, roomStats(data(), r.id).percent]),
    );
    expect(rooms).toEqual({ Reception: 75, 'Meeting Rooms': 60, 'Open Office': 60, 'Breakout Area': 0 });
    expect(projectStats(data(), 'PRJ-LON').readiness).toBe(47);
  });
});

describe('decision workflow across modules', () => {
  it('runs create → submit → inbox → approve → receipt → procurement', () => {
    const { createDecision, submitDecision, approveDecision } = store.getState();
    const decision = createDecision({ projectId: 'PRJ-LON', elementId: 'FURN-007', optionId: 'OPT-FURN-007-A', notes: 'Ash tables' }, designer);
    expect(decision.status).toBe('Proposed');
    expect(decision.revisionId).toBe('REV-LON-C');
    expect(decision.roomId).toBe('RM-LON-BRK');
    expect(approvalInbox(data()).some((d) => d.id === decision.id)).toBe(false);

    submitDecision(decision.id, designer);
    expect(data().decisions[decision.id].status).toBe('Pending');
    expect(approvalInbox(data()).some((d) => d.id === decision.id)).toBe(true);
    expect(eventsForRole(data(), 'client')[0]).toMatchObject({ type: 'submitted', decisionId: decision.id });

    const receipt = approveDecision(decision.id, client);
    const approved = data().decisions[decision.id];
    expect(approved.status).toBe('Approved');
    expect(approved.receiptIds).toContain(receipt.id);
    expect(receipt).toMatchObject({
      decisionId: decision.id,
      elementId: 'FURN-007',
      roomId: 'RM-LON-BRK',
      revisionId: 'REV-LON-C',
      approverName: 'Chris Client',
      approvedCost: 3_840,
      costAllowance: 4_200,
      costDifference: -360,
      status: 'Valid',
    });
    expect(verifyReceipt(receipt)).toBe(true);
    expect(approvalInbox(data()).some((d) => d.id === decision.id)).toBe(false);
    expect(procurementRows(data()).some((r) => r.decision.id === decision.id && !r.excluded)).toBe(true);
    const contractorFeed = eventsForRole(data(), 'contractor').map((e) => e.type);
    expect(contractorFeed.slice(0, 2).sort()).toEqual(['approved', 'procurement']);
  });

  it('escalates over-threshold decisions and blocks approval outside authority', () => {
    const { createDecision, submitDecision, approveDecision } = store.getState();
    const decision = createDecision({ projectId: 'PRJ-LON', elementId: 'WALL-003', optionId: 'OPT-WALL-003-C' }, designer);
    expect(decisionCost(data(), decision).difference).toBe(9_000);
    submitDecision(decision.id, designer);
    const escalated = data().decisions[decision.id];
    expect(escalated.status).toBe('Escalated');
    expect(escalated.authority).toBe('client-director');
    expect(escalated.history.map((h) => h.action)).toEqual(['created', 'submitted', 'escalated']);
    expect(() => approveDecision(decision.id, client)).toThrow(/authority|Project Director/);
    expect(data().decisions[decision.id].status).toBe('Escalated');
  });

  it('requires a cost note when approving over allowance', () => {
    const { approveDecision } = store.getState();
    // DEC-LON-006: terrazzo, £3,240 over allowance, pending.
    expect(() => approveDecision('DEC-LON-006', client)).toThrow(/cost note/i);
    approveDecision('DEC-LON-006', client, 'Approved: terrazzo matches the core finishes.');
    expect(data().decisions['DEC-LON-006'].status).toBe('Approved');
  });

  it('supports reject and request-changes, then resubmission', () => {
    const { rejectDecision, requestChanges, updateDecision, submitDecision } = store.getState();
    rejectDecision('DEC-LON-007', client, 'Prefer the microprismatic version.');
    expect(data().decisions['DEC-LON-007'].status).toBe('Rejected');
    expect(() => rejectDecision('DEC-LON-015', client, '  ')).toThrow(/reason/i);

    requestChanges('DEC-LON-015', client, 'Show the walnut option as well.');
    expect(data().decisions['DEC-LON-015']).toMatchObject({ status: 'Proposed', changesRequested: true });

    updateDecision('DEC-LON-007', { optionId: 'OPT-LIGHT-002-B' }, designer);
    submitDecision('DEC-LON-007', designer);
    expect(data().decisions['DEC-LON-007']).toMatchObject({ status: 'Pending', selectedOptionId: 'OPT-LIGHT-002-B' });
    expect(data().decisions['DEC-LON-007'].history.at(-1)?.action).toBe('resubmitted');
  });

  it('lets the Client Project Director approve an escalated decision (simulated response), issuing a Director receipt', () => {
    const { createDecision, submitDecision, recordDirectorDecision } = store.getState();
    const decision = createDecision({ projectId: 'PRJ-LON', elementId: 'WALL-003', optionId: 'OPT-WALL-003-C' }, designer);
    submitDecision(decision.id, designer);
    expect(data().decisions[decision.id].status).toBe('Escalated');

    expect(() => recordDirectorDecision(decision.id, 'approve', '   ', client)).toThrow(/note/i);
    const receipt = recordDirectorDecision(decision.id, 'approve', 'Board approved the upgrade from contingency.', client)!;

    const approved = data().decisions[decision.id];
    expect(approved.status).toBe('Approved');
    expect(approved.approvedBy).toMatchObject({ name: 'Helen Carter' });
    expect(approved.approvedBy?.title).toMatch(/Client Project Director/);
    const last = approved.history.at(-1)!;
    expect(last).toMatchObject({ action: 'approved', fromStatus: 'Escalated', toStatus: 'Approved' });
    expect(last.actor.name).toBe('Helen Carter');
    expect(last.note).toMatch(/Board approved the upgrade/);
    expect(last.note).toMatch(/Chris Client/);

    expect(receipt).toMatchObject({ decisionId: decision.id, approverName: 'Helen Carter', approverAuthority: 'Client Project Director', costDifference: 9_000, status: 'Valid' });
    expect(verifyReceipt(receipt)).toBe(true);
    expect(approved.receiptIds).toEqual([receipt.id]);
    expect(escalatedDecisions(data(), 'PRJ-LON').some((d) => d.id === decision.id)).toBe(false);
    expect(procurementRows(data()).find((r) => r.decision.id === decision.id)?.excluded).toBe(false);
    expect(eventsForRole(data(), 'designer')[0]).toMatchObject({ type: 'approved', decisionId: decision.id, actor: 'Helen Carter' });
  });

  it('lets the Director reject an escalated decision so the designer can revise and resubmit it', () => {
    const { createDecision, submitDecision, recordDirectorDecision, updateDecision } = store.getState();
    const decision = createDecision({ projectId: 'PRJ-LON', elementId: 'WALL-003', optionId: 'OPT-WALL-003-C' }, designer);
    submitDecision(decision.id, designer);

    expect(recordDirectorDecision(decision.id, 'reject', 'Too far over budget; choose a cheaper finish.', client)).toBeUndefined();
    const rejected = data().decisions[decision.id];
    expect(rejected.status).toBe('Rejected');
    expect(rejected.history.at(-1)).toMatchObject({ action: 'rejected', fromStatus: 'Escalated', toStatus: 'Rejected' });
    expect(rejected.history.at(-1)?.actor.name).toBe('Helen Carter');
    expect(rejected.receiptIds).toEqual([]);

    updateDecision(decision.id, { optionId: 'OPT-WALL-003-A' }, designer);
    expect(submitDecision(decision.id, designer).status).toBe('Pending');
  });

  it('only records Director responses on escalated decisions, triggered from the client side', () => {
    const { createDecision, submitDecision, recordDirectorDecision } = store.getState();
    const decision = createDecision({ projectId: 'PRJ-LON', elementId: 'WALL-003', optionId: 'OPT-WALL-003-C' }, designer);
    submitDecision(decision.id, designer);
    expect(() => recordDirectorDecision(decision.id, 'approve', 'Approved.', designer)).toThrow();
    expect(() => recordDirectorDecision(decision.id, 'approve', 'Approved.', contractor)).toThrow();
    // DEC-LON-006 is pending within Client Project Manager authority, not escalated.
    expect(() => recordDirectorDecision('DEC-LON-006', 'approve', 'Approved.', client)).toThrow(/escalated/i);
    expect(data().decisions['DEC-LON-006'].status).toBe('Pending');
  });

  it('enforces role permissions', () => {
    const { createDecision, approveDecision, submitDecision, updateDecision } = store.getState();
    expect(() => createDecision({ projectId: 'PRJ-LON', elementId: 'FURN-007', optionId: 'OPT-FURN-007-A' }, client)).toThrow();
    expect(() => approveDecision('DEC-LON-007', designer)).toThrow();
    expect(() => approveDecision('DEC-LON-007', contractor)).toThrow();
    expect(() => submitDecision('DEC-LON-010', client)).toThrow();
    expect(() => updateDecision('DEC-LON-002', { optionId: 'OPT-WALL-002-C' }, designer)).toThrow(/locked|approved/i);
    expect(() => createDecision({ projectId: 'PRJ-LON', elementId: 'WALL-002', optionId: 'OPT-WALL-002-A' }, designer)).toThrow(
      /already/i,
    );
  });

  it('limits what each role sees in the register', () => {
    const all = Object.values(data().decisions);
    expect(visibleDecisions(all, 'designer')).toHaveLength(all.length);
    const clientView = visibleDecisions(all, 'client');
    // Never-submitted drafts are hidden from clients...
    expect(clientView.some((d) => d.status === 'Proposed' && !d.submittedAt)).toBe(false);
    expect(clientView.some((d) => d.id === 'DEC-LON-010')).toBe(false);
    // ...but a decision the client sent back with "request changes" stays visible to them.
    expect(clientView.find((d) => d.id === 'DEC-MAN-007')).toMatchObject({ status: 'Proposed', changesRequested: true });
    expect(new Set(visibleDecisions(all, 'contractor').map((d) => d.status))).toEqual(new Set(['Approved', 'Re-opened']));
  });
});

describe('Revision-Drift Guard (London Rev D)', () => {
  it('reopens changed approvals, retains unchanged approvals and updates every module', () => {
    const before = projectStats(data(), 'PRJ-LON');
    const wallReceipt = data().decisions['DEC-LON-002'].receiptIds.at(-1)!;

    const summary = store.getState().simulateRevision('PRJ-LON', designer);
    const d = data();

    expect(d.projects['PRJ-LON'].currentRevisionId).toBe('REV-LON-D');
    expect(d.revisions['REV-LON-D'].status).toBe('Current');
    expect(d.revisions['REV-LON-C'].status).toBe('Superseded');
    expect(summary.changed.sort()).toEqual(['LIGHT-003', 'WALL-002']);
    expect(summary.reopenedDecisionIds.sort()).toEqual(['DEC-LON-002', 'DEC-LON-003']);
    expect(summary.retainedDecisionIds).toEqual(expect.arrayContaining(['DEC-LON-001', 'DEC-LON-004']));

    expect(decisionForElement(d, 'WALL-002')).toMatchObject({ status: 'Re-opened', revisionId: 'REV-LON-D', selectedOptionId: 'OPT-WALL-002-B' });
    expect(decisionForElement(d, 'LIGHT-003')).toMatchObject({ status: 'Re-opened', selectedOptionId: 'OPT-LIGHT-003-B' });
    expect(decisionForElement(d, 'FLOOR-001')).toMatchObject({ status: 'Approved', verifiedRevisionId: 'REV-LON-D' });
    expect(decisionForElement(d, 'FURN-004')).toMatchObject({ status: 'Approved', verifiedRevisionId: 'REV-LON-D' });

    expect(d.receipts[wallReceipt].status).toBe('Superseded');
    expect(procurementRows(d).find((r) => r.decision.id === 'DEC-LON-002')?.excluded).toBe(true);

    const after = projectStats(d, 'PRJ-LON');
    expect(after.counts.approved).toBe(before.counts.approved - 2);
    expect(after.counts.reopened).toBe(before.counts.reopened + 2);
    expect(roomStats(d, 'RM-LON-REC').percent).toBe(50);
    expect(roomStats(d, 'RM-LON-MTG').percent).toBe(40);

    const types = eventsForRole(d, 'contractor').slice(0, 3).map((e) => e.type);
    expect(types).toContain('revision');
    expect(types).toContain('reopened');

    expect(() => store.getState().simulateRevision('PRJ-LON', designer)).toThrow(/no incoming/i);
  });

  it('lets a reopened decision be resubmitted and re-approved against the new revision', () => {
    const { simulateRevision, submitDecision, approveDecision } = store.getState();
    simulateRevision('PRJ-LON', designer);
    submitDecision('DEC-LON-002', designer);
    expect(data().decisions['DEC-LON-002'].status).toBe('Pending');
    const receipt = approveDecision('DEC-LON-002', client, 'Textured stone accepted after value review.');
    expect(receipt).toMatchObject({ revisionId: 'REV-LON-D', optionName: 'Textured Stone', status: 'Valid' });
    expect(data().decisions['DEC-LON-002'].receiptIds).toHaveLength(2);
  });

  it('only designers may run a revision upload', () => {
    expect(() => store.getState().simulateRevision('PRJ-LON', client)).toThrow();
  });

  it('restores the demonstration data on reset', () => {
    store.getState().simulateRevision('PRJ-LON', designer);
    store.getState().resetDemo();
    expect(data().projects['PRJ-LON'].currentRevisionId).toBe('REV-LON-C');
    expect(decisionForElement(data(), 'WALL-002')?.status).toBe('Approved');
  });
});
