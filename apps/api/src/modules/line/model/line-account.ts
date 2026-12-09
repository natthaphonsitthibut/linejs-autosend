/** A LINE account (a bot account) of a team, which its rounds send from. */
export interface LineAccount {
  id: number;
  workspaceId: number;
  name: string;
}
export const accountNameMax = 80;
/** The name of a team's n-th account when none is given. */
export const defaultAccountName = (n: number) => `บัญชี LINE ${n}`;
