import { Injectable } from '@nestjs/common';
import type { OaChannelResponse } from '#modules/oa/dto/oa.response.js';
import { toChannelView } from '#modules/oa/model/oa.js';
import { OaChannelStore } from '#modules/oa/port/oa-channel-store.port.js';

/** The team's OA for its owner: name, webhook path and whether replies can go out (no secret, no token). */
@Injectable()
export class GetOaChannelService {
  constructor(private readonly channels: OaChannelStore) {}
  async execute(workspaceId: number): Promise<OaChannelResponse> {
    const channel = await this.channels.forTeam(workspaceId);
    return { channel: channel ? toChannelView(channel) : null };
  }
}
