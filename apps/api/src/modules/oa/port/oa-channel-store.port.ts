import type { OaChannel } from '#modules/oa/model/oa.js';

/** Each team's one LINE OA, its secrets kept sealed. */
export abstract class OaChannelStore {
  /** Creates or replaces the team's OA; a null secret or token keeps the stored one. */
  abstract save(
    workspaceId: number,
    settings: { name: string; channelSecret: string | null; accessToken: string | null },
  ): Promise<OaChannel | null>;
  abstract forTeam(workspaceId: number): Promise<OaChannel | null>;
  /** The OA behind a webhook URL, when its team is not in the bin. */
  abstract live(channelId: number): Promise<OaChannel | null>;
  abstract remove(workspaceId: number): Promise<boolean>;
}
