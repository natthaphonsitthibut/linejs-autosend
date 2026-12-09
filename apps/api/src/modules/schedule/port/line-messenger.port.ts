/** What sending a round needs from the team's LINE accounts (the line module, through gateway/line-module.gateway.ts). */
export abstract class LineMessenger {
  /** The account a round sends from: the chosen one if it is the team's, else (no choice) the team's first; null if none. */
  abstract sender(workspaceId: number, chosen: number | null): Promise<number | null>;
  /** Confirms the account can send; throws MessageNotSent otherwise. */
  abstract verify(workspaceId: number, accountId: number): Promise<void>;
  /** LINE's message ID. MessageNotSent = not sent; any other error = outcome unknown. */
  abstract send(workspaceId: number, accountId: number, groupId: string, text: string): Promise<string>;
}
