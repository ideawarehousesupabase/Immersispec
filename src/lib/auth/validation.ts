import type { LoginInput, ProfileInput, RegistrationInput } from './types';

export type FieldErrors<T> = Partial<Record<keyof T, string>>;

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const ROLES = new Set(['designer', 'client', 'contractor']);

export function normaliseEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function validateEmail(email: string): boolean {
  return EMAIL_PATTERN.test(email.trim());
}

export function validatePasswordStrength(password: string): string | undefined {
  if (!password) return 'Enter a password.';
  if (password.length < 8) return 'Use at least 8 characters.';
  if (!/\d/.test(password)) return 'Include at least one number.';
  return undefined;
}

export function validateRegistration(input: RegistrationInput): FieldErrors<RegistrationInput> {
  const errors: FieldErrors<RegistrationInput> = {};
  if (!input.fullName.trim()) errors.fullName = 'Enter your full name.';
  if (!input.email.trim()) errors.email = 'Enter your work email.';
  else if (!validateEmail(input.email)) errors.email = 'Enter a valid email address.';
  const passwordError = validatePasswordStrength(input.password);
  if (passwordError) errors.password = passwordError;
  else if (input.password !== input.confirmPassword) errors.confirmPassword = 'Passwords do not match.';
  if (!input.organisation.trim()) errors.organisation = 'Enter your organisation.';
  if (!ROLES.has(input.role)) errors.role = 'Choose Designer, Client Approver or Contractor.';
  return errors;
}

export function validateLogin(input: LoginInput): FieldErrors<LoginInput> {
  const errors: FieldErrors<LoginInput> = {};
  if (!input.email.trim()) errors.email = 'Enter your email.';
  else if (!validateEmail(input.email)) errors.email = 'Enter a valid email address.';
  if (!input.password) errors.password = 'Enter your password.';
  return errors;
}

export function validateProfile(input: ProfileInput): FieldErrors<ProfileInput> {
  const errors: FieldErrors<ProfileInput> = {};
  if (!input.fullName.trim()) errors.fullName = 'Enter your full name.';
  if (!input.organisation.trim()) errors.organisation = 'Enter your organisation.';
  return errors;
}
