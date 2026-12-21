import { describe, expect, it } from 'vitest';
import {
  APPROVAL_MATRIX,
  CLIENT_PM_LIMIT,
  checkApprovalAuthority,
  costDifference,
  requiresApprovalComment,
  routeForCost,
} from './approval';
import { compareRevisionStates, applyDriftGuard } from './drift';
import { decisionRisk, integrityIndex, roomCompleteness } from './readiness';
import { decideBy, lrmStatus, PROCUREMENT_BUFFER_DAYS } from './lrm';
import { addDays, addWorkingDays, daysBetween } from './dates';
import type { Decision, ElementState } from './types';

describe('approval matrix and cost-threshold escalation', () => {
  it('computes cost difference against the allowance', () => {
    expect(costDifference(11_200, 9_500)).toBe(1_700);
    expect(costDifference(6_200, 9_500)).toBe(-3_300);
  });

  it('routes within-allowance and up-to-limit decisions to the Client Project Manager', () => {
    expect(routeForCost(-500)).toBe('client-pm');
    expect(routeForCost(0)).toBe('client-pm');
    expect(routeForCost(CLIENT_PM_LIMIT)).toBe('client-pm');
  });

  it('escalates decisions above the threshold to the Client Project Director', () => {
    expect(routeForCost(CLIENT_PM_LIMIT + 1)).toBe('client-director');
    expect(routeForCost(9_000)).toBe('client-director');
  });

  it('describes every tier in the matrix', () => {
    expect(APPROVAL_MATRIX.map((t) => t.tier)).toEqual(['client-pm', 'client-pm', 'client-director']);
  });

  it('requires a cost note when approving over allowance', () => {
    expect(requiresApprovalComment(1)).toBe(true);
    expect(requiresApprovalComment(0)).toBe(false);
  });

  it('allows a Client Project Manager to approve pending decisions within authority', () => {
    expect(checkApprovalAuthority('client', { status: 'Pending', authority: 'client-pm', costDifference: 4_000 })).toEqual({
      allowed: true,
      reason: expect.any(String),
    });
  });

  it('blocks approvals outside the assigned authority', () => {
    const escalated = checkApprovalAuthority('client', {
      status: 'Escalated',
      authority: 'client-director',
      costDifference: 8_000,
    });
    expect(escalated.allowed).toBe(false);
    expect(escalated.reason).toMatch(/Project Director/);

    // Even if a record were mis-routed, the cost check still blocks it.
    expect(checkApprovalAuthority('client', { status: 'Pending', authority: 'client-pm', costDifference: 5_001 }).allowed).toBe(
      false,
    );
  });

  it('never lets designers or contractors approve', () => {
    for (const role of ['designer', 'contractor'] as const) {
      expect(checkApprovalAuthority(role, { status: 'Pending', authority: 'client-pm', costDifference: 0 }).allowed).toBe(false);
    }
  });

  it('only approves decisions that are awaiting approval', () => {
    for (const status of ['Proposed', 'Approved', 'Rejected', 'Re-opened'] as const) {
      expect(checkApprovalAuthority('client', { status, authority: 'client-pm', costDifference: 0 }).allowed).toBe(false);
    }
  });
});

const state = (optionId: string, paramHash = `h-${optionId}`): ElementState => ({ optionId, paramHash });

describe('Revision-Drift Guard', () => {
  // The business-plan scenario.
  const previous = {
    'WALL-002': state('premium-oak'),
    'FLOOR-001': state('carpet-a'),
    'LIGHT-003': state('light-a'),
    'FURN-004': state('chair-a'),
  };
  const next = {
    'WALL-002': state('textured-stone'),
    'FLOOR-001': state('carpet-a'),
    'LIGHT-003': state('light-b'),
    'FURN-004': state('chair-a'),
  };

  it('identifies changed and unchanged elements by stable ID', () => {
    const result = compareRevisionStates(previous, next);
    expect(result.changed.sort()).toEqual(['LIGHT-003', 'WALL-002']);
    expect(result.unchanged.sort()).toEqual(['FLOOR-001', 'FURN-004']);
  });

  it('treats a parameter change with the same option as a change', () => {
    const result = compareRevisionStates({ 'FURN-004': state('chair-a', 'x1') }, { 'FURN-004': state('chair-a', 'x2') });
    expect(result.changed).toEqual(['FURN-004']);
  });

  const decision = (id: string, elementId: string, selectedOptionId: string, status: Decision['status']): Decision => ({
    id,
    projectId: 'P',
    roomId: 'R',
    elementId,
    title: elementId,
    optionIds: [selectedOptionId],
    selectedOptionId,
    costAllowance: 1000,
    authority: 'client-pm',
    revisionId: 'rev-c',
    status,
    createdBy: { id: 'd', name: 'Designer', role: 'designer' },
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    dependsOn: [],
    receiptIds: ['r1'],
    history: [],
  });

  const decisions = [
    decision('D-WALL', 'WALL-002', 'premium-oak', 'Approved'),
    decision('D-FLOOR', 'FLOOR-001', 'carpet-a', 'Approved'),
    decision('D-LIGHT', 'LIGHT-003', 'light-a', 'Approved'),
    decision('D-FURN', 'FURN-004', 'chair-a', 'Approved'),
  ];

  const run = () =>
    applyDriftGuard(decisions, compareRevisionStates(previous, next), next, {
      toRevisionId: 'rev-d',
      revisionCode: 'Rev D',
      at: '2026-02-01T09:00:00.000Z',
      actor: { id: 'sys', name: 'Revision-Drift Guard', role: 'system' },
    });

  it('reopens approvals linked to changed elements and retains unchanged approvals', () => {
    const result = run();
    expect(result.reopenedDecisionIds.sort()).toEqual(['D-LIGHT', 'D-WALL']);
    expect(result.retainedDecisionIds.sort()).toEqual(['D-FLOOR', 'D-FURN']);

    const byId = Object.fromEntries(result.decisions.map((d) => [d.id, d]));
    expect(byId['D-WALL'].status).toBe('Re-opened');
    expect(byId['D-LIGHT'].status).toBe('Re-opened');
    expect(byId['D-FLOOR'].status).toBe('Approved');
    expect(byId['D-FURN'].status).toBe('Approved');
  });

  it('moves reopened decisions onto the new revision and the new model state', () => {
    const wall = run().decisions.find((d) => d.id === 'D-WALL')!;
    expect(wall.revisionId).toBe('rev-d');
    expect(wall.selectedOptionId).toBe('textured-stone');
    expect(wall.reopen).toMatchObject({ fromOptionId: 'premium-oak', toOptionId: 'textured-stone', revisionId: 'rev-d' });
  });

  it('keeps retained decisions on their approved revision and records verification', () => {
    const floor = run().decisions.find((d) => d.id === 'D-FLOOR')!;
    expect(floor.revisionId).toBe('rev-c');
    expect(floor.verifiedRevisionId).toBe('rev-d');
  });

  it('records the revision change in each decision history', () => {
    const result = run();
    const wall = result.decisions.find((d) => d.id === 'D-WALL')!;
    const floor = result.decisions.find((d) => d.id === 'D-FLOOR')!;
    expect(wall.history.at(-1)).toMatchObject({ action: 'reopened', fromStatus: 'Approved', toStatus: 'Re-opened', revisionId: 'rev-d' });
    expect(floor.history.at(-1)).toMatchObject({ action: 'retained', revisionId: 'rev-d' });
  });

  it('does not mutate the input decisions', () => {
    run();
    expect(decisions[0].status).toBe('Approved');
    expect(decisions[0].history).toHaveLength(0);
  });

  it('returns in-flight approvals on changed elements and leaves drafts as drafts', () => {
    const inflight = [
      decision('D-PEND', 'WALL-002', 'premium-oak', 'Pending'),
      decision('D-DRAFT', 'LIGHT-003', 'light-a', 'Proposed'),
    ];
    const result = applyDriftGuard(inflight, compareRevisionStates(previous, next), next, {
      toRevisionId: 'rev-d',
      revisionCode: 'Rev D',
      at: '2026-02-01T09:00:00.000Z',
      actor: { id: 'sys', name: 'Revision-Drift Guard', role: 'system' },
    });
    const byId = Object.fromEntries(result.decisions.map((d) => [d.id, d]));
    expect(byId['D-PEND'].status).toBe('Re-opened');
    expect(byId['D-DRAFT'].status).toBe('Proposed');
    expect(byId['D-DRAFT'].revisionId).toBe('rev-d');
    expect(result.reopenedDecisionIds).toEqual(['D-PEND']);
  });
});

describe('room completeness and Decision Integrity Index', () => {
  it('scores room completeness from required decisions and approvals', () => {
    const result = roomCompleteness(['A', 'B', 'C', 'D'], {
      A: 'Approved',
      B: 'Approved',
      C: 'Pending',
    });
    expect(result).toMatchObject({ required: 4, approved: 2, pending: 1, notStarted: 1, percent: 50 });
  });

  it('handles rooms with no required decisions', () => {
    expect(roomCompleteness([], {}).percent).toBe(100);
  });

  it('builds an explainable risk score from five visible factors', () => {
    const risk = decisionRisk({
      status: 'Pending',
      ageDays: 14,
      dependents: 1,
      openUpstream: 1,
      costDifference: 4_000,
      daysToDecideBy: 10,
      reopenedByRevision: false,
      changedRecently: false,
    });
    expect(Object.keys(risk.factors)).toEqual(['age', 'dependencies', 'cost', 'leadTime', 'drift']);
    expect(risk.factors.age).toBe(10);
    expect(risk.factors.dependencies).toBe(10);
    expect(risk.factors.cost).toBe(12.5);
    expect(risk.factors.leadTime).toBe(22);
    expect(risk.factors.drift).toBe(0);
    expect(risk.total).toBe(55);
  });

  it('caps every factor at its maximum', () => {
    const risk = decisionRisk({
      status: 'Re-opened',
      ageDays: 400,
      dependents: 9,
      openUpstream: 9,
      costDifference: 90_000,
      daysToDecideBy: -30,
      reopenedByRevision: true,
      changedRecently: true,
    });
    expect(risk.factors).toEqual({ age: 20, dependencies: 15, cost: 25, leadTime: 25, drift: 15 });
    expect(risk.total).toBe(100);
  });

  it('treats approved, unchanged decisions as secured (zero risk)', () => {
    const risk = decisionRisk({
      status: 'Approved',
      ageDays: 90,
      dependents: 3,
      openUpstream: 0,
      costDifference: 9_000,
      daysToDecideBy: -10,
      reopenedByRevision: false,
      changedRecently: false,
    });
    expect(risk.total).toBe(0);
  });

  it('turns the average risk into an index with a band', () => {
    expect(integrityIndex([0, 0, 0, 0])).toEqual({ score: 100, band: 'Strong' });
    expect(integrityIndex([40, 20, 0, 0])).toEqual({ score: 85, band: 'Strong' });
    expect(integrityIndex([60, 40, 20])).toEqual({ score: 60, band: 'Moderate' });
    expect(integrityIndex([80, 70])).toEqual({ score: 25, band: 'At risk' });
    expect(integrityIndex([])).toEqual({ score: 100, band: 'Strong' });
  });
});

describe('last-responsible-moment alerts', () => {
  it('works back from the site date by lead time and the procurement buffer', () => {
    const install = '2027-04-01';
    expect(decideBy(install, 8)).toBe(addDays(install, -(8 * 7 + PROCUREMENT_BUFFER_DAYS)).slice(0, 10));
  });

  it('classifies the time remaining', () => {
    expect(lrmStatus(-1)).toBe('Missed');
    expect(lrmStatus(0)).toBe('Critical');
    expect(lrmStatus(14)).toBe('Critical');
    expect(lrmStatus(15)).toBe('Approaching');
    expect(lrmStatus(35)).toBe('Approaching');
    expect(lrmStatus(36)).toBe('On track');
  });
});

describe('date helpers', () => {
  it('counts whole days between dates', () => {
    expect(daysBetween('2026-12-01', '2026-12-16')).toBe(15);
    expect(daysBetween('2026-12-16', '2026-12-01')).toBe(-15);
  });

  it('adds working days, skipping weekends', () => {
    // Friday 18 Dec 2026 + 1 working day = Monday 21 Dec 2026
    expect(addWorkingDays('2026-12-18T10:00:00.000Z', 1).slice(0, 10)).toBe('2026-12-21');
    expect(addWorkingDays('2026-12-16T10:00:00.000Z', 5).slice(0, 10)).toBe('2026-12-23');
  });
});
