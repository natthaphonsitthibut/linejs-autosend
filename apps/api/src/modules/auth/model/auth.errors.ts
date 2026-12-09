import { DomainError } from '#shared/errors/domain-error.js';

export class EmailTaken extends DomainError {
  readonly kind = 'conflict';
  constructor() {
    super('EMAIL_TAKEN', 'อีเมลนี้มีบัญชีอยู่แล้ว โปรดเข้าสู่ระบบ');
  }
}
/** Wrong password or unknown e-mail: the same answer, so the API does not tell which e-mails have accounts. */
export class LoginFailed extends DomainError {
  readonly kind = 'unauthorized';
  constructor() {
    super('LOGIN_FAILED', 'อีเมลหรือรหัสผ่านไม่ถูกต้อง');
  }
}
/** Too many wrong passwords for this e-mail: no password is checked until the lock ends. */
export class LoginThrottled extends DomainError {
  readonly kind = 'too_many';
  constructor(minutes: number) {
    super('LOGIN_THROTTLED', `เข้าสู่ระบบผิดหลายครั้ง โปรดลองใหม่ในอีก ${minutes} นาที`);
  }
}
export class AuthRequired extends DomainError {
  readonly kind = 'unauthorized';
  constructor() {
    super('AUTH_REQUIRED', 'โปรดเข้าสู่ระบบ');
  }
}
/** Sign-up or log-in details that break a rule; the message says which. */
export class InvalidCredentials extends DomainError {
  readonly kind = 'bad_request';
  constructor(message: string) {
    super('INVALID_CREDENTIALS', message);
  }
}
