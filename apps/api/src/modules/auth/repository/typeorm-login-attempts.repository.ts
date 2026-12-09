import type { DataSource } from 'typeorm';
import type { LoginThrottleRule } from '#modules/auth/model/login-throttle.js';
import { LoginAttempts } from '#modules/auth/port/login-attempts.port.js';

/** login_attempts: one row per e-mail, counted by a single UPSERT so concurrent wrong passwords all count. */
export class TypeOrmLoginAttempts extends LoginAttempts {
  constructor(private readonly db: DataSource) {
    super();
  }
  async lockedUntil(email: string, now: Date) {
    const [row] = await this.db.query<{ locked_until: Date }[]>(
      'SELECT locked_until FROM login_attempts WHERE email = $1 AND locked_until > $2',
      [email, now],
    );
    return row?.locked_until ?? null;
  }
  async failed(email: string, now: Date, rule: LoginThrottleRule) {
    const windowStart = new Date(now.getTime() - rule.windowMs);
    const lockEnd = new Date(now.getTime() + rule.lockMs);
    await this.db.query(
      `INSERT INTO login_attempts AS a (email, failures, window_started_at, locked_until)
       VALUES ($1, 1, $2, CASE WHEN 1 >= $4 THEN $5::timestamptz END)
       ON CONFLICT (email) DO UPDATE SET
         failures = CASE WHEN a.window_started_at <= $3 THEN 1 ELSE a.failures + 1 END,
         window_started_at = CASE WHEN a.window_started_at <= $3 THEN $2 ELSE a.window_started_at END,
         locked_until = CASE
           WHEN (CASE WHEN a.window_started_at <= $3 THEN 1 ELSE a.failures + 1 END) >= $4 THEN $5::timestamptz
         END`,
      [email, now, windowStart, rule.failures, lockEnd],
    );
  }
  async clear(email: string) {
    await this.db.query('DELETE FROM login_attempts WHERE email = $1', [email]);
  }
}
