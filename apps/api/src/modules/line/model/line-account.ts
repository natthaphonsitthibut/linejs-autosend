/** A LINE account (a bot account) of a team, which its rounds send from. */
export interface LineAccount {
  id: number;
  workspaceId: number;
  name: string;
  /** Who connected it (their phone scanned the QR) and when; null when not known or not connected. */
  connectedBy: { userId: number; email: string } | null;
  connectedAt: string | null;
}
/** A member who connects an account: recorded once LINE confirms the login. */
export interface Connector {
  userId: number;
  email: string;
}
/** A team member acting on an account. */
export interface AccountActor extends Connector {
  role: 'owner' | 'editor' | 'viewer';
}
/** The owner, or whoever connected the account, may end or replace its connection. */
export const handles = (actor: AccountActor, account: LineAccount) =>
  actor.role === 'owner' || account.connectedBy?.userId === actor.userId;
export const accountNameMax = 50;
/** The name of a team's n-th account when none is given. */
export const defaultAccountName = (n: number) => `บัญชี LINE ${n}`;
