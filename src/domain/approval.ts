import type { AuthorityTier, DecisionStatus, Role } from './types';

/** Maximum amount over allowance a Client Project Manager may approve. Above this, decisions escalate. */
export const CLIENT_PM_LIMIT = 5_000;

export const AUTHORITY_LABEL: Record<AuthorityTier, string> = {
  'client-pm': 'Client Project Manager',
  'client-director': 'Client Project Director',
};

export interface MatrixRow {
  band: string;
  range: string;
  tier: AuthorityTier;
  rule: string;
}

/** Demonstration approval matrix with cost-threshold escalation. */
export const APPROVAL_MATRIX: MatrixRow[] = [
  {
    band: 'Within allowance',
    range: 'Selected cost at or below the allowance',
    tier: 'client-pm',
    rule: 'Standard approval',
  },
  {
    band: 'Over allowance',
    range: '£1 to £5,000 over the allowance',
    tier: 'client-pm',
    rule: 'Approval requires a recorded cost note',
  },
  {
    band: 'Above threshold',
    range: 'More than £5,000 over the allowance',
    tier: 'client-director',
    rule: 'Escalated automatically on submission',
  },
];

export function costDifference(selectedCost: number, allowance: number): number {
  return selectedCost - allowance;
}

export function routeForCost(difference: number): AuthorityTier {
  return difference > CLIENT_PM_LIMIT ? 'client-director' : 'client-pm';
}

export function requiresApprovalComment(difference: number): boolean {
  return difference > 0;
}

export interface AuthorityCheckInput {
  status: DecisionStatus;
  authority: AuthorityTier;
  costDifference: number;
}

export interface AuthorityCheck {
  allowed: boolean;
  reason: string;
}

const gbp = (n: number) => `£${Math.round(n).toLocaleString('en-GB')}`;

/**
 * Logged-in Client Approvers hold the Client Project Manager authority in this prototype.
 * The Client Project Director is represented in the mock workflow as the escalation approver.
 */
export function checkApprovalAuthority(role: Role, input: AuthorityCheckInput): AuthorityCheck {
  if (role !== 'client') {
    return { allowed: false, reason: 'Only Client Approvers can approve, reject or request changes.' };
  }
  if (input.status === 'Escalated' || input.authority === 'client-director') {
    return {
      allowed: false,
      reason: `This decision is ${gbp(input.costDifference)} over allowance, above your ${gbp(CLIENT_PM_LIMIT)} authority. It is routed to the Client Project Director.`,
    };
  }
  if (input.status !== 'Pending') {
    return { allowed: false, reason: `This decision is ${input.status}. Only pending decisions can be approved.` };
  }
  if (input.costDifference > CLIENT_PM_LIMIT) {
    return {
      allowed: false,
      reason: `Cost difference of ${gbp(input.costDifference)} exceeds your ${gbp(CLIENT_PM_LIMIT)} approval authority.`,
    };
  }
  if (input.costDifference > 0) {
    return {
      allowed: true,
      reason: `Within your authority: ${gbp(input.costDifference)} over allowance against a ${gbp(CLIENT_PM_LIMIT)} limit. A cost note is required.`,
    };
  }
  return { allowed: true, reason: 'Within allowance and within your approval authority.' };
}
