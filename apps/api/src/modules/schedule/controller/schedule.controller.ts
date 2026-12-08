import { Body, Controller, Delete, Get, HttpCode, Param, ParseIntPipe, Post, Put } from '@nestjs/common';
import {
  type PreviewRequest,
  previewRequestPipe,
  type TestSendRequest,
  testSendRequestPipe,
} from '#modules/schedule/dto/message.request.js';
import { type ScheduleRequest, scheduleRequestPipe } from '#modules/schedule/dto/schedule.request.js';
import { CreateScheduleService } from '#modules/schedule/service/create-schedule.service.js';
import { DeleteScheduleService } from '#modules/schedule/service/delete-schedule.service.js';
import { GetSettingsService } from '#modules/schedule/service/get-settings.service.js';
import { ListSchedulesService } from '#modules/schedule/service/list-schedules.service.js';
import { PreviewMessageService } from '#modules/schedule/service/preview-message.service.js';
import { SendScheduleNowService } from '#modules/schedule/service/send-schedule-now.service.js';
import { TestSendService } from '#modules/schedule/service/test-send.service.js';
import { UpdateScheduleService } from '#modules/schedule/service/update-schedule.service.js';

@Controller('api')
export class ScheduleController {
  constructor(
    private readonly getSettings: GetSettingsService,
    private readonly listSchedules: ListSchedulesService,
    private readonly createSchedule: CreateScheduleService,
    private readonly updateSchedule: UpdateScheduleService,
    private readonly deleteSchedule: DeleteScheduleService,
    private readonly sendScheduleNow: SendScheduleNowService,
    private readonly testSend: TestSendService,
    private readonly previewMessage: PreviewMessageService,
  ) {}
  @Get('settings') settings() {
    return this.getSettings.execute();
  }
  @Get('schedules') list() {
    return this.listSchedules.execute();
  }
  @Post('schedules') create(@Body(scheduleRequestPipe) body: ScheduleRequest) {
    return this.createSchedule.execute(body);
  }
  @Put('schedules/:id') update(
    @Param('id', ParseIntPipe) id: number,
    @Body(scheduleRequestPipe) body: ScheduleRequest,
  ) {
    return this.updateSchedule.execute(id, body);
  }
  @HttpCode(204) @Delete('schedules/:id') async remove(@Param('id', ParseIntPipe) id: number) {
    await this.deleteSchedule.execute(id);
  }
  @HttpCode(202) @Post('schedules/:id/send') sendNow(@Param('id', ParseIntPipe) id: number) {
    return this.sendScheduleNow.execute(id);
  }
  @HttpCode(202) @Post('test-send') test(@Body(testSendRequestPipe) body: TestSendRequest) {
    return this.testSend.execute(body);
  }
  @HttpCode(200) @Post('preview') preview(@Body(previewRequestPipe) body: PreviewRequest) {
    return this.previewMessage.execute(body);
  }
}
