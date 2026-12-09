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

/**
 * The message command ran but its success was not confirmed, so the message may have gone out (outcome unknown).
 * `timeout`: the command was killed · `exit`: it ended with an error · `output`: it printed no JSON · `receipt`: the
 * JSON has no message ID for this group. `detail` names only codes and field names: no URL, token or message text.
 */
export type UnconfirmedReason = 'timeout' | 'exit' | 'output' | 'receipt';
export class SendUnconfirmed extends Error {
  constructor(
    readonly reason: UnconfirmedReason,
    readonly detail: string | null = null,
  ) {
    super(`send unconfirmed: ${reason}`);
  }
}

/** A call to LINE ran past its deadline (it may still finish at LINE). */
export class LineCallTimeout extends Error {}

/** LINE could not list the groups (not connected, session expired or LINE unreachable). */
export class GroupsUnavailable extends DomainError {
  readonly kind = 'unavailable';
  constructor() {
    super('LINE_UNAVAILABLE', 'ไม่สามารถดึงรายชื่อกลุ่มได้ โปรดตรวจสอบการเชื่อมต่อบัญชี LINE');
  }
}
