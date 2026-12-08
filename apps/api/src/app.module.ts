import { Module, OnApplicationShutdown } from '@nestjs/common';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { AccountController } from './controller/account';
import { EventsController } from './controller/events';
import { SchedulesController } from './controller/schedules';
import { databaseOptions } from './database/options';
import { LinejsGateway } from './gateway/linejs';
import { LineGateway } from './port/line';
import { DeliveryJournal, ScheduleRepository } from './port/store';
import { TypeOrmDeliveries, TypeOrmSchedules } from './repository/typeorm-store';
import { lineGateway } from './runtime';
import { DomainErrorFilter } from './shared/http/domain-error.filter';
import { LocalOnlyGuard } from './shared/http/local-only.guard';
import { AccountService } from './service/account';
import { DispatchService } from './service/dispatch';
import { Events } from './service/events';
import { Scheduler } from './service/scheduler';
import { ScheduleService } from './service/schedules';
import { SessionMonitor } from './service/session';

class StopLogin implements OnApplicationShutdown {
  constructor(private readonly line: LineGateway) {}
  onApplicationShutdown() {
    if (this.line instanceof LinejsGateway) this.line.shutdown();
  }
}

@Module({
  imports: [TypeOrmModule.forRootAsync({ useFactory: () => databaseOptions() })],
  controllers: [SchedulesController, AccountController, EventsController],
  providers: [
    // Every route answers only this machine (see LocalOnlyGuard).
    { provide: APP_GUARD, useClass: LocalOnlyGuard },
    { provide: APP_FILTER, useClass: DomainErrorFilter },
    {
      provide: ScheduleRepository,
      useFactory: (db: DataSource) => new TypeOrmSchedules(db),
      inject: [DataSource],
    },
    {
      provide: DeliveryJournal,
      useFactory: (db: DataSource) => new TypeOrmDeliveries(db),
      inject: [DataSource],
    },
    { provide: LineGateway, useFactory: lineGateway },
    { provide: StopLogin, useFactory: (line: LineGateway) => new StopLogin(line), inject: [LineGateway] },
    Events,
    SessionMonitor,
    DispatchService,
    ScheduleService,
    AccountService,
    Scheduler,
  ],
})
export class AppModule {}
