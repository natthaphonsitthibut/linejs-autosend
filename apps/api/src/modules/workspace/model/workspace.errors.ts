import { DomainError } from '#shared/errors/domain-error.js';

/** Not a member, a deleted team or no such team: one answer, so ids reveal nothing. */
export class WorkspaceNotFound extends DomainError {
  readonly kind = 'not_found';
  constructor() {
    super('WORKSPACE_NOT_FOUND', 'ไม่พบทีมที่ระบุ หรือคุณไม่ได้เป็นสมาชิกของทีมนี้');
  }
}
export class WorkspaceForbidden extends DomainError {
  readonly kind = 'forbidden';
  constructor() {
    super('WORKSPACE_FORBIDDEN', 'บทบาทของคุณในทีมนี้ทำรายการนี้ไม่ได้');
  }
}
export class InvalidWorkspaceRequest extends DomainError {
  readonly kind = 'bad_request';
  constructor(message: string) {
    super('INVALID_WORKSPACE', message);
  }
}
export class OwnedLimitReached extends DomainError {
  readonly kind = 'conflict';
  constructor(limit: number) {
    super('WORKSPACE_LIMIT_OWNED', `เป็นเจ้าของทีมได้ไม่เกิน ${limit} ทีม`);
  }
}
export class JoinedLimitReached extends DomainError {
  readonly kind = 'conflict';
  constructor(limit: number) {
    super('WORKSPACE_LIMIT_JOINED', `เป็นสมาชิกได้ไม่เกิน ${limit} ทีม (รวมทีมที่เป็นเจ้าของ)`);
  }
}
export class MemberLimitReached extends DomainError {
  readonly kind = 'conflict';
  constructor(limit: number) {
    super('MEMBER_LIMIT', `ทีมหนึ่งมีสมาชิกได้ไม่เกิน ${limit} คน (รวมคำเชิญที่ยังไม่ตอบรับ)`);
  }
}
export class MemberNotFound extends DomainError {
  readonly kind = 'not_found';
  constructor() {
    super('MEMBER_NOT_FOUND', 'ไม่พบสมาชิกที่ระบุในทีมนี้');
  }
}
export class OwnerRoleFixed extends DomainError {
  readonly kind = 'conflict';
  constructor() {
    super('OWNER_ROLE_FIXED', 'เปลี่ยนบทบาทของเจ้าของทีมได้ด้วยการโอนความเป็นเจ้าของเท่านั้น');
  }
}
export class OwnerMustTransfer extends DomainError {
  readonly kind = 'conflict';
  constructor() {
    super('OWNER_MUST_TRANSFER', 'เจ้าของทีมต้องโอนความเป็นเจ้าของให้สมาชิกคนอื่นก่อนออกจากทีม');
  }
}
/** Expired, used, revoked, replaced or never issued: one answer. */
export class InvitationNotFound extends DomainError {
  readonly kind = 'not_found';
  constructor() {
    super('INVITATION_NOT_FOUND', 'ลิงก์คำเชิญนี้ใช้ไม่ได้แล้ว (หมดอายุ ถูกยกเลิก หรือใช้ไปแล้ว)');
  }
}
export class InvitationForOtherEmail extends DomainError {
  readonly kind = 'forbidden';
  constructor() {
    super('INVITATION_OTHER_EMAIL', 'คำเชิญนี้เป็นของอีเมลอื่น โปรดเข้าสู่ระบบด้วยอีเมลที่ได้รับเชิญ');
  }
}
export class AlreadyMember extends DomainError {
  readonly kind = 'conflict';
  constructor() {
    super('ALREADY_MEMBER', 'คุณเป็นสมาชิกของทีมนี้อยู่แล้ว');
  }
}
