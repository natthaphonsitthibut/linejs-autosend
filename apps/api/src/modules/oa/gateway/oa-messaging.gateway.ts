import { OaRequestFailed } from '#modules/oa/model/oa.errors.js';
import type { OaMessage } from '#modules/oa/model/oa.js';
import { OaMessenger } from '#modules/oa/port/oa-messenger.port.js';

export type Fetch = (url: string, init: RequestInit) => Promise<Response>;
const api = 'https://api.line.me/v2/bot';

/** An OA's LINE Messaging API over HTTPS (reply is free: it does not use the push quota). Each call has a deadline. */
export class OaMessagingGateway extends OaMessenger {
  constructor(
    private readonly fetchLine: Fetch = fetch,
    private readonly timeoutMs = 10_000,
  ) {
    super();
  }

  private call(accessToken: string, path: string, init: RequestInit = {}) {
    return this.fetchLine(api + path, {
      ...init,
      headers: { authorization: `Bearer ${accessToken}`, 'content-type': 'application/json' },
      signal: AbortSignal.timeout(this.timeoutMs),
    });
  }

  async reply(accessToken: string, replyToken: string, messages: OaMessage[]) {
    const res = await this.call(accessToken, '/message/reply', {
      method: 'POST',
      body: JSON.stringify({ replyToken, messages }),
    });
    if (!res.ok) throw new OaRequestFailed(res.status);
  }

  async memberName(accessToken: string, groupId: string, userId: string) {
    const res = await this.call(
      accessToken,
      `/group/${encodeURIComponent(groupId)}/member/${encodeURIComponent(userId)}`,
    );
    if (!res.ok) throw new OaRequestFailed(res.status);
    // Only the display name is read; the picture URL and anything else LINE sends is dropped here.
    const body = (await res.json()) as { displayName?: unknown };
    return typeof body.displayName === 'string' ? body.displayName : null;
  }
}
