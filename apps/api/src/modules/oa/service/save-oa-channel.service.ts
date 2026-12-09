import { Injectable } from '@nestjs/common';
import type { OaSettings } from '#modules/oa/dto/oa.request.js';
import type { OaChannelResponse } from '#modules/oa/dto/oa.response.js';
import { InvalidOaSettings, OaKeyMissing } from '#modules/oa/model/oa.errors.js';
import { toChannelView } from '#modules/oa/model/oa.js';
import { OaChannelStore } from '#modules/oa/port/oa-channel-store.port.js';
import { AppConfig } from '#shared/config/app-config.js';

/** The owner sets the team's OA: its secrets are stored sealed, so the server needs APP_SECRET_KEY. */
@Injectable()
export class SaveOaChannelService {
  constructor(
    private readonly channels: OaChannelStore,
    private readonly config: AppConfig,
  ) {}
  async execute(workspaceId: number, settings: OaSettings): Promise<OaChannelResponse> {
    if (!this.config.appSecretKey) throw new OaKeyMissing();
    const saved = await this.channels.save(workspaceId, {
      name: settings.name,
      channelSecret: settings.channelSecret ?? null,
      accessToken: settings.accessToken ?? null,
    });
    if (!saved) throw new InvalidOaSettings('กรุณาระบุ Channel secret ให้ถูกต้อง');
    return { channel: toChannelView(saved) };
  }
}
