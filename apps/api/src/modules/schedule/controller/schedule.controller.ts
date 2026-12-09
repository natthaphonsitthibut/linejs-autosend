import { Body, Controller, Delete, Get, HttpCode, Param, ParseIntPipe, Post, Put } from '@nestjs/common';
import { type TestSendRequest, testSendRequestPipe } from '#modules/schedule/dto/message.request.js';
import { type ScheduleRequest, scheduleRequestPipe } from '#modules/schedule/dto/schedule.request.js';
import { CreateScheduleService } from '#modules/schedule/service/create-schedule.service.js';
import { DeleteScheduleService } from '#modules/schedule/service/delete-schedule.service.js';
import { ListSchedulesService } from '#modules/schedule/service/list-schedules.service.js';
import { SendScheduleNowService } from '#modules/schedule/service/send-schedule-now.service.js';
import { TestSendService } from '#modules/schedule/service/test-send.service.js';
import { UpdateScheduleService } from '#modules/schedule/service/update-schedule.service.js';

/** A team's rounds (the workspace guard has checked membership and role). */
@Controller('api/w/:workspaceId')
export class ScheduleController {
  constructor(
    private readonly listSchedules: ListSchedulesService,
    private readonly createSchedule: CreateScheduleService,
    private readonly updateSchedule: UpdateScheduleService,
    private readonly deleteSchedule: DeleteScheduleService,
    private readonly sendScheduleNow: SendScheduleNowService,
    private readonly testSend: TestSendService,
  ) {}
  @Get('schedules') list(@Param('workspaceId', ParseIntPipe) team: number) {
    return this.listSchedules.execute(team);
  }
  @Post('schedules') create(
    @Param('workspaceId', ParseIntPipe) team: number,
    @Body(scheduleRequestPipe) body: ScheduleRequest,
  ) {
    return this.createSchedule.execute(team, body);
  }
  @Put('schedules/:id') update(
    @Param('workspaceId', ParseIntPipe) team: number,
    @Param('id', ParseIntPipe) id: number,
    @Body(scheduleRequestPipe) body: ScheduleRequest,
  ) {
    return this.updateSchedule.execute(team, id, body);
  }
  @HttpCode(204) @Delete('schedules/:id') async remove(
    @Param('workspaceId', ParseIntPipe) team: number,
    @Param('id', ParseIntPipe) id: number,
  ) {
    await this.deleteSchedule.execute(team, id);
  }
  @HttpCode(202) @Post('schedules/:id/send') sendNow(
    @Param('workspaceId', ParseIntPipe) team: number,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.sendScheduleNow.execute(team, id);
  }
  @HttpCode(202) @Post('test-send') test(
    @Param('workspaceId', ParseIntPipe) team: number,
    @Body(testSendRequestPipe) body: TestSendRequest,
  ) {
    return this.testSend.execute(team, body);
  }
}
