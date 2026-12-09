import { Injectable } from '@nestjs/common';
import type { Credentials } from '#modules/auth/dto/auth.request.js';
import { LoginFailed } from '#modules/auth/model/auth.errors.js';
import { hashPassword, passwordMatches } from '#modules/auth/model/password.js';
import { UserStore } from '#modules/auth/port/user-store.port.js';
import { OpenSessionService } from './open-session.service.js';

/** A hash to compare against when the e-mail is unknown, so both failures take about as long. */
const nobody = hashPassword('no account has this password');

@Injectable()
export class LogInService {
  constructor(
    private readonly users: UserStore,
    private readonly sessions: OpenSessionService,
  ) {}
  async execute({ email, password }: Credentials) {
    const found = await this.users.withPassword(email);
    const ok = await passwordMatches(password, found?.passwordHash ?? (await nobody));
    if (!found || !ok) throw new LoginFailed();
    return { user: { email: found.user.email }, token: await this.sessions.execute(found.user.id) };
  }
}
