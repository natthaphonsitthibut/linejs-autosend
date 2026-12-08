import { Injectable } from '@nestjs/common';
import { Delivery } from '../model/delivery';
import {
  bangkokParts,
  defaultMessage,
  isGroupId,
  nextRun,
  placeholders,
  readSchedule,
  render,
  Schedule,
  ScheduleView,
  Target,
  ticket,
} from '../model/schedule';
import {
  DeliveryNotFound,
  DeliveryNotResendable,
  InvalidMessage,
  ScheduleNotFound,
} from '../model/schedule.errors';
import { DeliveryJournal, ScheduleRepository } from '../port/store';
import { DispatchService } from './dispatch';
import { Events } from './events';

@Injectable()
export class ScheduleService {
  constructor(
    private readonly schedules: ScheduleRepository,
    private readonly journal: DeliveryJournal,
    private readonly dispatch: DispatchService,
    private readonly events: Events,
  ) {}

  settings() {
    return { placeholders, defaultMessage };
  }

  async list(now = new Date()): Promise<ScheduleView[]> {
    return (await this.schedules.list()).map((s) => this.view(s, now));
  }
  async create(body: unknown) {
    const saved = await this.schedules.create(readSchedule(body));
    this.events.emit('schedules');
    return this.view(saved, new Date());
  }
  async update(id: number, body: unknown) {
    const saved = await this.schedules.update(id, readSchedule(body));
    if (!saved) throw new ScheduleNotFound();
    this.events.emit('schedules');
    return this.view(saved, new Date());
  }
  async remove(id: number) {
    if (!(await this.schedules.remove(id))) throw new ScheduleNotFound();
    this.events.emit('schedules');
  }

  /** Sends a saved round to all its groups right now, outside its schedule. */
  async sendNow(id: number) {
    const s = await this.schedules.get(id);
    if (!s) throw new ScheduleNotFound();
    const { date, time } = bangkokParts(new Date());
    return {
      groups: (
        await this.dispatch.deliver(
          this.dispatch.claims(s, s.targets, { runKey: manualKey(`s${id}`), date, time, trigger: 'manual' }),
        )
      ).claimed,
    };
  }

  /** Sends one message (from the editor) to one group right now. */
  async test(body: unknown) {
    const target = readTest(body);
    const { date, time } = bangkokParts(new Date());
    const name =
      typeof (body as { scheduleName?: unknown }).scheduleName === 'string'
        ? (body as { scheduleName: string }).scheduleName.slice(0, 80)
        : 'การส่งทดสอบ';
    const claims = this.dispatch
      .claims(null, [target], { runKey: manualKey('t'), date, time, trigger: 'manual' })
      .map((c) => ({
        ...c,
        scheduleName: name,
        body: render(target.message, {
          date,
          time,
          schedule: name,
          group: target.groupName,
          ticket: ticket(null, date, time, 0),
        }),
      }));
    return { groups: (await this.dispatch.deliver(claims)).claimed };
  }

  /** Sends a past delivery's exact text again; the console asks the owner to confirm first. */
  async resend(id: number) {
    const d = await this.journal.get(id);
    if (!d) throw new DeliveryNotFound();
    if (d.status === 'sent' || d.status === 'sending') throw new DeliveryNotResendable();
    return {
      groups: (await this.dispatch.deliver([{ ...d, runKey: manualKey(`r${id}`), trigger: 'manual' }]))
        .claimed,
    };
  }

  history(limit = 200): Promise<Delivery[]> {
    return this.journal.recent(Math.min(Math.max(limit, 1), 500));
  }

  preview(body: unknown) {
    const target = readTest(body);
    const { date, time } = bangkokParts(new Date());
    const b = body as { scheduleName?: unknown; time?: unknown };
    const name =
      typeof b.scheduleName === 'string' && b.scheduleName.trim() ? b.scheduleName.trim() : 'รอบการส่ง';
    const at = typeof b.time === 'string' && /^\d\d:\d\d$/.test(b.time) ? b.time : time;
    return {
      text: render(target.message, {
        date,
        time: at,
        schedule: name,
        group: target.groupName,
        ticket: ticket(0, date, at, 0),
      }),
    };
  }

  private view(s: Schedule, now: Date): ScheduleView {
    return { ...s, nextRun: nextRun(s, now)?.toISOString() ?? null };
  }
}

function readTest(body: unknown): Target {
  const b = (body ?? {}) as Record<string, unknown>;
  const message = typeof b.message === 'string' ? b.message : '';
  if (!isGroupId(b.groupId)) throw new InvalidMessage('กรุณาเลือกกลุ่มปลายทาง');
  if (!message.trim() || message.length > 5000)
    throw new InvalidMessage('กรุณาระบุข้อความ ความยาวไม่เกิน 5,000 ตัวอักษร');
  return {
    groupId: b.groupId,
    groupName: typeof b.groupName === 'string' ? b.groupName.slice(0, 200) : '',
    message,
  };
}
const manualKey = (prefix: string) => `m-${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
