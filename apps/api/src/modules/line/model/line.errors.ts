import { DomainError } from '#shared/errors/domain-error.js';

/** Raised when the message command never ran, so sending again cannot duplicate it. */
export class BeforeSendError extends Error {}

/** LINE could not list the groups (not connected, session expired or LINE unreachable). */
export class GroupsUnavailable extends DomainError {
  readonly kind = 'unavailable';
  constructor() {
    super('LINE_UNAVAILABLE', 'ไม่สามารถดึงรายชื่อกลุ่มได้ โปรดตรวจสอบการเชื่อมต่อบัญชี LINE');
  }
}
