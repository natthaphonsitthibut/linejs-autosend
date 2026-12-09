import {
  JoinedLimitReached,
  MemberLimitReached,
  OwnedLimitReached,
} from '#modules/workspace/model/workspace.errors.js';
import type { LimitRefusal } from '#modules/workspace/port/workspace-store.port.js';
import type { TeamLimits } from '#shared/config/app-config.js';

/** The typed error for a change a limit refused. */
export const limitError = (refusal: LimitRefusal, limits: TeamLimits) =>
  refusal === 'owned'
    ? new OwnedLimitReached(limits.owned)
    : refusal === 'joined'
      ? new JoinedLimitReached(limits.joined)
      : new MemberLimitReached(limits.members);
