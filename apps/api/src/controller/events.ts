import { Controller, MessageEvent, Sse } from '@nestjs/common';
import { Observable } from 'rxjs';
import { Events } from '../service/events';

@Controller('api')
export class EventsController {
  constructor(private readonly events: Events) {}
  @Sse('events') stream(): Observable<MessageEvent> {
    return this.events.stream();
  }
}
