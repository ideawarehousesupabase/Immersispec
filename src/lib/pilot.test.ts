import { describe, expect, it } from 'vitest';
import { emptyPilotEnquiry, validatePilotEnquiry, type PilotEnquiry } from './pilot';

const valid: PilotEnquiry = {
  ...emptyPilotEnquiry(),
  fullName: 'Sam Example',
  email: 'sam@example.co.uk',
  organisation: 'Example Interiors Ltd',
  organisationType: 'Interior design practice',
  projectType: 'Workplace fit-out',
  message: 'We would like to trial model-linked approvals on a 2,000 m² workplace fit-out.',
  consent: true,
};

describe('validatePilotEnquiry', () => {
  it('accepts a complete enquiry', () => {
    expect(validatePilotEnquiry(valid)).toEqual({});
  });

  it('requires name, organisation, organisation type and project type', () => {
    const errors = validatePilotEnquiry({ ...valid, fullName: ' ', organisation: '', organisationType: '', projectType: '' });
    expect(Object.keys(errors).sort()).toEqual(['fullName', 'organisation', 'organisationType', 'projectType']);
  });

  it('rejects a missing or malformed email', () => {
    expect(validatePilotEnquiry({ ...valid, email: '' }).email).toMatch(/enter/i);
    expect(validatePilotEnquiry({ ...valid, email: 'not-an-email' }).email).toMatch(/valid/i);
  });

  it('asks for a short description of the pilot (at least 20 characters)', () => {
    expect(validatePilotEnquiry({ ...valid, message: 'Too short' }).message).toBeDefined();
  });

  it('requires acknowledgement of the demonstration notice', () => {
    expect(validatePilotEnquiry({ ...valid, consent: false }).consent).toBeDefined();
  });

  it('only accepts a known plan when one is given', () => {
    expect(validatePilotEnquiry({ ...valid, plan: 'growth' })).toEqual({});
    expect(validatePilotEnquiry({ ...valid, plan: 'platinum' as never }).plan).toBeDefined();
  });
});
