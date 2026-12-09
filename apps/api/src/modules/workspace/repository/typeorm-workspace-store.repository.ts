import type { DataSource, EntityManager } from 'typeorm';
import type {
  Invitation,
  InvitedRole,
  Member,
  MyWorkspace,
  Role,
  Workspace,
  WorkspaceLimits,
} from '#modules/workspace/model/workspace.js';
import {
  WorkspaceEntity,
  WorkspaceInvitationEntity,
  WorkspaceMemberEntity,
} from '#modules/workspace/model/workspace.entity.js';
import {
  type InvitationWithTeam,
  type LimitRefusal,
  type Membership,
  WorkspaceStore,
} from '#modules/workspace/port/workspace-store.port.js';

interface TeamRow {
  id: string;
  name: string;
  deleted_at: Date | null;
}
const toWorkspace = (r: TeamRow): Workspace => ({
  id: Number(r.id),
  name: r.name,
  deletedAt: r.deleted_at?.toISOString() ?? null,
});
const toInvitation = (r: WorkspaceInvitationEntity): Invitation => ({
  id: Number(r.id),
  workspaceId: Number(r.workspaceId),
  email: r.email,
  role: r.role,
  expiresAt: r.expiresAt.toISOString(),
});
/** Tables that belong to a team and existed before teams did. */
const teamData = ['schedules', 'deliveries', 'case_acknowledgements'];

/**
 * Teams in PostgreSQL. A change limited by counts locks the row it counts under (the person, or the team) with
 * SELECT … FOR UPDATE, counts, and changes in the same transaction: two racing requests cannot both pass a limit.
 */
export class TypeOrmWorkspaceStore extends WorkspaceStore {
  constructor(private readonly db: DataSource) {
    super();
  }

  /** How many live teams the person owns and belongs to (call with the person's row locked). */
  private async counts(m: EntityManager, userId: number) {
    const [row] = await m.query<{ owned: number; joined: number }[]>(
      `SELECT count(*) FILTER (WHERE wm.role = 'owner')::int AS owned, count(*)::int AS joined
         FROM workspace_members wm JOIN workspaces w ON w.id = wm.workspace_id
        WHERE wm.user_id = $1 AND w.deleted_at IS NULL`,
      [userId],
    );
    return row ?? { owned: 0, joined: 0 };
  }
  private lockUser(m: EntityManager, userId: number) {
    return m.query('SELECT id FROM users WHERE id = $1 FOR UPDATE', [userId]);
  }
  private lockTeam(m: EntityManager, workspaceId: number) {
    return m.query('SELECT id FROM workspaces WHERE id = $1 FOR UPDATE', [workspaceId]);
  }
  private async memberCount(m: EntityManager, workspaceId: number) {
    const [row] = await m.query<{ n: number }[]>(
      'SELECT count(*)::int AS n FROM workspace_members WHERE workspace_id = $1',
      [workspaceId],
    );
    return row?.n ?? 0;
  }

  create(ownerId: number, name: string, limits: WorkspaceLimits) {
    return this.db.transaction(async (m): Promise<Workspace | LimitRefusal> => {
      await this.lockUser(m, ownerId);
      const { owned, joined } = await this.counts(m, ownerId);
      if (owned >= limits.owned) return 'owned';
      if (joined >= limits.joined) return 'joined';
      const [team] = await m.query<TeamRow[]>(
        'INSERT INTO workspaces (name) VALUES ($1) RETURNING id, name, deleted_at',
        [name],
      );
      if (!team) throw new Error('team not created');
      await m.insert(WorkspaceMemberEntity, { workspaceId: team.id, userId: String(ownerId), role: 'owner' });
      const [others] = await m.query<{ n: number }[]>(
        'SELECT count(*)::int AS n FROM workspaces WHERE id <> $1',
        [team.id],
      );
      if (others?.n === 0)
        for (const table of teamData)
          await m.query(`UPDATE ${table} SET workspace_id = $1 WHERE workspace_id IS NULL`, [team.id]);
      return toWorkspace(team);
    });
  }
  async listFor(userId: number) {
    const rows = await this.db.query<(TeamRow & { role: Role })[]>(
      `SELECT w.id, w.name, w.deleted_at, wm.role
         FROM workspace_members wm JOIN workspaces w ON w.id = wm.workspace_id
        WHERE wm.user_id = $1 AND (w.deleted_at IS NULL OR wm.role = 'owner')
        ORDER BY w.id`,
      [userId],
    );
    return rows.map((r): MyWorkspace => ({ ...toWorkspace(r), role: r.role }));
  }
  async membership(workspaceId: number, userId: number) {
    const [row] = await this.db.query<(TeamRow & { role: Role })[]>(
      `SELECT w.id, w.name, w.deleted_at, wm.role
         FROM workspace_members wm JOIN workspaces w ON w.id = wm.workspace_id
        WHERE wm.workspace_id = $1 AND wm.user_id = $2`,
      [workspaceId, userId],
    );
    return row ? ({ workspace: toWorkspace(row), role: row.role } satisfies Membership) : null;
  }
  async rename(workspaceId: number, name: string) {
    // An UPDATE … RETURNING through query() gives [rows, count].
    const [rows] = await this.db.query<[TeamRow[], number]>(
      'UPDATE workspaces SET name = $2 WHERE id = $1 RETURNING id, name, deleted_at',
      [workspaceId, name],
    );
    const row = rows[0];
    if (!row) throw new Error(`team ${workspaceId} missing`);
    return toWorkspace(row);
  }
  async softDelete(workspaceId: number, at: Date) {
    await this.db.getRepository(WorkspaceEntity).update({ id: String(workspaceId) }, { deletedAt: at });
  }
  restore(workspaceId: number, ownerId: number, limits: WorkspaceLimits) {
    return this.db.transaction(async (m): Promise<boolean | LimitRefusal> => {
      await this.lockUser(m, ownerId);
      const [team] = await m.query<{ id: string }[]>(
        'SELECT id FROM workspaces WHERE id = $1 AND deleted_at IS NOT NULL FOR UPDATE',
        [workspaceId],
      );
      if (!team) return false;
      const { owned, joined } = await this.counts(m, ownerId);
      if (owned >= limits.owned) return 'owned';
      if (joined >= limits.joined) return 'joined';
      await m.update(WorkspaceEntity, { id: String(workspaceId) }, { deletedAt: null });
      return true;
    });
  }
  async purge(before: Date) {
    const result = await this.db
      .createQueryBuilder()
      .delete()
      .from(WorkspaceEntity)
      .where('deleted_at < :before', { before })
      .execute();
    return result.affected ?? 0;
  }

  async members(workspaceId: number) {
    const rows = await this.db.query<{ user_id: string; email: string; role: Role }[]>(
      `SELECT wm.user_id, u.email, wm.role
         FROM workspace_members wm JOIN users u ON u.id = wm.user_id
        WHERE wm.workspace_id = $1
        ORDER BY wm.created_at, wm.user_id`,
      [workspaceId],
    );
    return rows.map((r): Member => ({ userId: Number(r.user_id), email: r.email, role: r.role }));
  }
  async setRole(workspaceId: number, userId: number, role: InvitedRole) {
    const result = await this.db
      .getRepository(WorkspaceMemberEntity)
      .update({ workspaceId: String(workspaceId), userId: String(userId) }, { role });
    return result.affected === 1;
  }
  async removeMember(workspaceId: number, userId: number) {
    const result = await this.db
      .getRepository(WorkspaceMemberEntity)
      .delete({ workspaceId: String(workspaceId), userId: String(userId) });
    return result.affected === 1;
  }
  transfer(workspaceId: number, from: number, to: number, limits: WorkspaceLimits) {
    return this.db.transaction(async (m): Promise<true | LimitRefusal> => {
      await this.lockTeam(m, workspaceId);
      await this.lockUser(m, to);
      if ((await this.counts(m, to)).owned >= limits.owned) return 'owned';
      // The old owner steps down first: the partial unique index allows one owner per team at any moment.
      await m.update(
        WorkspaceMemberEntity,
        { workspaceId: String(workspaceId), userId: String(from) },
        { role: 'editor' },
      );
      await m.update(
        WorkspaceMemberEntity,
        { workspaceId: String(workspaceId), userId: String(to) },
        { role: 'owner' },
      );
      return true;
    });
  }

  invite(
    invitation: Omit<Invitation, 'id'> & { tokenHash: string; invitedBy: number },
    now: Date,
    limits: WorkspaceLimits,
  ) {
    return this.db.transaction(async (m): Promise<Invitation | LimitRefusal> => {
      const workspaceId = invitation.workspaceId;
      await this.lockTeam(m, workspaceId);
      const [{ n: others } = { n: 0 }] = await m.query<{ n: number }[]>(
        `SELECT count(*)::int AS n FROM workspace_invitations
          WHERE workspace_id = $1 AND accepted_at IS NULL AND expires_at > $2 AND email <> $3`,
        [workspaceId, now, invitation.email],
      );
      if ((await this.memberCount(m, workspaceId)) + others >= limits.members) return 'members';
      // A new invitation for the same e-mail replaces the old one (its link stops working).
      await m.query(
        'DELETE FROM workspace_invitations WHERE workspace_id = $1 AND email = $2 AND accepted_at IS NULL',
        [workspaceId, invitation.email],
      );
      const row = m.create(WorkspaceInvitationEntity, {
        workspaceId: String(workspaceId),
        email: invitation.email,
        role: invitation.role,
        tokenHash: invitation.tokenHash,
        invitedBy: String(invitation.invitedBy),
        expiresAt: new Date(invitation.expiresAt),
        acceptedAt: null,
      });
      return toInvitation(await m.save(row));
    });
  }
  async pendingInvitations(workspaceId: number, now: Date) {
    const rows = await this.db
      .getRepository(WorkspaceInvitationEntity)
      .createQueryBuilder('i')
      .where('i.workspace_id = :workspaceId AND i.accepted_at IS NULL AND i.expires_at > :now', {
        workspaceId,
        now,
      })
      .orderBy('i.id')
      .getMany();
    return rows.map(toInvitation);
  }
  async invitationByToken(tokenHash: string, now: Date) {
    const row = await this.db
      .getRepository(WorkspaceInvitationEntity)
      .createQueryBuilder('i')
      .where('i.token_hash = :tokenHash AND i.accepted_at IS NULL AND i.expires_at > :now', {
        tokenHash,
        now,
      })
      .getOne();
    if (!row) return null;
    const team = await this.db.getRepository(WorkspaceEntity).findOneBy({ id: row.workspaceId });
    if (!team || team.deletedAt) return null;
    const found: InvitationWithTeam = {
      invitation: toInvitation(row),
      workspace: { id: Number(team.id), name: team.name, deletedAt: null },
    };
    return found;
  }
  async revokeInvitation(workspaceId: number, invitationId: number) {
    const result = await this.db
      .createQueryBuilder()
      .delete()
      .from(WorkspaceInvitationEntity)
      .where('id = :invitationId AND workspace_id = :workspaceId AND accepted_at IS NULL', {
        invitationId,
        workspaceId,
      })
      .execute();
    return result.affected === 1;
  }
  accept(invitationId: number, userId: number, now: Date, limits: WorkspaceLimits) {
    return this.db.transaction(async (m): Promise<true | LimitRefusal | null> => {
      const [row] = await m.query<{ workspace_id: string; role: InvitedRole }[]>(
        `SELECT i.workspace_id, i.role FROM workspace_invitations i JOIN workspaces w ON w.id = i.workspace_id
          WHERE i.id = $1 AND i.accepted_at IS NULL AND i.expires_at > $2 AND w.deleted_at IS NULL
          FOR UPDATE OF i, w`,
        [invitationId, now],
      );
      if (!row) return null;
      await this.lockUser(m, userId);
      if ((await this.memberCount(m, Number(row.workspace_id))) >= limits.members) return 'members';
      if ((await this.counts(m, userId)).joined >= limits.joined) return 'joined';
      await m.update(WorkspaceInvitationEntity, { id: String(invitationId) }, { acceptedAt: now });
      await m.insert(WorkspaceMemberEntity, {
        workspaceId: row.workspace_id,
        userId: String(userId),
        role: row.role,
      });
      return true;
    });
  }
}
