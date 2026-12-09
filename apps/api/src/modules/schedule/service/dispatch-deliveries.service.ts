import { Injectable } from '@nestjs/common';
import { ChangeFeed } from '#shared/events/change-feed.js';
import {
  type Claim,
  MessageNotSent,
  OutcomeUnknown,
  type Trigger,
} from '#modules/schedule/model/delivery.js';
import { render, type Target, ticket } from '#modules/schedule/model/schedule.js';
import { DeliveryJournal } from '#modules/schedule/port/delivery-journal.port.js';
import { LineMessenger } from '#modules/schedule/port/line-messenger.port.js';

export interface Occurrence {
  runKey: string;
  date: string;
  time: string;
  trigger: Trigger;
}

@Injectable()
export class DispatchService {
  /** Gap between groups in one round, to stay well under LINE's rate limits. */
  pauseMs = 1200;
  constructor(
    private readonly line: LineMessenger,
    private readonly journal: DeliveryJournal,
    private readonly events: ChangeFeed,
  ) {}

  /** One claim per group, its message filled in; a round without an id is a test send outside any round. */
  claims(
    round: { id: number | null; workspaceId: number; name: string },
    targets: Target[],
    at: Occurrence,
  ): Claim[] {
    const name = round.name;
    return targets.map((t, i) => ({
      workspaceId: round.workspaceId,
      runKey: at.runKey,
      scheduleId: round.id,
      scheduleName: name,
      trigger: at.trigger,
      groupId: t.groupId,
      groupName: t.groupName,
      body: render(t.message, {
        date: at.date,
        time: at.time,
        schedule: name,
        group: t.groupName,
        ticket: ticket(round.id, at.date, at.time, i),
      }),
    }));
  }

  /**
   * Claims every delivery in the journal first (the database's unique key decides between concurrent
   * callers), then sends in the background. `claimed` is known once claiming is done; `done` settles after sending.
   */
  async deliver(items: Claim[]): Promise<{ claimed: number; done: Promise<void> }> {
    const claimed: Claim[] = [];
    for (const c of items) if (await this.journal.claim(c)) claimed.push(c);
    if (claimed[0]) this.events.emit('deliveries', claimed[0].workspaceId);
    return { claimed: claimed.length, done: claimed.length ? this.send(claimed) : Promise.resolve() };
  }

  private async send(claimed: Claim[]) {
    const team = claimed[0]?.workspaceId ?? null;
    try {
      await this.line.verify();
    } catch (error) {
      // Nothing was sent: say whether the owner must reconnect, or LINE was only unreachable for now.
      const note =
        error instanceof MessageNotSent && error.reason === 'network'
          ? 'ติดต่อ LINE ไม่ได้ชั่วคราว ระบบยังไม่ได้ส่งข้อความ'
          : 'ยังไม่ได้เชื่อมต่อบัญชี LINE หรือการเชื่อมต่อหลุด';
      for (const c of claimed) await this.journal.finish(c.runKey, c.groupId, 'failed', null, note);
      this.events.emit('deliveries', team);
      this.events.emit('account');
      return;
    }
    for (const [i, c] of claimed.entries()) {
      if (i && this.pauseMs) await new Promise((r) => setTimeout(r, this.pauseMs));
      try {
        const id = await this.line.send(c.groupId, c.body);
        await this.journal.finish(c.runKey, c.groupId, 'sent', id, null);
      } catch (error) {
        if (error instanceof MessageNotSent)
          await this.journal.finish(c.runKey, c.groupId, 'failed', null, 'ระบบยังไม่ได้ส่งข้อความ');
        else await this.journal.finish(c.runKey, c.groupId, 'unknown', null, unconfirmedNote(error));
      }
      this.events.emit('deliveries', team);
    }
  }
}
const unconfirmedReason: Record<OutcomeUnknown['reason'], string> = {
  timeout: 'หมดเวลารอ',
  exit: 'คำสั่งส่งแจ้งข้อผิดพลาด',
  output: 'อ่านผลที่ได้ไม่ได้',
  receipt: 'ผลที่ได้ไม่ตรงรูปแบบ',
};
/** The note on a send that may have gone out: why it is unconfirmed, when known. */
function unconfirmedNote(error: unknown) {
  const why =
    error instanceof OutcomeUnknown
      ? ' (' + unconfirmedReason[error.reason] + (error.detail ? ': ' + error.detail : '') + ')'
      : '';
  return 'ไม่ได้รับการยืนยันจาก LINE' + why + ' โปรดตรวจสอบในกลุ่มก่อนส่งอีกครั้ง';
}
