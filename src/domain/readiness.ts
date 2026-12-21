import type { DecisionStatus } from './types';

export interface RoomCompleteness {
  required: number;
  approved: number;
  pending: number;
  escalated: number;
  reopened: number;
  proposed: number;
  rejected: number;
  notStarted: number;
  percent: number;
}

/** Share of a room's required decisions (one per element) that are approved. */
export function roomCompleteness(
  elementIds: string[],
  statusByElement: Record<string, DecisionStatus | undefined>,
): RoomCompleteness {
  const result: RoomCompleteness = {
    required: elementIds.length,
    approved: 0,
    pending: 0,
    escalated: 0,
    reopened: 0,
    proposed: 0,
    rejected: 0,
    notStarted: 0,
    percent: 100,
  };
  for (const id of elementIds) {
    switch (statusByElement[id]) {
      case 'Approved':
        result.approved++;
        break;
      case 'Pending':
        result.pending++;
        break;
      case 'Escalated':
        result.escalated++;
        break;
      case 'Re-opened':
        result.reopened++;
        break;
      case 'Proposed':
        result.proposed++;
        break;
      case 'Rejected':
        result.rejected++;
        break;
      default:
        result.notStarted++;
    }
  }
  if (result.required > 0) result.percent = Math.round((result.approved / result.required) * 100);
  return result;
}

export interface RiskInput {
  status: DecisionStatus | 'Not started';
  /** Days the decision has been open (since creation or last submission). */
  ageDays: number;
  /** Other open decisions that depend on this one. */
  dependents: number;
  /** Decisions this one depends on that are not yet approved. */
  openUpstream: number;
  costDifference: number;
  /** Days until the last responsible moment; null when no lead time applies. */
  daysToDecideBy: number | null;
  reopenedByRevision: boolean;
  changedRecently: boolean;
}

export type RiskFactor = 'age' | 'dependencies' | 'cost' | 'leadTime' | 'drift';

export const RISK_WEIGHTS: Record<RiskFactor, number> = {
  age: 20,
  dependencies: 15,
  cost: 25,
  leadTime: 25,
  drift: 15,
};

export const RISK_FACTOR_LABEL: Record<RiskFactor, string> = {
  age: 'Decision age',
  dependencies: 'Dependencies',
  cost: 'Cost exposure',
  leadTime: 'Lead time',
  drift: 'Revision drift',
};

export const RISK_RULES: Record<RiskFactor, string> = {
  age: 'Up to 20 points: grows linearly with days open, reaching the maximum at 28 days.',
  dependencies: 'Up to 15 points: 6 per open decision that depends on this one, 4 per unapproved upstream decision.',
  cost: 'Up to 25 points: amount over allowance, reaching the maximum at £8,000 over.',
  leadTime: 'Up to 25 points: 25 if the decide-by date has passed, 22 within 14 days, 14 within 35 days, 6 within 63 days, otherwise 2.',
  drift: '15 points if a model revision reopened the decision; 8 if the element changed in a recent revision.',
};

export interface DecisionRisk {
  total: number;
  factors: Record<RiskFactor, number>;
}

const oneDp = (n: number) => Math.round(n * 10) / 10;

/** Rule-based, explainable decision risk (0 = secured, 100 = highest risk). No AI is used. */
export function decisionRisk(input: RiskInput): DecisionRisk {
  if (input.status === 'Approved') {
    return { total: 0, factors: { age: 0, dependencies: 0, cost: 0, leadTime: 0, drift: 0 } };
  }
  const age = oneDp(Math.min(RISK_WEIGHTS.age, (Math.max(0, input.ageDays) / 28) * RISK_WEIGHTS.age));
  const dependencies = Math.min(RISK_WEIGHTS.dependencies, input.dependents * 6 + input.openUpstream * 4);
  const cost = input.costDifference > 0 ? oneDp(Math.min(RISK_WEIGHTS.cost, (input.costDifference / 8_000) * RISK_WEIGHTS.cost)) : 0;
  const d = input.daysToDecideBy;
  const leadTime = d === null ? 0 : d < 0 ? 25 : d <= 14 ? 22 : d <= 35 ? 14 : d <= 63 ? 6 : 2;
  const drift = input.reopenedByRevision ? 15 : input.changedRecently ? 8 : 0;
  const factors = { age, dependencies, cost, leadTime, drift };
  const total = Math.min(100, Math.round(age + dependencies + cost + leadTime + drift));
  return { total, factors };
}

export type IntegrityBand = 'Strong' | 'Moderate' | 'At risk';

/** Decision Integrity Index: 100 minus the average decision risk across all required decisions. */
export function integrityIndex(risks: number[]): { score: number; band: IntegrityBand } {
  const score = risks.length ? Math.round(100 - risks.reduce((a, b) => a + b, 0) / risks.length) : 100;
  const band: IntegrityBand = score >= 80 ? 'Strong' : score >= 60 ? 'Moderate' : 'At risk';
  return { score, band };
}
