import { CanActivate, ExecutionContext, Injectable, SetMetadata } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { DomainError } from '#shared/errors/domain-error.js';

export class NotLocalRequest extends DomainError {
  readonly kind = 'forbidden';
  constructor() {
    super('LOCAL_ONLY', 'อนุญาตให้ใช้งานจากเครื่องนี้เท่านั้น');
  }
}

interface Incoming {
  socket?: { remoteAddress?: string | undefined };
  headers: { host?: string | undefined; origin?: string | string[] | undefined };
}
const loopback = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);
const localHost = /^(127\.0\.0\.1|localhost|\[::1\])(:\d+)?$/;
const localOrigin = /^http:\/\/(127\.0\.0\.1|localhost|\[::1\])(:\d+)?$/;

/**
 * This API sends LINE messages from the owner's account, so it answers only the browser on this machine:
 * loopback socket, a local Host (blocks DNS rebinding) and no foreign Origin (blocks other sites' forms/fetches).
 */
export function isLocal(req: Incoming) {
  const host = req.headers.host ?? '';
  const origin = req.headers.origin;
  return (
    loopback.has(req.socket?.remoteAddress ?? '') &&
    localHost.test(host) &&
    (origin === undefined || (typeof origin === 'string' && localOrigin.test(origin)))
  );
}

export const externalRouteKey = 'external-route';
const external = externalRouteKey;
/**
 * A route LINE calls from outside this machine (a webhook). It must prove who is calling itself (a signature);
 * every other route stays local-only.
 */
export const ExternalRoute = () => SetMetadata(external, true);

@Injectable()
export class LocalOnlyGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}
  canActivate(context: ExecutionContext) {
    if (this.reflector.get<boolean | undefined>(external, context.getHandler())) return true;
    if (!isLocal(context.switchToHttp().getRequest<Incoming>())) throw new NotLocalRequest();
    return true;
  }
}
