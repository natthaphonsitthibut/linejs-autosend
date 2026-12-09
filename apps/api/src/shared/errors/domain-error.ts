export type DomainErrorKind =
  'bad_request' | 'unauthorized' | 'forbidden' | 'not_found' | 'conflict' | 'too_many' | 'unavailable';

/**
 * A typed error thrown by services, gateways and guards: a stable machine code and a Thai message for the owner.
 * DomainErrorFilter maps the kind to an HTTP status; nothing else in the app speaks HTTP errors.
 */
export abstract class DomainError extends Error {
  abstract readonly kind: DomainErrorKind;
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = new.target.name;
  }
}

/** A request the API cannot read (bad query value, malformed parameter). */
export class InvalidRequest extends DomainError {
  readonly kind = 'bad_request';
  constructor() {
    super('BAD_REQUEST', 'คำขอไม่ถูกต้อง');
  }
}
