/** What sending a round needs from the LINE account (the line module, through gateway/line-module.gateway.ts). */
export abstract class LineMessenger {
  /** Confirms the account can send; throws MessageNotSent otherwise. */
  abstract verify(): Promise<void>;
  /** LINE's message ID. MessageNotSent = not sent; any other error = outcome unknown. */
  abstract send(groupId: string, text: string): Promise<string>;
}
