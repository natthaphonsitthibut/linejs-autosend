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
export const accountNameMax = 80;
/** The name of a team's n-th account when none is given. */
export const defaultAccountName = (n: number) => `บัญชี LINE ${n}`;
