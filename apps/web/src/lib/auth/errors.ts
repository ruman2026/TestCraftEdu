/** Expected business-rule failures. Routes map `code` to an HTTP status and a Bengali message. */
export type DomainErrorCode =
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'LAST_SUPER_ADMIN'
  | 'STUDENT_ROLE_REQUIRED'
  | 'CANNOT_CHANGE_OWN_SUPER_ADMIN';

export class DomainError extends Error {
  constructor(public readonly code: DomainErrorCode) {
    super(code);
    this.name = 'DomainError';
  }
}
