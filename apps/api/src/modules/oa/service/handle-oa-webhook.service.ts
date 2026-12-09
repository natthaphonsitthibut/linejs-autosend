import { Injectable, Logger } from '@nestjs/common';
import { groupPostback, groupText, webhookBody } from '#modules/oa/dto/oa.request.js';
import {
  acknowledgedTicket,
  acknowledgementReply,
  caseCard,
  caseNoticeTicket,
  keptName,
  type OaChannel,
  type OaMessage,
  signatureMatches,
} from '#modules/oa/model/oa.js';
import { OaDisabled, OaSignatureInvalid } from '#modules/oa/model/oa.errors.js';
import { AcknowledgementLog } from '#modules/oa/port/acknowledgement-log.port.js';
import { OaChannelStore } from '#modules/oa/port/oa-channel-store.port.js';
import { OaMessenger } from '#modules/oa/port/oa-messenger.port.js';
import { Clock } from '#shared/clock/clock.js';
import { ChangeFeed } from '#shared/events/change-feed.js';
import { InvalidRequest } from '#shared/errors/domain-error.js';

/**
 * A webhook from LINE for one team's OA: checks it is signed with that OA's channel secret, then answers a case
 * notice with the acknowledge card and records each press of the button (once per person per case, in that team)
 * with a confirmation. Without an access token nothing is replied (presses are still recorded).
 */
@Injectable()
export class HandleOaWebhookService {
  private readonly log = new Logger('OA');
  constructor(
    private readonly channels: OaChannelStore,
    private readonly oa: OaMessenger,
    private readonly acknowledgements: AcknowledgementLog,
    private readonly clock: Clock,
    private readonly events: ChangeFeed,
  ) {}

  async execute(
    channelId: number,
    rawBody: Buffer | undefined,
    signature: string | undefined,
  ): Promise<void> {
    const channel = await this.channels.live(channelId);
    if (!channel) throw new OaDisabled();
    if (!rawBody || !signatureMatches(channel.channelSecret, rawBody, signature))
      throw new OaSignatureInvalid();
    let body: unknown;
    try {
      body = JSON.parse(rawBody.toString('utf8'));
    } catch {
      throw new InvalidRequest();
    }
    const parsed = webhookBody.safeParse(body);
    if (!parsed.success) throw new InvalidRequest();
    for (const event of parsed.data.events) await this.handle(channel, event);
  }

  private async handle(channel: OaChannel, event: unknown) {
    const message = groupText.safeParse(event);
    if (message.success) {
      const ticket = caseNoticeTicket(message.data.message.text);
      if (ticket) await this.reply(channel, message.data.replyToken, caseCard(ticket));
      return;
    }
    const press = groupPostback.safeParse(event);
    if (!press.success) return;
    const ticket = acknowledgedTicket(press.data.postback.data);
    if (!ticket) return;
    const { groupId, userId } = press.data.source;
    const token = channel.accessToken;
    const name = token ? await this.oa.memberName(token, groupId, userId).catch(() => null) : null;
    const { ack, created } = await this.acknowledgements.acknowledge({
      workspaceId: channel.workspaceId,
      ticket,
      groupId,
      lineUserId: userId,
      displayName: keptName(name),
      at: this.clock.now().toISOString(),
    });
    if (created) this.events.emit('acknowledgements', channel.workspaceId);
    await this.reply(channel, press.data.replyToken, acknowledgementReply(ack, created));
  }

  /** A reply LINE refuses (expired or used token) is logged by kind only; what was recorded stays. */
  private async reply(channel: OaChannel, replyToken: string, message: OaMessage) {
    if (!channel.accessToken) return;
    try {
      await this.oa.reply(channel.accessToken, replyToken, [message]);
    } catch (error) {
      this.log.warn(`OA reply failed (${error instanceof Error ? error.name : 'unknown'})`);
    }
  }
}
