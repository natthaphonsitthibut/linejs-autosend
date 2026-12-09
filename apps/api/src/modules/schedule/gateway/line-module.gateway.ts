import { Injectable } from '@nestjs/common';
import { BeforeSendError, SendUnconfirmed, SessionError } from '#modules/line/model/line.errors.js';
import { SendLineMessageService } from '#modules/line/service/send-line-message.service.js';
import { VerifyLineSessionService } from '#modules/line/service/verify-line-session.service.js';
import { MessageNotSent, OutcomeUnknown } from '#modules/schedule/model/delivery.js';
import { LineMessenger } from '#modules/schedule/port/line-messenger.port.js';

/** In-process adapter to the line module's exported services: translation only, no rules. */
@Injectable()
export class LineModuleGateway extends LineMessenger {
  constructor(
    private readonly verifySession: VerifyLineSessionService,
    private readonly sendMessage: SendLineMessageService,
  ) {
    super();
  }
  async verify() {
    try {
      await this.verifySession.execute();
    } catch (error) {
      throw notSent(error);
    }
  }
  async send(groupId: string, text: string) {
    try {
      return await this.sendMessage.execute(groupId, text);
    } catch (error) {
      throw notSent(error);
    }
  }
}
/** "Not sent" stays "not sent", "unconfirmed" keeps its reason; anything else is still outcome unknown. */
const notSent = (error: unknown): Error =>
  error instanceof BeforeSendError
    ? new MessageNotSent(error instanceof SessionError && error.kind === 'network' ? 'network' : 'session')
    : error instanceof SendUnconfirmed
      ? new OutcomeUnknown(error.reason, error.detail)
      : error instanceof Error
        ? error
        : new Error('LINE failed');
