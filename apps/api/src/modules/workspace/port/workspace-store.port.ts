import type {
  Invitation,
  InvitedRole,
  Member,
  MyWorkspace,
  Role,
  Workspace,
  WorkspaceLimits,
} from '#modules/workspace/model/workspace.js';

/** Why a change that is limited by counts was refused (counted and changed in one step, so two requests cannot both pass). */
export type LimitRefusal = 'owned' | 'joined' | 'members';
/** A member's place in a team, deleted teams included (the caller decides what a deleted team means). */
export interface Membership {
  workspace: Workspace;
  role: Role;
}
/** A pending invitation found by its link, with its team. */
export interface InvitationWithTeam {
  invitation: Invitation;
  workspace: Workspace;
}

/** Teams, their members and invitations. Counts that limit a change are checked inside the change itself. */
export abstract class WorkspaceStore {
  /**
   * Creates the team with `ownerId` as its owner, unless that person already owns or belongs to as many teams as
   * the limits allow (deleted teams do not count). The very first team adopts the data saved before teams existed.
   */
  abstract create(ownerId: number, name: string, limits: WorkspaceLimits): Promise<Workspace | LimitRefusal>;
  /** The person's teams, oldest first: live ones, and the deleted ones they own. */
  abstract listFor(userId: number): Promise<MyWorkspace[]>;
  abstract membership(workspaceId: number, userId: number): Promise<Membership | null>;
  abstract rename(workspaceId: number, name: string): Promise<Workspace>;
  abstract softDelete(workspaceId: number, at: Date): Promise<void>;
  /** Back from the bin when the owner may own one more live team; false when it is not in the bin. */
  abstract restore(
    workspaceId: number,
    ownerId: number,
    limits: WorkspaceLimits,
  ): Promise<boolean | LimitRefusal>;
  /** Removes for good every team deleted before `before`, with everything of it. Returns how many. */
  abstract purge(before: Date): Promise<number>;

  abstract members(workspaceId: number): Promise<Member[]>;
  /** False when the person is not a member. */
  abstract setRole(workspaceId: number, userId: number, role: InvitedRole): Promise<boolean>;
  abstract removeMember(workspaceId: number, userId: number): Promise<boolean>;
  /** `to` becomes the owner and `from` an editor, unless `to` already owns as many live teams as allowed. */
  abstract transfer(
    workspaceId: number,
    from: number,
    to: number,
    limits: WorkspaceLimits,
  ): Promise<true | LimitRefusal>;

  /**
   * A pending invitation (it replaces one for the same e-mail), unless members plus other pending invitations
   * already fill the team.
   */
  abstract invite(
    invitation: Omit<Invitation, 'id'> & { tokenHash: string; invitedBy: number },
    now: Date,
    limits: WorkspaceLimits,
  ): Promise<Invitation | LimitRefusal>;
  abstract pendingInvitations(workspaceId: number, now: Date): Promise<Invitation[]>;
  /** The pending, unexpired invitation behind a link, in a live team. */
  abstract invitationByToken(tokenHash: string, now: Date): Promise<InvitationWithTeam | null>;
  abstract revokeInvitation(workspaceId: number, invitationId: number): Promise<boolean>;
  /** Marks it accepted and adds the member, unless a limit is reached; null when it is no longer pending. */
  abstract accept(
    invitationId: number,
    userId: number,
    now: Date,
    limits: WorkspaceLimits,
  ): Promise<true | LimitRefusal | null>;
}
