import type { OaMessage } from '#modules/oa/model/oa.js';

/** An OA's side of LINE: the Messaging API (or the fake), called with that OA's access token. */
export abstract class OaMessenger {
  /** Answers one webhook event. Throws when LINE refuses (e.g. the reply token expired or was used). */
  abstract reply(accessToken: string, replyToken: string, messages: OaMessage[]): Promise<void>;
  /** The name a group member shows in LINE; null when LINE does not say. */
  abstract memberName(accessToken: string, groupId: string, userId: string): Promise<string | null>;
}
