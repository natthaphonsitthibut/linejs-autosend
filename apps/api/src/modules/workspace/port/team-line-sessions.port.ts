/** The team's LINE logins (the line module, through gateway/line-module.gateway.ts). */
export abstract class TeamLineSessions {
  /** Logs every LINE account of the team out and deletes their session files. */
  abstract forget(workspaceId: number): Promise<void>;
}
