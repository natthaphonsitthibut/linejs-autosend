import { Body, Controller, Get, HttpCode, Post } from '@nestjs/common';
import { type PreviewRequest, previewRequestPipe } from '#modules/schedule/dto/message.request.js';
import { GetSettingsService } from '#modules/schedule/service/get-settings.service.js';
import { PreviewMessageService } from '#modules/schedule/service/preview-message.service.js';

/** The editor's helpers: the same for every team (they read and keep no team data). */
@Controller('api')
export class MessageController {
  constructor(
    private readonly getSettings: GetSettingsService,
    private readonly previewMessage: PreviewMessageService,
  ) {}
  @Get('settings') settings() {
    return this.getSettings.execute();
  }
  @HttpCode(200) @Post('preview') preview(@Body(previewRequestPipe) body: PreviewRequest) {
    return this.previewMessage.execute(body);
  }
}
