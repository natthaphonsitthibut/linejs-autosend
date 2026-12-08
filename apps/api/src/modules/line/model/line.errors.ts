import { DomainError } from '#shared/errors/domain-error.js';
import type { SessionErrorKind } from './session.js';

/** Raised when the message command never ran, so sending again cannot duplicate it. */
export class BeforeSendError extends Error {}

/** The session check failed: why (`kind`), and a short detail with no URL or token in it. Nothing was sent. */
export class SessionError extends BeforeSendError {
  constructor(
    readonly kind: SessionErrorKind,
    readonly detail: string | null = null,
  ) {
    super(`LINE session check failed: ${kind}`);
  }
}

/** LINE could not list the groups (not connected, session expired or LINE unreachable). */
export class GroupsUnavailable extends DomainError {
  readonly kind = 'unavailable';
  constructor() {
    super('LINE_UNAVAILABLE', 'ไม่สามารถดึงรายชื่อกลุ่มได้ โปรดตรวจสอบการเชื่อมต่อบัญชี LINE');
  }
}
