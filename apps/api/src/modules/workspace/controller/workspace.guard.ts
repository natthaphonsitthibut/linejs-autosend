import { type CanActivate, type ExecutionContext, Injectable, SetMetadata } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { SignedInRequest } from '#modules/auth/controller/session.guard.js';
import { AuthenticateSessionService } from '#modules/auth/service/authenticate-session.service.js';
import type { TeamRole as Role } from '#modules/workspace/dto/workspace.response.js';
import { AuthorizeWorkspaceService } from '#modules/workspace/service/authorize-workspace.service.js';
import { InvalidRequest } from '#shared/errors/domain-error.js';
import { sessionToken } from '#shared/http/session-cookie.js';

export interface TeamRequest extends SignedInRequest {
  method: string;
  params?: { workspaceId?: string };
  workspace?: { id: number; role: Role };
}

const minRoleKey = 'workspace-min-role';
/** The least role a team route needs, when it is not the default (viewer to read, editor to change). */
export const MinRole = (role: Role) => SetMetadata(minRoleKey, role);

/**
 * Every route under /api/w/:workspaceId needs a member of that live team with a role that allows it. Others get
 * 404 (the team's existence stays private), a weaker role 403.
 */
@Injectable()
export class WorkspaceGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly authenticate: AuthenticateSessionService,
    private readonly authorize: AuthorizeWorkspaceService,
  ) {}
  async canActivate(context: ExecutionContext) {
    const req = context.switchToHttp().getRequest<TeamRequest>();
    const raw = req.params?.workspaceId;
    if (raw === undefined) return true;
    if (!/^[1-9]\d{0,14}$/.test(raw)) throw new InvalidRequest();
    // Global guards run in no promised order: authenticate here too when the session guard has not yet.
    req.user ??= await this.authenticate.execute(sessionToken(req.headers.cookie));
    const declared = this.reflector.getAllAndOverride<Role | undefined>(minRoleKey, [
      context.getHandler(),
      context.getClass(),
    ]);
    const needed = declared ?? (req.method === 'GET' || req.method === 'HEAD' ? 'viewer' : 'editor');
    req.workspace = await this.authorize.execute(req.user.id, Number(raw), needed);
    return true;
  }
}
