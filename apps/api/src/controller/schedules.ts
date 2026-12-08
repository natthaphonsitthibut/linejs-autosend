import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseIntPipe,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ScheduleService } from '../service/schedules';

@Controller('api')
export class SchedulesController {
  constructor(private readonly service: ScheduleService) {}
  @Get('settings') settings() {
    return this.service.settings();
  }
  @Get('schedules') list() {
    return this.service.list();
  }
  @Post('schedules') create(@Body() body: unknown) {
    return this.service.create(body);
  }
  @Put('schedules/:id') update(@Param('id', ParseIntPipe) id: number, @Body() body: unknown) {
    return this.service.update(id, body);
  }
  @HttpCode(204) @Delete('schedules/:id') async remove(@Param('id', ParseIntPipe) id: number) {
    await this.service.remove(id);
  }
  @HttpCode(202) @Post('schedules/:id/send') sendNow(@Param('id', ParseIntPipe) id: number) {
    return this.service.sendNow(id);
  }
  @HttpCode(202) @Post('test-send') test(@Body() body: unknown) {
    return this.service.test(body);
  }
  @HttpCode(200) @Post('preview') preview(@Body() body: unknown) {
    return this.service.preview(body);
  }
  @Get('deliveries') history(@Query('limit') limit?: string) {
    return this.service.history(Number(limit) || 200);
  }
  @HttpCode(202) @Post('deliveries/:id/resend') resend(@Param('id', ParseIntPipe) id: number) {
    return this.service.resend(id);
  }
}
