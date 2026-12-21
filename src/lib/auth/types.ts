import type { Role } from '../../domain/types';

/** Shape of a document in the Firestore `users` collection. */
export interface UserRecord {
  id: string;
  fullName: string;
  email: string;
  emailLower: string;
  organisation: string;
  role: Role;
  passwordHash: string;
  passwordSalt: string;
  passwordIterations: number;
  hashAlgorithm: 'PBKDF2-SHA256';
  createdAt: string;
  updatedAt: string;
}

/** User details safe to keep in the browser session. Never includes password material. */
export interface SessionUser {
  id: string;
  fullName: string;
  email: string;
  organisation: string;
  role: Role;
  createdAt: string;
  updatedAt: string;
}

export interface UserRepository {
  findByEmail(emailLower: string): Promise<UserRecord | null>;
  getById(id: string): Promise<UserRecord | null>;
  create(data: Omit<UserRecord, 'id'>): Promise<UserRecord>;
  update(id: string, patch: Partial<Omit<UserRecord, 'id'>>): Promise<void>;
  remove(id: string): Promise<void>;
}

export interface RegistrationInput {
  fullName: string;
  email: string;
  password: string;
  confirmPassword: string;
  organisation: string;
  role: Role;
}

export interface LoginInput {
  email: string;
  password: string;
}

export interface ProfileInput {
  fullName: string;
  organisation: string;
}
