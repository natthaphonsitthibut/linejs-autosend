import type { UserStore } from '#modules/auth/port/user-store.port.js';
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
  type InvitationWithTeam,
  type LimitRefusal,
  type Membership,
  WorkspaceStore,
} from '#modules/workspace/port/workspace-store.port.js';

interface Row extends Workspace {
  createdAt: number;
}
interface MemberRow {
  workspaceId: number;
  userId: number;
  role: Role;
}
interface InvitationRow extends Invitation {
  tokenHash: string;
  acceptedAt: string | null;
}

/** Teams in memory, over the in-memory accounts (for e-mails): same behaviour as the PostgreSQL store. */
export class InMemoryWorkspaceStore extends WorkspaceStore {
  private teams: Row[] = [];
  private people: MemberRow[] = [];
  private invitations: InvitationRow[] = [];
  private nextTeam = 1;
  private nextInvitation = 1;
  constructor(private readonly users: UserStore) {
    super();
  }

  private live(workspaceId: number) {
    return this.teams.some((t) => t.id === workspaceId && !t.deletedAt);
  }
  private refusal(userId: number, limits: WorkspaceLimits, owning: boolean): LimitRefusal | null {
    const mine = this.people.filter((m) => m.userId === userId && this.live(m.workspaceId));
    if (owning && mine.filter((m) => m.role === 'owner').length >= limits.owned) return 'owned';
    if (mine.length >= limits.joined) return 'joined';
    return null;
  }
  private team(id: number): Workspace {
    const t = this.teams.find((x) => x.id === id);
    if (!t) throw new Error(`team ${id} missing`);
    return { id: t.id, name: t.name, deletedAt: t.deletedAt };
  }

  create(ownerId: number, name: string, limits: WorkspaceLimits) {
    const refused = this.refusal(ownerId, limits, true);
    if (refused) return Promise.resolve(refused);
    const row = { id: this.nextTeam++, name, deletedAt: null, createdAt: Date.now() };
    this.teams.push(row);
    this.people.push({ workspaceId: row.id, userId: ownerId, role: 'owner' });
    return Promise.resolve(this.team(row.id));
  }
  listFor(userId: number) {
    const mine: MyWorkspace[] = this.people
      .filter((m) => m.userId === userId)
      .map((m) => ({ ...this.team(m.workspaceId), role: m.role }))
      .filter((w) => !w.deletedAt || w.role === 'owner')
      .sort((a, b) => a.id - b.id);
    return Promise.resolve(mine);
  }
  membership(workspaceId: number, userId: number) {
    const m = this.people.find((x) => x.workspaceId === workspaceId && x.userId === userId);
    const found: Membership | null = m ? { workspace: this.team(workspaceId), role: m.role } : null;
    return Promise.resolve(found);
  }
  rename(workspaceId: number, name: string) {
    const t = this.teams.find((x) => x.id === workspaceId);
    if (t) t.name = name;
    return Promise.resolve(this.team(workspaceId));
  }
  softDelete(workspaceId: number, at: Date) {
    const t = this.teams.find((x) => x.id === workspaceId);
    if (t) t.deletedAt = at.toISOString();
    return Promise.resolve();
  }
  restore(workspaceId: number, ownerId: number, limits: WorkspaceLimits) {
    const t = this.teams.find((x) => x.id === workspaceId);
    if (!t?.deletedAt) return Promise.resolve(false);
    const refused = this.refusal(ownerId, limits, true);
    if (refused) return Promise.resolve(refused);
    t.deletedAt = null;
    return Promise.resolve(true);
  }
  purge(before: Date) {
    const gone = new Set(
      this.teams.filter((t) => t.deletedAt && Date.parse(t.deletedAt) < before.getTime()).map((t) => t.id),
    );
    this.teams = this.teams.filter((t) => !gone.has(t.id));
    this.people = this.people.filter((m) => !gone.has(m.workspaceId));
    this.invitations = this.invitations.filter((i) => !gone.has(i.workspaceId));
    return Promise.resolve(gone.size);
  }

  async members(workspaceId: number) {
    const rows = this.people.filter((m) => m.workspaceId === workspaceId);
    const out: Member[] = [];
    for (const m of rows) {
      const user = await this.users.byId(m.userId);
      out.push({ userId: m.userId, email: user?.email ?? '', role: m.role });
    }
    return out;
  }
  setRole(workspaceId: number, userId: number, role: InvitedRole) {
    const m = this.people.find((x) => x.workspaceId === workspaceId && x.userId === userId);
    if (m) m.role = role;
    return Promise.resolve(!!m);
  }
  removeMember(workspaceId: number, userId: number) {
    const before = this.people.length;
    this.people = this.people.filter((m) => !(m.workspaceId === workspaceId && m.userId === userId));
    return Promise.resolve(this.people.length < before);
  }
  transfer(workspaceId: number, from: number, to: number, limits: WorkspaceLimits) {
    const owned = this.people.filter(
      (m) => m.userId === to && m.role === 'owner' && this.live(m.workspaceId),
    ).length;
    if (owned >= limits.owned) return Promise.resolve<true | LimitRefusal>('owned');
    for (const m of this.people.filter((x) => x.workspaceId === workspaceId)) {
      if (m.userId === from) m.role = 'editor';
      if (m.userId === to) m.role = 'owner';
    }
    return Promise.resolve<true | LimitRefusal>(true);
  }

  private pending(workspaceId: number, now: Date) {
    return this.invitations.filter(
      (i) => i.workspaceId === workspaceId && !i.acceptedAt && Date.parse(i.expiresAt) > now.getTime(),
    );
  }
  invite(
    invitation: Omit<Invitation, 'id'> & { tokenHash: string; invitedBy: number },
    now: Date,
    limits: WorkspaceLimits,
  ) {
    const others = this.pending(invitation.workspaceId, now).filter((i) => i.email !== invitation.email);
    const members = this.people.filter((m) => m.workspaceId === invitation.workspaceId).length;
    if (members + others.length >= limits.members)
      return Promise.resolve<Invitation | LimitRefusal>('members');
    this.invitations = this.invitations.filter(
      (i) => !(i.workspaceId === invitation.workspaceId && i.email === invitation.email && !i.acceptedAt),
    );
    const { tokenHash, workspaceId, email, role, expiresAt } = invitation;
    const row = {
      id: this.nextInvitation++,
      workspaceId,
      email,
      role,
      expiresAt,
      tokenHash,
      acceptedAt: null,
    };
    this.invitations.push(row);
    return Promise.resolve<Invitation | LimitRefusal>(view(row));
  }
  pendingInvitations(workspaceId: number, now: Date) {
    return Promise.resolve(this.pending(workspaceId, now).map(view));
  }
  invitationByToken(tokenHash: string, now: Date) {
    const row = this.invitations.find((i) => i.tokenHash === tokenHash);
    const found: InvitationWithTeam | null =
      row && !row.acceptedAt && Date.parse(row.expiresAt) > now.getTime() && this.live(row.workspaceId)
        ? { invitation: view(row), workspace: this.team(row.workspaceId) }
        : null;
    return Promise.resolve(found);
  }
  revokeInvitation(workspaceId: number, invitationId: number) {
    const before = this.invitations.length;
    this.invitations = this.invitations.filter(
      (i) => !(i.id === invitationId && i.workspaceId === workspaceId && !i.acceptedAt),
    );
    return Promise.resolve(this.invitations.length < before);
  }
  accept(invitationId: number, userId: number, now: Date, limits: WorkspaceLimits) {
    const row = this.invitations.find((i) => i.id === invitationId);
    if (!row || row.acceptedAt || Date.parse(row.expiresAt) <= now.getTime() || !this.live(row.workspaceId))
      return Promise.resolve(null);
    const members = this.people.filter((m) => m.workspaceId === row.workspaceId).length;
    if (members >= limits.members) return Promise.resolve<true | LimitRefusal>('members');
    const refused = this.refusal(userId, limits, false);
    if (refused) return Promise.resolve<true | LimitRefusal>(refused);
    row.acceptedAt = now.toISOString();
    this.people.push({ workspaceId: row.workspaceId, userId, role: row.role });
    return Promise.resolve<true | LimitRefusal>(true);
  }
}
const view = ({ id, workspaceId, email, role, expiresAt }: InvitationRow): Invitation => ({
  id,
  workspaceId,
  email,
  role,
  expiresAt,
});
