import { Controller, MessageEvent, Sse } from '@nestjs/common';
import { Observable } from 'rxjs';
import { StreamChangesService } from '#modules/events/service/stream-changes.service.js';

@Controller('api')
export class EventsController {
  constructor(private readonly streamChanges: StreamChangesService) {}
  @Sse('events') stream(): Observable<MessageEvent> {
    return this.streamChanges.execute();
  }
}
