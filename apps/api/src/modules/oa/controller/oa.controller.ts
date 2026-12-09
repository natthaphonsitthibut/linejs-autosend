import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  HttpCode,
  Param,
  ParseIntPipe,
  Post,
  Put,
  type RawBodyRequest,
  Req,
} from '@nestjs/common';
import { type OaSettings, oaSettingsPipe } from '#modules/oa/dto/oa.request.js';
import { GetOaChannelService } from '#modules/oa/service/get-oa-channel.service.js';
import { HandleOaWebhookService } from '#modules/oa/service/handle-oa-webhook.service.js';
import { RemoveOaChannelService } from '#modules/oa/service/remove-oa-channel.service.js';
import { SaveOaChannelService } from '#modules/oa/service/save-oa-channel.service.js';
import { MinRole } from '#modules/workspace/controller/workspace.guard.js';
import { ListAcknowledgementsService } from '#modules/oa/service/list-acknowledgements.service.js';
import { ExternalRoute } from '#shared/http/local-only.guard.js';

@Controller('api')
export class OaController {
  constructor(
    private readonly handleWebhook: HandleOaWebhookService,
    private readonly listAcknowledgements: ListAcknowledgementsService,
    private readonly getChannel: GetOaChannelService,
    private readonly saveChannel: SaveOaChannelService,
    private readonly removeChannel: RemoveOaChannelService,
  ) {}
  /** LINE calls this from outside: the signature of this OA's channel, not the machine, proves who it is. */
  @ExternalRoute() @HttpCode(200) @Post('oa/:channelId/webhook') async webhook(
    @Param('channelId', ParseIntPipe) channelId: number,
    @Req() req: RawBodyRequest<{ rawBody?: Buffer }>,
    @Headers('x-line-signature') signature: string | undefined,
  ) {
    await this.handleWebhook.execute(channelId, req.rawBody, signature);
    return {};
  }
  @MinRole('owner') @Get('w/:workspaceId/oa') settings(@Param('workspaceId', ParseIntPipe) team: number) {
    return this.getChannel.execute(team);
  }
  @MinRole('owner') @Put('w/:workspaceId/oa') save(
    @Param('workspaceId', ParseIntPipe) team: number,
    @Body(oaSettingsPipe) body: OaSettings,
  ) {
    return this.saveChannel.execute(team, body);
  }
  @MinRole('owner') @HttpCode(204) @Delete('w/:workspaceId/oa') async remove(
    @Param('workspaceId', ParseIntPipe) team: number,
  ) {
    await this.removeChannel.execute(team);
  }
  @Get('w/:workspaceId/oa/acknowledgements') acknowledgements(
    @Param('workspaceId', ParseIntPipe) team: number,
  ) {
    return this.listAcknowledgements.execute(team);
  }
}
