import { Injectable } from '@nestjs/common';
import {
  BeforeSendError,
  LineAccountNotFound,
  SendUnconfirmed,
  SessionError,
} from '#modules/line/model/line.errors.js';
import { ResolveSenderService } from '#modules/line/service/resolve-sender.service.js';
import { SendLineMessageService } from '#modules/line/service/send-line-message.service.js';
import { VerifyLineSessionService } from '#modules/line/service/verify-line-session.service.js';
import { MessageNotSent, OutcomeUnknown } from '#modules/schedule/model/delivery.js';
import { LineMessenger } from '#modules/schedule/port/line-messenger.port.js';

/** In-process adapter to the line module's exported services: translation only, no rules. */
@Injectable()
export class LineModuleGateway extends LineMessenger {
  constructor(
    private readonly resolveSender: ResolveSenderService,
    private readonly verifySession: VerifyLineSessionService,
    private readonly sendMessage: SendLineMessageService,
  ) {
    super();
  }
  sender(workspaceId: number, chosen: number | null) {
    return this.resolveSender.execute(workspaceId, chosen);
  }
  async verify(workspaceId: number, accountId: number) {
    try {
      await this.verifySession.execute(workspaceId, accountId);
    } catch (error) {
      throw notSent(error);
    }
  }
  async send(workspaceId: number, accountId: number, groupId: string, text: string) {
    try {
      return await this.sendMessage.execute(workspaceId, accountId, groupId, text);
    } catch (error) {
      throw notSent(error);
    }
  }
}
/** "Not sent" stays "not sent" (an account removed meanwhile too), "unconfirmed" keeps its reason; else unknown. */
const notSent = (error: unknown): Error =>
  error instanceof BeforeSendError || error instanceof LineAccountNotFound
    ? new MessageNotSent(error instanceof SessionError && error.kind === 'network' ? 'network' : 'session')
    : error instanceof SendUnconfirmed
      ? new OutcomeUnknown(error.reason, error.detail)
      : error instanceof Error
        ? error
        : new Error('LINE failed');
