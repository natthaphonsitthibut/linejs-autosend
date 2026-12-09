import { Injectable } from '@nestjs/common';
import type { Credentials } from '#modules/auth/dto/auth.request.js';
import { EmailTaken } from '#modules/auth/model/auth.errors.js';
import { hashPassword } from '#modules/auth/model/password.js';
import { UserStore } from '#modules/auth/port/user-store.port.js';
import { OpenSessionService } from './open-session.service.js';

/** A new account, logged in at once. */
@Injectable()
export class SignUpService {
  constructor(
    private readonly users: UserStore,
    private readonly sessions: OpenSessionService,
  ) {}
  async execute({ email, password }: Credentials) {
    const user = await this.users.create(email, await hashPassword(password));
    if (!user) throw new EmailTaken();
    return { user: { email: user.email }, token: await this.sessions.execute(user.id) };
  }
}
