import type { LoginThrottleRule } from '#modules/auth/model/login-throttle.js';

/** Wrong passwords per e-mail (known or not), to lock out guessing. */
export abstract class LoginAttempts {
  /** When the e-mail's lock ends, or null when it is not locked at `now`. */
  abstract lockedUntil(email: string, now: Date): Promise<Date | null>;
  /**
   * Counts one wrong password in one step: a new window once the last one is over, a lock once the rule's count is
   * reached within the window.
   */
  abstract failed(email: string, now: Date, rule: LoginThrottleRule): Promise<void>;
  /** A successful login forgets the e-mail's wrong passwords. */
  abstract clear(email: string): Promise<void>;
}
