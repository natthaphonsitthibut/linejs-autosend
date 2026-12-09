import { Injectable, Logger } from '@nestjs/common';
import { groupPostback, groupText, webhookBody } from '#modules/oa/dto/oa.request.js';
import {
  acknowledgedTicket,
  acknowledgementReply,
  caseCard,
  caseNoticeTicket,
  keptName,
  type OaMessage,
  signatureMatches,
} from '#modules/oa/model/oa.js';
import { OaDisabled, OaSignatureInvalid } from '#modules/oa/model/oa.errors.js';
import { AcknowledgementLog } from '#modules/oa/port/acknowledgement-log.port.js';
import { OaMessenger } from '#modules/oa/port/oa-messenger.port.js';
import { Clock } from '#shared/clock/clock.js';
import { AppConfig } from '#shared/config/app-config.js';
import { ChangeFeed } from '#shared/events/change-feed.js';
import { InvalidRequest } from '#shared/errors/domain-error.js';

/**
 * A webhook from LINE for the OA: checks it is signed with the channel secret, then answers a case notice with the
 * acknowledge card and records each press of the button (once per person per case) with a confirmation.
 */
@Injectable()
export class HandleOaWebhookService {
  private readonly log = new Logger('OA');
  constructor(
    private readonly config: AppConfig,
    private readonly oa: OaMessenger,
    private readonly acknowledgements: AcknowledgementLog,
    private readonly clock: Clock,
    private readonly events: ChangeFeed,
  ) {}

  async execute(rawBody: Buffer | undefined, signature: string | undefined): Promise<void> {
    const secret = this.config.oaChannelSecret;
    if (!secret) throw new OaDisabled();
    if (!rawBody || !signatureMatches(secret, rawBody, signature)) throw new OaSignatureInvalid();
    let body: unknown;
    try {
      body = JSON.parse(rawBody.toString('utf8'));
    } catch {
      throw new InvalidRequest();
    }
    const parsed = webhookBody.safeParse(body);
    if (!parsed.success) throw new InvalidRequest();
    for (const event of parsed.data.events) await this.handle(event);
  }

  private async handle(event: unknown) {
    const message = groupText.safeParse(event);
    if (message.success) {
      const ticket = caseNoticeTicket(message.data.message.text);
      if (ticket) await this.reply(message.data.replyToken, caseCard(ticket));
      return;
    }
    const press = groupPostback.safeParse(event);
    if (!press.success) return;
    const ticket = acknowledgedTicket(press.data.postback.data);
    if (!ticket) return;
    const { groupId, userId } = press.data.source;
    const name = await this.oa.memberName(groupId, userId).catch(() => null);
    const { ack, created } = await this.acknowledgements.acknowledge({
      workspaceId: null,
      ticket,
      groupId,
      lineUserId: userId,
      displayName: keptName(name),
      at: this.clock.now().toISOString(),
    });
    if (created) this.events.emit('acknowledgements');
    await this.reply(press.data.replyToken, acknowledgementReply(ack, created));
  }

  /** A reply LINE refuses (expired or used token) is logged by kind only; what was recorded stays. */
  private async reply(replyToken: string, message: OaMessage) {
    try {
      await this.oa.reply(replyToken, [message]);
    } catch (error) {
      this.log.warn(`OA reply failed (${error instanceof Error ? error.name : 'unknown'})`);
    }
  }
}
