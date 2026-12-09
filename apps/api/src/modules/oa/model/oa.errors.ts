import { DomainError } from '#shared/errors/domain-error.js';

/** No such OA, or its team is deleted: its webhook does not exist. */
export class OaDisabled extends DomainError {
  readonly kind = 'not_found';
  constructor() {
    super('NOT_FOUND', 'ไม่พบสิ่งที่ร้องขอ');
  }
}
/** APP_SECRET_KEY is not set: OA secrets cannot be stored, so OA settings are off. */
export class OaKeyMissing extends DomainError {
  readonly kind = 'unavailable';
  constructor() {
    super('OA_KEY_MISSING', 'ยังตั้งค่า LINE OA ไม่ได้: ผู้ดูแลเซิร์ฟเวอร์ต้องกำหนด APP_SECRET_KEY ก่อน');
  }
}
export class InvalidOaSettings extends DomainError {
  readonly kind = 'bad_request';
  constructor(message: string) {
    super('INVALID_OA', message);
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
