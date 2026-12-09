import { Injectable } from '@nestjs/common';
import { AuthRequired } from '#modules/auth/model/auth.errors.js';
import type { SessionUser } from '#modules/auth/dto/auth.response.js';
import { tokenHash } from '#modules/auth/model/session.js';
import { SessionStore } from '#modules/auth/port/session-store.port.js';
import { Clock } from '#shared/clock/clock.js';

/** The user a session cookie belongs to; AuthRequired when there is none or it expired. */
@Injectable()
export class AuthenticateSessionService {
  constructor(
    private readonly sessions: SessionStore,
    private readonly clock: Clock,
  ) {}
  async execute(token: string | null): Promise<SessionUser> {
    const user = token ? await this.sessions.userOf(tokenHash(token), this.clock.now()) : null;
    if (!user) throw new AuthRequired();
    return user;
  }
}
