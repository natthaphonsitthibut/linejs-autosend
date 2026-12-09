import { Injectable, Logger, OnApplicationBootstrap, OnApplicationShutdown } from '@nestjs/common';
import { dueOccurrence } from '#modules/schedule/model/schedule.js';
import { DeliveryJournal } from '#modules/schedule/port/delivery-journal.port.js';
import { ScheduleRepository } from '#modules/schedule/port/schedule-repository.port.js';
import { DispatchService } from './dispatch-deliveries.service.js';

@Injectable()
/** Polls every 10 s and starts each round occurrence that is due (within the grace window) and not started yet. */
export class RunDueSchedulesService implements OnApplicationBootstrap, OnApplicationShutdown {
  private timer?: NodeJS.Timeout;
  private ticking = false;
  private readonly log = new Logger('Scheduler');
  constructor(
    private readonly schedules: ScheduleRepository,
    private readonly journal: DeliveryJournal,
    private readonly dispatch: DispatchService,
  ) {}

  /** Starts every round occurrence that is due and has not started yet. Returns the sending it started. */
  async execute(now: Date): Promise<Promise<void>[]> {
    const started: Promise<void>[] = [];
    for (const s of await this.schedules.live()) {
      const due = dueOccurrence(s, now);
      if (!due || (await this.journal.started(due.runKey))) continue;
      const run = await this.dispatch.deliver(
        this.dispatch.claims(s, s.targets, { ...due, trigger: 'schedule' }),
      );
      if (!run.claimed) continue;
      this.log.log(`round ${s.id} ${due.date} ${due.time}: sending to ${run.claimed} group(s)`);
      started.push(
        run.done.catch(() => {
          this.log.error(`round ${s.id} could not finish`);
        }),
      );
    }
    return started;
  }
  async onApplicationBootstrap() {
    const interrupted = await this.journal.settleInterrupted();
    if (interrupted)
      this.log.warn(`${interrupted} delivery(ies) were interrupted by a restart and are marked unknown`);
    const poll = async () => {
      if (this.ticking) return;
      this.ticking = true;
      // Start due rounds without waiting for them to finish sending; each already handles its own failure.
      try {
        void Promise.all(await this.execute(new Date()));
      } catch {
        this.log.error('scheduler tick failed');
      } finally {
        this.ticking = false;
      }
    };
    void poll();
    this.timer = setInterval(() => void poll(), 10_000);
  }
  onApplicationShutdown() {
    clearInterval(this.timer);
  }
}
