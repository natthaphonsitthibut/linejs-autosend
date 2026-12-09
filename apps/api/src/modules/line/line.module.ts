import { Module } from '@nestjs/common';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { DataSource } from 'typeorm';
import { Clock, SystemClock } from '#shared/clock/clock.js';
import { AppConfig } from '#shared/config/app-config.js';
import { ChangeFeedModule } from '#shared/events/change-feed.module.js';
import { LineController } from './controller/line.controller.js';
import { FakeLineGateway } from './gateway/fake-line.gateway.js';
import { cliInvoke, cliSpawn, LinejsGateway, profilePath } from './gateway/linejs-cli.gateway.js';
import { LinejsSdk, LinejsSdkGateway } from './gateway/linejs-sdk.gateway.js';
import { LineGateway } from './port/line-gateway.port.js';
import { SessionLog } from './port/session-log.port.js';
import { TypeOrmSessionLog } from './repository/typeorm-session-log.repository.js';
import { ListSessionEventsService } from './service/list-session-events.service.js';
import { CancelLineLoginService } from './service/cancel-line-login.service.js';
import { CheckLineSessionService } from './service/check-line-session.service.js';
import { DisconnectLineService } from './service/disconnect-line.service.js';
import { GetAccountStatusService } from './service/get-account-status.service.js';
import { GetLineLoginService } from './service/get-line-login.service.js';
import { ListLineGroupsService } from './service/list-line-groups.service.js';
import { SendLineMessageService } from './service/send-line-message.service.js';
import { SessionMonitor } from './service/session-monitor.service.js';
import { StartLineLoginService } from './service/start-line-login.service.js';
import { VerifyLineSessionService } from './service/verify-line-session.service.js';

/**
 * The real LINE through LINEJS (the SDK in this server, or the CLI with LINE_DRIVER=cli; both share the session file),
 * or the fake for demos and journeys (LINE_FAKE=1). One instance: calls to LINE run one at a time.
 */
function lineGateway(config: AppConfig): LineGateway {
  if (config.lineFake)
    return new FakeLineGateway({
      stepMs: config.lineFakeStepMs,
      controlFile: join(config.dataDir, 'fake-line.json'),
    });
  // The session file is the owner's LINE login: owner-only folder and files, never committed.
  process.umask(0o077);
  mkdirSync(config.dataDir, { recursive: true, mode: 0o700 });
  const profile = profilePath(config.dataDir);
  if (config.lineDriver === 'sdk') return new LinejsSdkGateway(new LinejsSdk(profile));
  return new LinejsGateway(cliInvoke(profile, config.cliEnv), cliSpawn(profile, config.cliEnv));
}

@Module({
  imports: [ChangeFeedModule],
  controllers: [LineController],
  providers: [
    { provide: LineGateway, useFactory: lineGateway, inject: [AppConfig] },
    {
      provide: SessionLog,
      useFactory: (db: DataSource) => new TypeOrmSessionLog(db),
      inject: [DataSource],
    },
    { provide: Clock, useClass: SystemClock },
    ListSessionEventsService,
    SessionMonitor,
    GetAccountStatusService,
    StartLineLoginService,
    GetLineLoginService,
    CancelLineLoginService,
    DisconnectLineService,
    ListLineGroupsService,
    CheckLineSessionService,
    VerifyLineSessionService,
    SendLineMessageService,
  ],
  exports: [VerifyLineSessionService, SendLineMessageService],
})
export class LineModule {}
