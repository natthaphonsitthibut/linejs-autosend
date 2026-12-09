import { Injectable } from '@nestjs/common';
import { OaDisabled } from '#modules/oa/model/oa.errors.js';
import { OaChannelStore } from '#modules/oa/port/oa-channel-store.port.js';

/** The owner removes the team's OA: its webhook stops at once (acknowledgements stay). */
@Injectable()
export class RemoveOaChannelService {
  constructor(private readonly channels: OaChannelStore) {}
  async execute(workspaceId: number) {
    if (!(await this.channels.remove(workspaceId))) throw new OaDisabled();
  }
}
