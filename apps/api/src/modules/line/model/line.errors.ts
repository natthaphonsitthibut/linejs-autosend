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

/** No such account in this team (another team's account looks the same). */
export class LineAccountNotFound extends DomainError {
  readonly kind = 'not_found';
  constructor() {
    super('LINE_ACCOUNT_NOT_FOUND', 'ไม่พบบัญชี LINE ที่ระบุในทีมนี้');
  }
}
export class LineAccountLimitReached extends DomainError {
  readonly kind = 'conflict';
  constructor(limit: number) {
    super('LINE_ACCOUNT_LIMIT', `ทีมหนึ่งมีบัญชี LINE ได้ไม่เกิน ${limit} บัญชี`);
  }
}
export class LineAccountInUse extends DomainError {
  readonly kind = 'conflict';
  constructor() {
    super('LINE_ACCOUNT_IN_USE', 'มีรอบการส่งที่ใช้บัญชีนี้อยู่ โปรดเปลี่ยนบัญชีของรอบเหล่านั้นก่อน');
  }
}
/** One QR at a time per team: another account of the team is being connected. */
export class LineLoginBusy extends DomainError {
  readonly kind = 'conflict';
  constructor() {
    super('LINE_LOGIN_BUSY', 'กำลังเชื่อมต่อบัญชี LINE อื่นของทีมนี้อยู่ โปรดรอให้เสร็จหรือยกเลิกก่อน');
  }
}
/** Someone else's connection (or QR): only they and the owner may end or replace it. */
export class LineAccountNotYours extends DomainError {
  readonly kind = 'forbidden';
  constructor() {
    super('LINE_ACCOUNT_NOT_YOURS', 'บัญชีนี้เชื่อมต่อโดยสมาชิกคนอื่น เฉพาะผู้เชื่อมต่อหรือเจ้าของทีมเท่านั้นที่เปลี่ยนได้');
  }
}
export class InvalidLineAccount extends DomainError {
  readonly kind = 'bad_request';
  constructor(message: string) {
    super('INVALID_LINE_ACCOUNT', message);
  }
}
