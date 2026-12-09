import { Injectable } from '@nestjs/common';
import { newSessionToken, sessionLifetimeMs, tokenHash } from '#modules/auth/model/session.js';
import { SessionStore } from '#modules/auth/port/session-store.port.js';
import { Clock } from '#shared/clock/clock.js';

/** Starts a 30-day session for a user; returns the token for the cookie (only its hash is stored). */
@Injectable()
export class OpenSessionService {
  constructor(
    private readonly sessions: SessionStore,
    private readonly clock: Clock,
  ) {}
  async execute(userId: number) {
    const token = newSessionToken();
    await this.sessions.create(
      userId,
      tokenHash(token),
      new Date(this.clock.now().getTime() + sessionLifetimeMs),
    );
    return token;
  }
}
