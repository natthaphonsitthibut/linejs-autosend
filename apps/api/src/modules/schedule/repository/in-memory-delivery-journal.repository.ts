import type { Claim, Delivery, DeliveryStatus } from '#modules/schedule/model/delivery.js';
import { DeliveryJournal } from '#modules/schedule/port/delivery-journal.port.js';

const copy = <T>(value: T): T => structuredClone(value);

/** Same behaviour as the Postgres journal, for service tests. */
export class InMemoryDeliveryJournal extends DeliveryJournal {
  private rows: Delivery[] = [];
  private next = 1;
  async claim(c: Claim) {
    const now = new Date().toISOString();
    const found = this.rows.find((r) => r.runKey === c.runKey && r.groupId === c.groupId);
    if (found) {
      if (found.status !== 'failed') return false;
      Object.assign(found, { status: 'sending', body: c.body, note: null, checkedAt: null, updatedAt: now });
      return true;
    }
    this.rows.push({
      ...c,
      id: this.next++,
      status: 'sending',
      receipt: null,
      note: null,
      checkedAt: null,
      createdAt: now,
      updatedAt: now,
    });
    return true;
  }
  async finish(
    runKey: string,
    groupId: string,
    status: Exclude<DeliveryStatus, 'sending'>,
    receipt: string | null,
    note: string | null,
  ) {
    const r = this.rows.find((x) => x.runKey === runKey && x.groupId === groupId && x.status === 'sending');
    if (r) Object.assign(r, { status, receipt, note, updatedAt: new Date().toISOString() });
  }
  async started(runKey: string) {
    return this.rows.some((r) => r.runKey === runKey);
  }
  async get(id: number) {
    return copy(this.rows.find((r) => r.id === id) ?? null);
  }
  async recent(limit: number) {
    return copy([...this.rows].reverse().slice(0, limit));
  }
  async check(id: number, arrived: boolean, note: string) {
    const r = this.rows.find((x) => x.id === id && x.status === 'unknown');
    if (!r) return null;
    const now = new Date().toISOString();
    Object.assign(r, { status: arrived ? 'sent' : 'failed', note, checkedAt: now, updatedAt: now });
    return copy(r);
  }
  async settleInterrupted() {
    const stuck = this.rows.filter((r) => r.status === 'sending');
    stuck.forEach((r) =>
      Object.assign(r, {
        status: 'unknown',
        note: 'ระบบหยุดทำงานระหว่างการส่ง โปรดตรวจสอบในกลุ่ม',
        updatedAt: new Date().toISOString(),
      }),
    );
    return stuck.length;
  }
}
