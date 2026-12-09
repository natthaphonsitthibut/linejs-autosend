import type { NewSessionEvent, SessionEvent } from '#modules/line/model/session.js';

/** The log of each LINE account's connections, drops and disconnections (append-only). */
export abstract class SessionLog {
  abstract append(accountId: number, event: NewSessionEvent): Promise<SessionEvent>;
  abstract latest(accountId: number): Promise<SessionEvent | null>;
  /** Newest first. */
  abstract recent(accountId: number, limit: number): Promise<SessionEvent[]>;
}
