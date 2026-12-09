import { Module } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { Clock, SystemClock } from '#shared/clock/clock.js';
import { AppConfig } from '#shared/config/app-config.js';
import { ChangeFeedModule } from '#shared/events/change-feed.module.js';
import { OaController } from './controller/oa.controller.js';
import { FakeOaGateway } from './gateway/fake-oa.gateway.js';
import { OaMessagingGateway } from './gateway/oa-messaging.gateway.js';
import { AcknowledgementLog } from './port/acknowledgement-log.port.js';
import { OaMessenger } from './port/oa-messenger.port.js';
import { TypeOrmAcknowledgementLog } from './repository/typeorm-acknowledgement-log.repository.js';
import { HandleOaWebhookService } from './service/handle-oa-webhook.service.js';
import { ListAcknowledgementsService } from './service/list-acknowledgements.service.js';

/** The real Messaging API when an access token is set and LINE is not faked; otherwise the fake (it replies nowhere). */
function oaMessenger(config: AppConfig): OaMessenger {
  if (config.oaAccessToken && !config.lineFake) return new OaMessagingGateway(config.oaAccessToken);
  return new FakeOaGateway();
}

/** The LINE OA beside the sending account: case cards with an acknowledge button, and who acknowledged what. */
@Module({
  imports: [ChangeFeedModule],
  controllers: [OaController],
  providers: [
    { provide: OaMessenger, useFactory: oaMessenger, inject: [AppConfig] },
    {
      provide: AcknowledgementLog,
      useFactory: (db: DataSource) => new TypeOrmAcknowledgementLog(db),
      inject: [DataSource],
    },
    { provide: Clock, useClass: SystemClock },
    HandleOaWebhookService,
    ListAcknowledgementsService,
  ],
})
export class OaModule {}
