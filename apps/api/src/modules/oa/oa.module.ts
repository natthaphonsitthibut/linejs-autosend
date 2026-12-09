import { Module } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { Clock, SystemClock } from '#shared/clock/clock.js';
import { AppConfig } from '#shared/config/app-config.js';
import { ChangeFeedModule } from '#shared/events/change-feed.module.js';
import { OaController } from './controller/oa.controller.js';
import { FakeOaGateway } from './gateway/fake-oa.gateway.js';
import { OaMessagingGateway } from './gateway/oa-messaging.gateway.js';
import { AcknowledgementLog } from './port/acknowledgement-log.port.js';
import { OaChannelStore } from './port/oa-channel-store.port.js';
import { OaMessenger } from './port/oa-messenger.port.js';
import { TypeOrmAcknowledgementLog } from './repository/typeorm-acknowledgement-log.repository.js';
import { TypeOrmOaChannelStore } from './repository/typeorm-oa-channel-store.repository.js';
import { GetOaChannelService } from './service/get-oa-channel.service.js';
import { HandleOaWebhookService } from './service/handle-oa-webhook.service.js';
import { ListAcknowledgementsService } from './service/list-acknowledgements.service.js';
import { RemoveOaChannelService } from './service/remove-oa-channel.service.js';
import { SaveOaChannelService } from './service/save-oa-channel.service.js';

/** The real Messaging API unless LINE is faked (then replies go nowhere). */
const oaMessenger = (config: AppConfig): OaMessenger =>
  config.lineFake ? new FakeOaGateway() : new OaMessagingGateway();

/** Each team's LINE OA: case cards with an acknowledge button, and who acknowledged what in that team. */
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
    {
      provide: OaChannelStore,
      useFactory: (db: DataSource, config: AppConfig) => new TypeOrmOaChannelStore(db, config.appSecretKey),
      inject: [DataSource, AppConfig],
    },
    { provide: Clock, useClass: SystemClock },
    HandleOaWebhookService,
    ListAcknowledgementsService,
    GetOaChannelService,
    SaveOaChannelService,
    RemoveOaChannelService,
  ],
})
export class OaModule {}
