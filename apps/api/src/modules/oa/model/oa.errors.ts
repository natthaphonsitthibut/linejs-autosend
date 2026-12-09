import { DomainError } from '#shared/errors/domain-error.js';

/** No channel secret is set: the OA is off, so its webhook does not exist. */
export class OaDisabled extends DomainError {
  readonly kind = 'not_found';
  constructor() {
    super('NOT_FOUND', 'ไม่พบสิ่งที่ร้องขอ');
  }
}
/** The webhook was not signed with this OA's channel secret. */
export class OaSignatureInvalid extends DomainError {
  readonly kind = 'unauthorized';
  constructor() {
    super('OA_SIGNATURE_INVALID', 'ลายเซ็นไม่ถูกต้อง');
  }
}

/** A Messaging API call LINE refused: its HTTP status only (the body may echo the token or the reply token). */
export class OaRequestFailed extends Error {
  constructor(readonly status: number) {
    super(`Messaging API answered ${status}`);
    this.name = 'OaRequestFailed';
  }
}
