// Kept separate from the auth service so UI code can check error types without loading the service.
export type AuthErrorCode =
  | 'validation'
  | 'email-in-use'
  | 'invalid-credentials'
  | 'not-found'
  | 'unavailable'
  | 'permission-denied';

export class AuthError extends Error {
  readonly code: AuthErrorCode;
  readonly fields?: Record<string, string>;

  constructor(code: AuthErrorCode, message: string, fields?: Record<string, string>) {
    super(message);
    this.name = 'AuthError';
    this.code = code;
    this.fields = fields;
  }
}
