import type { DataSourceOptions } from 'typeorm';
import { UserEntity, UserSessionEntity } from '#modules/auth/model/user.entity.js';
import { LineAccountEntity } from '#modules/line/model/line-account.entity.js';
import { SessionEventEntity } from '#modules/line/model/session-event.entity.js';
import { OaChannelEntity } from '#modules/oa/model/oa-channel.entity.js';
import { AcknowledgementEntity } from '#modules/oa/model/acknowledgement.entity.js';
import { DeliveryEntity } from '#modules/schedule/model/delivery.entity.js';
import { ScheduleEntity, ScheduleTargetEntity } from '#modules/schedule/model/schedule.entity.js';
import {
  WorkspaceEntity,
  WorkspaceInvitationEntity,
  WorkspaceMemberEntity,
} from '#modules/workspace/model/workspace.entity.js';
import { CreateSchedules1796900000000 } from './migrations/1796900000000-create-schedules.js';
import { CreateSessionEvents1797000000000 } from './migrations/1797000000000-create-session-events.js';
import { AddDeliveryCheckedAt1797100000000 } from './migrations/1797100000000-add-delivery-checked-at.js';
import { CreateCaseAcknowledgements1797200000000 } from './migrations/1797200000000-create-case-acknowledgements.js';
import { AddScheduleKind1797300000000 } from './migrations/1797300000000-add-schedule-kind.js';
import { CreateUsers1797400000000 } from './migrations/1797400000000-create-users.js';
import { CreateWorkspaces1797500000000 } from './migrations/1797500000000-create-workspaces.js';
import { CreateLineAccounts1797600000000 } from './migrations/1797600000000-create-line-accounts.js';
import { CreateLoginAttempts1797700000000 } from './migrations/1797700000000-create-login-attempts.js';
import { AddLineAccountConnector1797800000000 } from './migrations/1797800000000-add-line-account-connector.js';
import { ShortenDisplayNames1797900000000 } from './migrations/1797900000000-shorten-display-names.js';

export const entities = [
  ScheduleEntity,
  ScheduleTargetEntity,
  DeliveryEntity,
  SessionEventEntity,
  AcknowledgementEntity,
  UserEntity,
  UserSessionEntity,
  WorkspaceEntity,
  WorkspaceMemberEntity,
  WorkspaceInvitationEntity,
  LineAccountEntity,
  OaChannelEntity,
];
export const migrations = [
  CreateSchedules1796900000000,
  CreateSessionEvents1797000000000,
  AddDeliveryCheckedAt1797100000000,
  CreateCaseAcknowledgements1797200000000,
  AddScheduleKind1797300000000,
  CreateUsers1797400000000,
  CreateWorkspaces1797500000000,
  CreateLineAccounts1797600000000,
  CreateLoginAttempts1797700000000,
  AddLineAccountConnector1797800000000,
  ShortenDisplayNames1797900000000,
];

/** Migrations run on start so the owner never has to type a command; synchronize stays off. */
export const databaseOptions = (url: string): DataSourceOptions => ({
  type: 'postgres',
  url,
  entities,
  migrations,
  migrationsRun: true,
  synchronize: false,
});
