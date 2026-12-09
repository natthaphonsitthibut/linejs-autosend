import { AuthRequired } from '#modules/auth/model/auth.errors.js';
import type { TeamRequest } from './workspace.guard.js';

/** The signed-in user the guards put on the request (every route here is behind them). */
export function userOf(req: TeamRequest) {
  if (!req.user) throw new AuthRequired();
  return req.user;
}
/** The caller's place in the team of the route, set by the workspace guard. */
export function memberOf(req: TeamRequest) {
  if (!req.user || !req.workspace) throw new AuthRequired();
  return { userId: req.user.id, role: req.workspace.role };
}
