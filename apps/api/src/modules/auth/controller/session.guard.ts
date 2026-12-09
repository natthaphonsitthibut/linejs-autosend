import { type CanActivate, type ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { SessionUser } from '#modules/auth/dto/auth.response.js';
import { AuthenticateSessionService } from '#modules/auth/service/authenticate-session.service.js';
import { externalRouteKey } from '#shared/http/local-only.guard.js';
import { publicRouteKey, sessionToken } from '#shared/http/session-cookie.js';

export interface SignedInRequest {
  headers: { cookie?: string | undefined };
  user?: SessionUser;
}

/** Every route needs a logged-in user, except those marked public (sign up, log in) or external (LINE's webhook). */
@Injectable()
export class SessionGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly authenticate: AuthenticateSessionService,
  ) {}
  async canActivate(context: ExecutionContext) {
    const targets = [context.getHandler(), context.getClass()];
    if (this.reflector.getAllAndOverride<boolean | undefined>(publicRouteKey, targets)) return true;
    if (this.reflector.getAllAndOverride<boolean | undefined>(externalRouteKey, targets)) return true;
    const req = context.switchToHttp().getRequest<SignedInRequest>();
    req.user = await this.authenticate.execute(sessionToken(req.headers.cookie));
    return true;
  }
}
