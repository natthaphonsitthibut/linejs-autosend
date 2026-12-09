import type { OaMessage } from '#modules/oa/model/oa.js';
import { OaMessenger } from '#modules/oa/port/oa-messenger.port.js';

/** The OA without LINE (tests, demos, LINE_FAKE=1): keeps what it replied and answers names from a map. */
export class FakeOaGateway extends OaMessenger {
  readonly replies: { replyToken: string; messages: OaMessage[] }[] = [];
  /** The access token each call carried, in order. */
  readonly tokens: string[] = [];
  readonly names = new Map<string, string>();
  replyError: Error | null = null;
  nameError: Error | null = null;

  reply(accessToken: string, replyToken: string, messages: OaMessage[]) {
    this.tokens.push(accessToken);
    if (this.replyError) return Promise.reject(this.replyError);
    this.replies.push({ replyToken, messages });
    return Promise.resolve();
  }
  memberName(accessToken: string, _groupId: string, userId: string) {
    this.tokens.push(accessToken);
    if (this.nameError) return Promise.reject(this.nameError);
    return Promise.resolve(this.names.get(userId) ?? null);
  }
}
