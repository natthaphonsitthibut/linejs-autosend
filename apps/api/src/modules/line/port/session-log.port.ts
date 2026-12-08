import type { NewSessionEvent, SessionEvent } from '#modules/line/model/session.js';

/** The log of LINE connections, drops and disconnections (append-only). */
export abstract class SessionLog {
  abstract append(event: NewSessionEvent): Promise<SessionEvent>;
  abstract latest(): Promise<SessionEvent | null>;
  /** Newest first. */
  abstract recent(limit: number): Promise<SessionEvent[]>;
}
