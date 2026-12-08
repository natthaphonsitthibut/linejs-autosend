import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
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

@Injectable()
export class LocalOnlyGuard implements CanActivate {
  canActivate(context: ExecutionContext) {
    if (!isLocal(context.switchToHttp().getRequest<Incoming>())) throw new NotLocalRequest();
    return true;
  }
}
