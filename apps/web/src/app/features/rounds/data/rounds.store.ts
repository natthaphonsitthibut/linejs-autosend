import { Injectable } from '@angular/core';
import { api, type ScheduleInput, type ScheduleView, type Target } from '@core/api/api.client';

/** The round form's calls to the server: preview a message, send it to one group as a test, save the round. */
@Injectable({ providedIn: 'root' })
export class RoundsStore {
  async preview(target: Target, roundName: string, time: string): Promise<string> {
    return (await api.preview(target, roundName, time)).text;
  }
  testSend(target: Target, roundName: string, lineAccountId: number | null): Promise<unknown> {
    return api.testSend(target, roundName, lineAccountId);
  }
  /** Creates the round, or updates round `id`. */
  save(id: number | null, round: ScheduleInput): Promise<ScheduleView> {
    return id === null ? api.create(round) : api.update(id, round);
  }
}
