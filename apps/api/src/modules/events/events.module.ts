import { Module } from '@nestjs/common';
import { ChangeFeedModule } from '#shared/events/change-feed.module.js';
import { EventsController } from './controller/events.controller.js';
import { StreamChangesService } from './service/stream-changes.service.js';

@Module({ imports: [ChangeFeedModule], controllers: [EventsController], providers: [StreamChangesService] })
export class EventsModule {}
