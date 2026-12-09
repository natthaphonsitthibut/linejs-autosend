import { Controller, Get, Headers, HttpCode, Post, type RawBodyRequest, Req } from '@nestjs/common';
import { HandleOaWebhookService } from '#modules/oa/service/handle-oa-webhook.service.js';
import { ListAcknowledgementsService } from '#modules/oa/service/list-acknowledgements.service.js';
import { ExternalRoute } from '#shared/http/local-only.guard.js';

@Controller('api/oa')
export class OaController {
  constructor(
    private readonly handleWebhook: HandleOaWebhookService,
    private readonly listAcknowledgements: ListAcknowledgementsService,
  ) {}
  /** LINE calls this from outside: the signature, not the machine, proves who it is. */
  @ExternalRoute() @HttpCode(200) @Post('webhook') async webhook(
    @Req() req: RawBodyRequest<{ rawBody?: Buffer }>,
    @Headers('x-line-signature') signature: string | undefined,
  ) {
    await this.handleWebhook.execute(req.rawBody, signature);
    return {};
  }
  @Get('acknowledgements') acknowledgements() {
    return this.listAcknowledgements.execute();
  }
}
