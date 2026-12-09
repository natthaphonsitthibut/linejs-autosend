import type { Acknowledgement, NewAcknowledgement } from '#modules/oa/model/oa.js';
import { AcknowledgementLog } from '#modules/oa/port/acknowledgement-log.port.js';

/** Acknowledgements in memory, for tests and runs without a database. */
export class InMemoryAcknowledgementLog extends AcknowledgementLog {
  private rows: Acknowledgement[] = [];
  acknowledge(ack: NewAcknowledgement) {
    const existing = this.rows.find((r) => r.ticket === ack.ticket && r.lineUserId === ack.lineUserId);
    if (existing) return Promise.resolve({ ack: existing, created: false });
    const row = { id: this.rows.length + 1, ...ack };
    this.rows.push(row);
    return Promise.resolve({ ack: row, created: true });
  }
  recent(limit: number) {
    return Promise.resolve([...this.rows].reverse().slice(0, limit));
  }
}
