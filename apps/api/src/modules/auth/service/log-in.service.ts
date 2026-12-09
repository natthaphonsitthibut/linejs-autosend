import { Injectable } from '@nestjs/common';
import type { Credentials } from '#modules/auth/dto/auth.request.js';
import { LoginFailed, LoginThrottled } from '#modules/auth/model/auth.errors.js';
import { loginThrottle, minutesLeft } from '#modules/auth/model/login-throttle.js';
import { hashPassword, passwordMatches } from '#modules/auth/model/password.js';
import { LoginAttempts } from '#modules/auth/port/login-attempts.port.js';
import { UserStore } from '#modules/auth/port/user-store.port.js';
import { Clock } from '#shared/clock/clock.js';
import { OpenSessionService } from './open-session.service.js';

/** A hash to compare against when the e-mail is unknown, so both failures take about as long. */
const nobody = hashPassword('no account has this password');

/**
 * Logs in with e-mail and password. Five wrong passwords for one e-mail (known or not) within 15 minutes lock it for
 * 15 minutes; while locked no password is checked. A success forgets the wrong ones.
 */
@Injectable()
export class LogInService {
  constructor(
    private readonly users: UserStore,
    private readonly sessions: OpenSessionService,
    private readonly attempts: LoginAttempts,
    private readonly clock: Clock,
  ) {}
  async execute({ email, password }: Credentials) {
    const now = this.clock.now();
    const until = await this.attempts.lockedUntil(email, now);
    if (until) throw new LoginThrottled(minutesLeft(until, now));
    const found = await this.users.withPassword(email);
    const ok = await passwordMatches(password, found?.passwordHash ?? (await nobody));
    if (!found || !ok) {
      await this.attempts.failed(email, now, loginThrottle);
      throw new LoginFailed();
    }
    await this.attempts.clear(email);
    return { user: { email: found.user.email }, token: await this.sessions.execute(found.user.id) };
  }
}
