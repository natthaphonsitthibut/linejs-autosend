import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { DataSource } from 'typeorm';
import { AuthModule } from '#modules/auth/auth.module.js';
import { LineModule } from '#modules/line/line.module.js';
import { Clock, SystemClock } from '#shared/clock/clock.js';
import { ChangeFeedModule } from '#shared/events/change-feed.module.js';
import { InvitationController } from './controller/invitation.controller.js';
import { MemberController } from './controller/member.controller.js';
import { WorkspaceController } from './controller/workspace.controller.js';
import { WorkspaceGuard } from './controller/workspace.guard.js';
import { LineSessionsGateway } from './gateway/line-sessions.gateway.js';
import { TeamLineSessions } from './port/team-line-sessions.port.js';
import { WorkspaceStore } from './port/workspace-store.port.js';
import { TypeOrmWorkspaceStore } from './repository/typeorm-workspace-store.repository.js';
import { AcceptInvitationService } from './service/accept-invitation.service.js';
import { AuthorizeWorkspaceService } from './service/authorize-workspace.service.js';
import { ChangeMemberRoleService } from './service/change-member-role.service.js';
import { CreateWorkspaceService } from './service/create-workspace.service.js';
import { DeleteWorkspaceService } from './service/delete-workspace.service.js';
import { GetInvitationService } from './service/get-invitation.service.js';
import { GetWorkspaceService } from './service/get-workspace.service.js';
import { InviteMemberService } from './service/invite-member.service.js';
import { ListInvitationsService } from './service/list-invitations.service.js';
import { ListMembersService } from './service/list-members.service.js';
import { ListWorkspacesService } from './service/list-workspaces.service.js';
import { PurgeDeletedWorkspacesService } from './service/purge-deleted-workspaces.service.js';
import { RemoveMemberService } from './service/remove-member.service.js';
import { RenameWorkspaceService } from './service/rename-workspace.service.js';
import { RestoreWorkspaceService } from './service/restore-workspace.service.js';
import { RevokeInvitationService } from './service/revoke-invitation.service.js';
import { TransferWorkspaceService } from './service/transfer-workspace.service.js';

/** Teams: members and their roles, invitations, transfer, the 30-day bin; the guard on every /api/w/:id route. */
@Module({
  imports: [AuthModule, LineModule, ChangeFeedModule],
  controllers: [WorkspaceController, MemberController, InvitationController],
  providers: [
    {
      provide: WorkspaceStore,
      useFactory: (db: DataSource) => new TypeOrmWorkspaceStore(db),
      inject: [DataSource],
    },
    { provide: Clock, useClass: SystemClock },
    { provide: TeamLineSessions, useClass: LineSessionsGateway },
    { provide: APP_GUARD, useClass: WorkspaceGuard },
    AuthorizeWorkspaceService,
    CreateWorkspaceService,
    ListWorkspacesService,
    GetWorkspaceService,
    RenameWorkspaceService,
    DeleteWorkspaceService,
    RestoreWorkspaceService,
    PurgeDeletedWorkspacesService,
    ListMembersService,
    ChangeMemberRoleService,
    RemoveMemberService,
    TransferWorkspaceService,
    InviteMemberService,
    ListInvitationsService,
    RevokeInvitationService,
    GetInvitationService,
    AcceptInvitationService,
  ],
})
export class WorkspaceModule {}
