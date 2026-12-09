import { Controller, MessageEvent, Param, ParseIntPipe, Sse } from '@nestjs/common';
import { Observable } from 'rxjs';
import { StreamChangesService } from '#modules/events/service/stream-changes.service.js';

@Controller('api/w/:workspaceId')
export class EventsController {
  constructor(private readonly streamChanges: StreamChangesService) {}
  @Sse('events') stream(@Param('workspaceId', ParseIntPipe) workspaceId: number): Observable<MessageEvent> {
    return this.streamChanges.execute(workspaceId);
  }
}
