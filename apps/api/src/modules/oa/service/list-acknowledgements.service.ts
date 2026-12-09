import { Injectable } from '@nestjs/common';
import type { AcknowledgementsResponse } from '#modules/oa/dto/oa.response.js';
import { AcknowledgementLog } from '#modules/oa/port/acknowledgement-log.port.js';

/** The latest 200 acknowledgements for the console, newest first, without the LINE user ID. */
@Injectable()
export class ListAcknowledgementsService {
  constructor(private readonly acknowledgements: AcknowledgementLog) {}
  async execute(): Promise<AcknowledgementsResponse> {
    return (await this.acknowledgements.recent(200)).map(({ id, ticket, groupId, displayName, at }) => ({
      id,
      ticket,
      groupId,
      displayName,
      at,
    }));
  }
}
