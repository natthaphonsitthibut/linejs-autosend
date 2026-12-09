import type { User } from '#modules/auth/model/session.js';

/** Logged-in sessions, kept by the hash of their token. */
export abstract class SessionStore {
  abstract create(userId: number, tokenHash: string, expiresAt: Date): Promise<void>;
  /** The session's user while it has not expired at `now`; an expired one is removed and gives null. */
  abstract userOf(tokenHash: string, now: Date): Promise<User | null>;
  abstract remove(tokenHash: string): Promise<void>;
}
