import type { LoginThrottleRule } from '#modules/auth/model/login-throttle.js';
import { LoginAttempts } from '#modules/auth/port/login-attempts.port.js';

/** Same rules as the PostgreSQL table, for tests and runs without a database. */
export class InMemoryLoginAttempts extends LoginAttempts {
  private rows = new Map<string, { failures: number; since: number; lockedUntil: number | null }>();
  lockedUntil(email: string, now: Date) {
    const until = this.rows.get(email)?.lockedUntil ?? null;
    return Promise.resolve(until !== null && until > now.getTime() ? new Date(until) : null);
  }
  failed(email: string, now: Date, rule: LoginThrottleRule) {
    const t = now.getTime();
    const row = this.rows.get(email);
    const fresh = !row || t - row.since >= rule.windowMs;
    const failures = fresh ? 1 : row.failures + 1;
    this.rows.set(email, {
      failures,
      since: fresh ? t : row.since,
      lockedUntil: failures >= rule.failures ? t + rule.lockMs : null,
    });
    return Promise.resolve();
  }
  clear(email: string) {
    this.rows.delete(email);
    return Promise.resolve();
  }
}
