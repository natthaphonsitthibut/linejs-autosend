import { Controller, Get, HttpCode, Param, ParseIntPipe, Post, Query } from '@nestjs/common';
import { ListDeliveriesService } from '#modules/schedule/service/list-deliveries.service.js';
import { ResendDeliveryService } from '#modules/schedule/service/resend-delivery.service.js';

@Controller('api/deliveries')
export class DeliveryController {
  constructor(
    private readonly listDeliveries: ListDeliveriesService,
    private readonly resendDelivery: ResendDeliveryService,
  ) {}
  @Get() history(@Query('limit') limit?: string) {
    return this.listDeliveries.execute(Number(limit) || 200);
  }
  @HttpCode(202) @Post(':id/resend') resend(@Param('id', ParseIntPipe) id: number) {
    return this.resendDelivery.execute(id);
  }
}
