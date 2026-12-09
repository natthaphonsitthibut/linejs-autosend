import { DomainError } from '#shared/errors/domain-error.js';

/** The round from the console breaks a rule; the message says which, in Thai. */
export class InvalidSchedule extends DomainError {
  readonly kind = 'bad_request';
  constructor(message: string) {
    super('INVALID_SCHEDULE', message);
  }
}
/** A one-time round switched on for a moment that has passed. */
export class ScheduleInThePast extends InvalidSchedule {
  constructor() {
    super('วันเวลาที่เลือกผ่านไปแล้ว โปรดเลือกวันเวลาใหม่ หรือปิดการใช้งานรอบนี้');
  }
}
/** A test send or preview without a group or with an empty/too long message. */
export class InvalidMessage extends DomainError {
  readonly kind = 'bad_request';
  constructor(message: string) {
    super('INVALID_MESSAGE', message);
  }
}
export class ScheduleNotFound extends DomainError {
  readonly kind = 'not_found';
  constructor() {
    super('SCHEDULE_NOT_FOUND', 'ไม่พบรอบการส่งที่ระบุ');
  }
}
export class DeliveryNotFound extends DomainError {
  readonly kind = 'not_found';
  constructor() {
    super('DELIVERY_NOT_FOUND', 'ไม่พบรายการส่งที่ระบุ');
  }
}
/** Only an `unknown` delivery can be settled by the owner; the others already have an outcome. */
export class DeliveryNotCheckable extends DomainError {
  readonly kind = 'conflict';
  constructor() {
    super('DELIVERY_NOT_CHECKABLE', 'ยืนยันผลได้เฉพาะรายการที่รอตรวจสอบ');
  }
}
/** Sending again is only for deliveries that failed or are unknown; sent or in-flight ones would duplicate. */
export class DeliveryNotResendable extends DomainError {
  readonly kind = 'conflict';
  constructor() {
    super('DELIVERY_NOT_RESENDABLE', 'รายการนี้ส่งสำเร็จแล้วหรืออยู่ระหว่างการส่ง');
  }
}
