/** Expected business-rule failures. Routes map `code` to an HTTP status and a Bengali message. */
export type DomainErrorCode =
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'LAST_SUPER_ADMIN'
  | 'STUDENT_ROLE_REQUIRED'
  | 'CANNOT_CHANGE_OWN_SUPER_ADMIN'
  /** P2-S9b: a Super Admin cannot be suspended; remove the role first (OV-31). */
  | 'SUPER_ADMIN_PROTECTED'
  /** P2-S9b OV-31: a subject id that does not exist. */
  | 'INVALID_SUBJECT'
  /** P2-S9b OV-31: subject assignments only exist for a Content Editor. */
  | 'NOT_EDITOR';

export class DomainError extends Error {
  constructor(public readonly code: DomainErrorCode) {
    super(code);
    this.name = 'DomainError';
  }
}
