import { Module } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { LineModule } from '#modules/line/line.module.js';
import { ChangeFeedModule } from '#shared/events/change-feed.module.js';
import { DeliveryController } from './controller/delivery.controller.js';
import { MessageController } from './controller/message.controller.js';
import { ScheduleController } from './controller/schedule.controller.js';
import { LineModuleGateway } from './gateway/line-module.gateway.js';
import { DeliveryJournal } from './port/delivery-journal.port.js';
import { LineMessenger } from './port/line-messenger.port.js';
import { ScheduleRepository } from './port/schedule-repository.port.js';
import { TypeOrmDeliveryJournal } from './repository/typeorm-delivery-journal.repository.js';
import { TypeOrmScheduleRepository } from './repository/typeorm-schedule.repository.js';
import { CreateScheduleService } from './service/create-schedule.service.js';
import { DeleteScheduleService } from './service/delete-schedule.service.js';
import { DispatchService } from './service/dispatch-deliveries.service.js';
import { GetSettingsService } from './service/get-settings.service.js';
import { ListDeliveriesService } from './service/list-deliveries.service.js';
import { ListSchedulesService } from './service/list-schedules.service.js';
import { PreviewMessageService } from './service/preview-message.service.js';
import { ResendDeliveryService } from './service/resend-delivery.service.js';
import { CheckDeliveryService } from './service/check-delivery.service.js';
import { RunDueSchedulesService } from './service/run-due-schedules.service.js';
import { SendScheduleNowService } from './service/send-schedule-now.service.js';
import { TestSendService } from './service/test-send.service.js';
import { UpdateScheduleService } from './service/update-schedule.service.js';

/** Rounds (when, which groups, which message) and their deliveries: claiming, sending, history. */
@Module({
  imports: [LineModule, ChangeFeedModule],
  controllers: [ScheduleController, DeliveryController, MessageController],
  providers: [
    {
      provide: ScheduleRepository,
      useFactory: (db: DataSource) => new TypeOrmScheduleRepository(db),
      inject: [DataSource],
    },
    {
      provide: DeliveryJournal,
      useFactory: (db: DataSource) => new TypeOrmDeliveryJournal(db),
      inject: [DataSource],
    },
    { provide: LineMessenger, useClass: LineModuleGateway },
    DispatchService,
    RunDueSchedulesService,
    GetSettingsService,
    ListSchedulesService,
    CreateScheduleService,
    UpdateScheduleService,
    DeleteScheduleService,
    SendScheduleNowService,
    TestSendService,
    PreviewMessageService,
    ListDeliveriesService,
    ResendDeliveryService,
    CheckDeliveryService,
  ],
})
export class ScheduleModule {}
