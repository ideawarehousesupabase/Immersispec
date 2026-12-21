import { hashPassword, verifyPassword } from './password';
import type { LoginInput, ProfileInput, RegistrationInput, SessionUser, UserRecord, UserRepository } from './types';
import {
  normaliseEmail,
  validateLogin,
  validatePasswordStrength,
  validateProfile,
  validateRegistration,
  type FieldErrors,
} from './validation';

import { AuthError } from './errors';
export { AuthError, type AuthErrorCode } from './errors';

const INVALID_CREDENTIALS = 'The email or password you entered is incorrect.';

function assertValid<T>(errors: FieldErrors<T>) {
  if (Object.keys(errors).length > 0) {
    throw new AuthError('validation', 'Please correct the highlighted fields.', errors as Record<string, string>);
  }
}

export function toSessionUser(record: UserRecord): SessionUser {
  return {
    id: record.id,
    fullName: record.fullName,
    email: record.email,
    organisation: record.organisation,
    role: record.role,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
  };
}

/** Wraps repository/network failures in a readable AuthError. */
async function guard<T>(operation: () => Promise<T>): Promise<T> {
  try {
    return await operation();
  } catch (error) {
    if (error instanceof AuthError) throw error;
    const code = (error as { code?: string })?.code ?? '';
    if (code.includes('permission-denied')) {
      throw new AuthError(
        'permission-denied',
        'The account database refused the request. Check the Firestore security rules for the users collection.',
      );
    }
    throw new AuthError('unavailable', 'We could not reach the account service. Check your connection and try again.');
  }
}

export function createAuthService(repo: UserRepository) {
  async function requireUser(id: string): Promise<UserRecord> {
    const record = await repo.getById(id);
    if (!record) throw new AuthError('not-found', 'This account no longer exists.');
    return record;
  }

  async function requirePassword(record: UserRecord, password: string) {
    const ok = await verifyPassword(password, {
      hash: record.passwordHash,
      salt: record.passwordSalt,
      iterations: record.passwordIterations,
    });
    if (!ok) throw new AuthError('invalid-credentials', 'The password you entered is incorrect.');
  }

  return {
    async register(input: RegistrationInput): Promise<SessionUser> {
      assertValid(validateRegistration(input));
      return guard(async () => {
        const emailLower = normaliseEmail(input.email);
        if (await repo.findByEmail(emailLower)) {
          throw new AuthError('email-in-use', 'An account with this email already exists. Try logging in instead.', {
            email: 'This email is already registered.',
          });
        }
        const { hash, salt, iterations } = await hashPassword(input.password);
        const now = new Date().toISOString();
        const record = await repo.create({
          fullName: input.fullName.trim(),
          email: emailLower,
          emailLower,
          organisation: input.organisation.trim(),
          role: input.role,
          passwordHash: hash,
          passwordSalt: salt,
          passwordIterations: iterations,
          hashAlgorithm: 'PBKDF2-SHA256',
          createdAt: now,
          updatedAt: now,
        });
        return toSessionUser(record);
      });
    },

    async login(input: LoginInput): Promise<SessionUser> {
      assertValid(validateLogin(input));
      return guard(async () => {
        const record = await repo.findByEmail(normaliseEmail(input.email));
        if (!record) throw new AuthError('invalid-credentials', INVALID_CREDENTIALS);
        const ok = await verifyPassword(input.password, {
          hash: record.passwordHash,
          salt: record.passwordSalt,
          iterations: record.passwordIterations,
        });
        if (!ok) throw new AuthError('invalid-credentials', INVALID_CREDENTIALS);
        return toSessionUser(record);
      });
    },

    async refresh(id: string): Promise<SessionUser | null> {
      return guard(async () => {
        const record = await repo.getById(id);
        return record ? toSessionUser(record) : null;
      });
    },

    async updateProfile(id: string, input: ProfileInput): Promise<SessionUser> {
      assertValid(validateProfile(input));
      return guard(async () => {
        const record = await requireUser(id);
        const patch = {
          fullName: input.fullName.trim(),
          organisation: input.organisation.trim(),
          updatedAt: new Date().toISOString(),
        };
        await repo.update(id, patch);
        return toSessionUser({ ...record, ...patch });
      });
    },

    async changePassword(id: string, currentPassword: string, newPassword: string): Promise<void> {
      const strength = validatePasswordStrength(newPassword);
      if (strength) throw new AuthError('validation', strength, { newPassword: strength });
      return guard(async () => {
        const record = await requireUser(id);
        await requirePassword(record, currentPassword);
        const { hash, salt, iterations } = await hashPassword(newPassword);
        await repo.update(id, {
          passwordHash: hash,
          passwordSalt: salt,
          passwordIterations: iterations,
          updatedAt: new Date().toISOString(),
        });
      });
    },

    async deleteAccount(id: string, password: string): Promise<void> {
      return guard(async () => {
        const record = await requireUser(id);
        await requirePassword(record, password);
        await repo.remove(id);
      });
    },
  };
}

export type AuthService = ReturnType<typeof createAuthService>;
