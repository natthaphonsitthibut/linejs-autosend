import { Module } from '@nestjs/common';
import { join } from 'node:path';
import { DataSource } from 'typeorm';
import { Clock, SystemClock } from '#shared/clock/clock.js';
import { AppConfig } from '#shared/config/app-config.js';
import { ChangeFeedModule } from '#shared/events/change-feed.module.js';
import { LineController } from './controller/line.controller.js';
import { FakeLineGateways } from './gateway/fake-line-gateways.gateway.js';
import { LinejsGateways } from './gateway/linejs-gateways.gateway.js';
import { LineAccountStore } from './port/line-account-store.port.js';
import { LineGateways } from './port/line-gateways.port.js';
import { SessionLog } from './port/session-log.port.js';
import { TypeOrmLineAccountStore } from './repository/typeorm-line-account-store.repository.js';
import { TypeOrmSessionLog } from './repository/typeorm-session-log.repository.js';
import { AccountRegistry } from './service/account-registry.service.js';
import { CancelLineLoginService } from './service/cancel-line-login.service.js';
import { CheckLineSessionService } from './service/check-line-session.service.js';
import { CreateLineAccountService } from './service/create-line-account.service.js';
import { DisconnectLineService } from './service/disconnect-line.service.js';
import { ForgetTeamLineSessionsService } from './service/forget-team-line-sessions.service.js';
import { GetAccountStatusService } from './service/get-account-status.service.js';
import { GetLineLoginService } from './service/get-line-login.service.js';
import { ListLineAccountsService } from './service/list-line-accounts.service.js';
import { ListLineGroupsService } from './service/list-line-groups.service.js';
import { ListSessionEventsService } from './service/list-session-events.service.js';
import { RemoveLineAccountService } from './service/remove-line-account.service.js';
import { RenameLineAccountService } from './service/rename-line-account.service.js';
import { ResolveSenderService } from './service/resolve-sender.service.js';
import { SendLineMessageService } from './service/send-line-message.service.js';
import { StartLineLoginService } from './service/start-line-login.service.js';
import { VerifyLineSessionService } from './service/verify-line-session.service.js';

/**
 * Each team's LINE accounts: the real LINE through LINEJS (the SDK in this server, or the CLI with LINE_DRIVER=cli;
 * both share each account's session file), or fakes for demos and journeys (LINE_FAKE=1). One gateway per account:
 * calls to one account run one at a time.
 */
function lineGateways(config: AppConfig): LineGateways {
  if (config.lineFake)
    return new FakeLineGateways({
      stepMs: config.lineFakeStepMs,
      controlFile: join(config.dataDir, 'fake-line.json'),
    });
  return new LinejsGateways(config.dataDir, config.lineDriver, config.cliEnv);
}

@Module({
  imports: [ChangeFeedModule],
  controllers: [LineController],
  providers: [
    { provide: LineGateways, useFactory: lineGateways, inject: [AppConfig] },
    {
      provide: LineAccountStore,
      useFactory: (db: DataSource) => new TypeOrmLineAccountStore(db),
      inject: [DataSource],
    },
    {
      provide: SessionLog,
      useFactory: (db: DataSource) => new TypeOrmSessionLog(db),
      inject: [DataSource],
    },
    { provide: Clock, useClass: SystemClock },
    AccountRegistry,
    ListLineAccountsService,
    CreateLineAccountService,
    RenameLineAccountService,
    RemoveLineAccountService,
    GetAccountStatusService,
    StartLineLoginService,
    GetLineLoginService,
    CancelLineLoginService,
    DisconnectLineService,
    ListLineGroupsService,
    CheckLineSessionService,
    ListSessionEventsService,
    ResolveSenderService,
    VerifyLineSessionService,
    SendLineMessageService,
    ForgetTeamLineSessionsService,
  ],
  exports: [
    ResolveSenderService,
    VerifyLineSessionService,
    SendLineMessageService,
    ForgetTeamLineSessionsService,
  ],
})
export class LineModule {}
