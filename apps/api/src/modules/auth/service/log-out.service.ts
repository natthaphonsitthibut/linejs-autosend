import { Injectable } from '@nestjs/common';
import { tokenHash } from '#modules/auth/model/session.js';
import { SessionStore } from '#modules/auth/port/session-store.port.js';

/** Ends this browser's session; the user's other sessions stay. */
@Injectable()
export class LogOutService {
  constructor(private readonly sessions: SessionStore) {}
  async execute(token: string | null) {
    if (token) await this.sessions.remove(tokenHash(token));
  }
}
