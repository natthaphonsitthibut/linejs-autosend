import type { LineAccount } from '#modules/line/model/line-account.js';

/** The teams' LINE accounts. */
export abstract class LineAccountStore {
  /** A new account, unless the team already has `limit` (counted in the same step). Unnamed: "บัญชี LINE <n>". */
  abstract create(workspaceId: number, name: string | null, limit: number): Promise<LineAccount | 'limit'>;
  /** The team's accounts, oldest first. */
  abstract list(workspaceId: number): Promise<LineAccount[]>;
  abstract get(workspaceId: number, id: number): Promise<LineAccount | null>;
  /** Every account of every team not in the bin, for the session checks. */
  abstract live(): Promise<LineAccount[]>;
  /** The first account of the oldest live team: it inherits the session saved before accounts belonged to teams. */
  abstract oldest(): Promise<LineAccount | null>;
  abstract rename(workspaceId: number, id: number, name: string): Promise<LineAccount | null>;
  /** Records who connected the account and when, or forgets it (`null`). */
  abstract setConnector(
    workspaceId: number,
    id: number,
    connector: { userId: number; email: string; at: string } | null,
  ): Promise<void>;
  /** 'in-use' when a round still sends from it; false when there is no such account. */
  abstract remove(workspaceId: number, id: number): Promise<boolean | 'in-use'>;
}
