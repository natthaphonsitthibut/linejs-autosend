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

const notConnected = 'ยังไม่ได้เชื่อมต่อบัญชี LINE หรือการเชื่อมต่อหลุด';

@Injectable()
export class DispatchService {
  /** Gap between two sends from one account (whatever round they belong to), to stay well under LINE's limits. */
  pauseMs = 1200;
  /** Per account: the last send's promise (sends queue behind it) and when it ended. */
  private readonly lanes = new Map<number, { tail: Promise<unknown>; endedAt: number }>();
  constructor(
    private readonly line: LineMessenger,
    private readonly journal: DeliveryJournal,
    private readonly events: ChangeFeed,
  ) {}

  /** One claim per group, its message filled in; a round without an id is a test send outside any round. */
  claims(
    round: { id: number | null; workspaceId: number; name: string; lineAccountId?: number | null },
    targets: Target[],
    at: Occurrence,
  ): Claim[] {
    const name = round.name;
    return targets.map((t, i) => ({
      workspaceId: round.workspaceId,
      lineAccountId: round.lineAccountId ?? null,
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
   * Settles which of the team's accounts sends (the round's choice, else the team's first), claims every delivery in
   * the journal (the database's unique key decides between concurrent callers), then sends in the background.
   * `claimed` is known once claiming is done; `done` settles after sending.
   */
  async deliver(items: Claim[]): Promise<{ claimed: number; done: Promise<void> }> {
    const first = items[0];
    if (!first) return { claimed: 0, done: Promise.resolve() };
    const sender = await this.line.sender(first.workspaceId, first.lineAccountId);
    const claimed: Claim[] = [];
    for (const c of items) {
      const claim = { ...c, lineAccountId: sender };
      if (await this.journal.claim(claim)) claimed.push(claim);
    }
    if (claimed.length) this.events.emit('deliveries', first.workspaceId);
    return {
      claimed: claimed.length,
      done: claimed.length ? this.send(first.workspaceId, sender, claimed) : Promise.resolve(),
    };
  }

  private async send(team: number, sender: number | null, claimed: Claim[]) {
    const fail = async (note: string) => {
      for (const c of claimed) await this.journal.finish(c.runKey, c.groupId, 'failed', null, note);
      this.events.emit('deliveries', team);
    };
    if (sender === null) {
      await fail(notConnected);
      return;
    }
    try {
      await this.line.verify(team, sender);
    } catch (error) {
      // Nothing was sent: say whether the team must reconnect, or LINE was only unreachable for now.
      await fail(
        error instanceof MessageNotSent && error.reason === 'network'
          ? 'ติดต่อ LINE ไม่ได้ชั่วคราว ระบบยังไม่ได้ส่งข้อความ'
          : notConnected,
      );
      this.events.emit('account', team);
      return;
    }
    for (const c of claimed) {
      try {
        const id = await this.paced(sender, () => this.line.send(team, sender, c.groupId, c.body));
        await this.journal.finish(c.runKey, c.groupId, 'sent', id, null);
      } catch (error) {
        if (error instanceof MessageNotSent)
          await this.journal.finish(c.runKey, c.groupId, 'failed', null, 'ระบบยังไม่ได้ส่งข้อความ');
        else await this.journal.finish(c.runKey, c.groupId, 'unknown', null, unconfirmedNote(error));
      }
      this.events.emit('deliveries', team);
    }
  }

  /** Runs `work` after the account's previous send, and at least `pauseMs` after it ended: one lane per account. */
  private paced<T>(account: number, work: () => Promise<T>): Promise<T> {
    const lane = this.lanes.get(account) ?? { tail: Promise.resolve(), endedAt: 0 };
    const run = lane.tail
      .catch(() => undefined)
      .then(async () => {
        const wait = lane.endedAt + this.pauseMs - Date.now();
        if (this.pauseMs && wait > 0) await new Promise((r) => setTimeout(r, wait));
        try {
          return await work();
        } finally {
          lane.endedAt = Date.now();
        }
      });
    lane.tail = run;
    this.lanes.set(account, lane);
    return run;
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
