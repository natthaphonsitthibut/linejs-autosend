/** owner: everything · editor: rounds and sends · viewer: reads only. */
export type Role = 'owner' | 'editor' | 'viewer';
/** The roles an invitation may give (a team gets an owner only by transfer). */
export type InvitedRole = Exclude<Role, 'owner'>;
const rank: Record<Role, number> = { viewer: 0, editor: 1, owner: 2 };
/** Whether `role` may do what needs `needed`. */
export const allows = (role: Role, needed: Role) => rank[role] >= rank[needed];

/** A team: its rounds, deliveries and acknowledgements belong to it. `deletedAt` set = in the 30-day bin. */
export interface Workspace {
  id: number;
  name: string;
  deletedAt: string | null;
}
/** A team as one person sees it: with their role. */
export type MyWorkspace = Workspace & { role: Role };
export interface Member {
  userId: number;
  email: string;
  role: Role;
}
export interface Invitation {
  id: number;
  workspaceId: number;
  email: string;
  role: InvitedRole;
  expiresAt: string;
}

/** How many teams a person may own and belong to, and how many people a team may hold (from the environment). */
export interface WorkspaceLimits {
  owned: number;
  joined: number;
  members: number;
}

export const nameMax = 80;
/** A deleted team can be restored for 30 days; the daily purge removes it after that. */
export const binLifetimeMs = 30 * 24 * 60 * 60 * 1000;
/** An invitation link works for 7 days. */
export const invitationLifetimeMs = 7 * 24 * 60 * 60 * 1000;
export const purgeAt = (deletedAt: string) => new Date(Date.parse(deletedAt) + binLifetimeMs).toISOString();
