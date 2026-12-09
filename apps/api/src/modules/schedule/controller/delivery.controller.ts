import { Body, Controller, Get, HttpCode, Param, ParseIntPipe, Post, Query } from '@nestjs/common';
import {
  type CheckDeliveryBody,
  checkDeliveryPipe,
  deliveriesQueryPipe,
  type DeliveriesQuery,
} from '#modules/schedule/dto/delivery.request.js';
import { CheckDeliveryService } from '#modules/schedule/service/check-delivery.service.js';
import { ListDeliveriesService } from '#modules/schedule/service/list-deliveries.service.js';
import { ResendDeliveryService } from '#modules/schedule/service/resend-delivery.service.js';

/** A team's delivery history. */
@Controller('api/w/:workspaceId/deliveries')
export class DeliveryController {
  constructor(
    private readonly listDeliveries: ListDeliveriesService,
    private readonly resendDelivery: ResendDeliveryService,
    private readonly checkDelivery: CheckDeliveryService,
  ) {}
  @Get() history(
    @Param('workspaceId', ParseIntPipe) team: number,
    @Query(deliveriesQueryPipe) query: DeliveriesQuery,
  ) {
    return this.listDeliveries.execute(team, query.limit);
  }
  @HttpCode(202) @Post(':id/resend') resend(
    @Param('workspaceId', ParseIntPipe) team: number,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.resendDelivery.execute(team, id);
  }
  @HttpCode(200) @Post(':id/check') check(
    @Param('workspaceId', ParseIntPipe) team: number,
    @Param('id', ParseIntPipe) id: number,
    @Body(checkDeliveryPipe) body: CheckDeliveryBody,
  ) {
    return this.checkDelivery.execute(team, id, body.arrived);
  }
}
