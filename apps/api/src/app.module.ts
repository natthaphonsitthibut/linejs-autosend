import { Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { AuthModule } from '#modules/auth/auth.module.js';
import { EventsModule } from '#modules/events/events.module.js';
import { LineModule } from '#modules/line/line.module.js';
import { OaModule } from '#modules/oa/oa.module.js';
import { ScheduleModule } from '#modules/schedule/schedule.module.js';
import { WorkspaceModule } from '#modules/workspace/workspace.module.js';
import { ConfigModule } from '#shared/config/config.module.js';
import { DatabaseModule } from '#shared/database/database.module.js';
import { DomainErrorFilter } from '#shared/http/domain-error.filter.js';
import { LocalOnlyGuard } from '#shared/http/local-only.guard.js';

/** HTTP-wide rules: every route answers only this machine (except LINE's signed webhook), and errors leave through one filter. */
export const httpProviders = [
  { provide: APP_GUARD, useClass: LocalOnlyGuard },
  { provide: APP_FILTER, useClass: DomainErrorFilter },
];

@Module({
  imports: [
    ConfigModule,
    DatabaseModule,
    AuthModule,
    WorkspaceModule,
    EventsModule,
    LineModule,
    ScheduleModule,
    OaModule,
  ],
  providers: httpProviders,
})
export class AppModule {}
