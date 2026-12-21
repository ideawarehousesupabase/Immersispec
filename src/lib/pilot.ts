// Pilot enquiry form model. The enquiry is validated in the browser only; it is never sent anywhere
// and is not stored in Firebase.
import { validateEmail } from './auth/validation';
import type { Plan } from '../data/pricing';

export interface PilotEnquiry {
  fullName: string;
  email: string;
  organisation: string;
  organisationType: string;
  projectType: string;
  plan: Plan['id'] | '';
  message: string;
  consent: boolean;
}

export const ORGANISATION_TYPES = [
  'Interior design practice',
  'Design-and-build fit-out contractor',
  'Workplace or hospitality designer',
  'Developer or occupier project team',
  'Other',
];

export const PROJECT_TYPES = ['Workplace fit-out', 'Refurbishment', 'Hospitality interior', 'Residential interior', 'Other'];

const PLAN_IDS: Plan['id'][] = ['starter', 'growth', 'enterprise'];

export function emptyPilotEnquiry(plan: string | null = null): PilotEnquiry {
  return {
    fullName: '',
    email: '',
    organisation: '',
    organisationType: '',
    projectType: '',
    plan: PLAN_IDS.includes(plan as Plan['id']) ? (plan as Plan['id']) : '',
    message: '',
    consent: false,
  };
}

export type PilotErrors = Partial<Record<keyof PilotEnquiry, string>>;

export function validatePilotEnquiry(input: PilotEnquiry): PilotErrors {
  const errors: PilotErrors = {};
  if (!input.fullName.trim()) errors.fullName = 'Enter your name.';
  if (!input.email.trim()) errors.email = 'Enter your work email.';
  else if (!validateEmail(input.email)) errors.email = 'Enter a valid email address.';
  if (!input.organisation.trim()) errors.organisation = 'Enter your organisation.';
  if (!input.organisationType) errors.organisationType = 'Choose the type of organisation.';
  if (!input.projectType) errors.projectType = 'Choose a project type.';
  if (input.plan && !PLAN_IDS.includes(input.plan)) errors.plan = 'Choose one of the listed plans.';
  if (input.message.trim().length < 20) errors.message = 'Tell us a little about the project (at least 20 characters).';
  if (!input.consent) errors.consent = 'Please confirm you have read the notice.';
  return errors;
}
