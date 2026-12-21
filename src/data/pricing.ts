// Subscription plans exactly as set out in the business plan (prices exclude VAT).
export interface Plan {
  id: 'starter' | 'growth' | 'enterprise';
  name: string;
  monthly: number;
  annual: number;
  priceNote?: string;
  audience: string;
  inclusions: string[];
  highlighted?: boolean;
}

export const PLANS: Plan[] = [
  {
    id: 'starter',
    name: 'Starter',
    monthly: 399,
    annual: 4_788,
    audience: 'For a design or fit-out team running its first model-linked decision workflow.',
    inclusions: ['Up to 5 active projects', 'Up to 10 reviewers', 'Revit connector', 'Decision log'],
  },
  {
    id: 'growth',
    name: 'Growth',
    monthly: 899,
    annual: 10_788,
    audience: 'For practices running several live projects with client approval roles.',
    inclusions: ['Up to 20 active projects', 'Cost and specification integrations', 'Approval roles', 'Analytics'],
    highlighted: true,
  },
  {
    id: 'enterprise',
    name: 'Enterprise',
    monthly: 1_500,
    annual: 18_000,
    priceNote: 'From',
    audience: 'For portfolio teams that need controls across many projects. Larger scopes are quoted individually.',
    inclusions: ['Single sign-on (SSO)', 'API access', 'Private workspaces', 'Portfolio controls', 'Custom integrations'],
  },
];
