import { Claim, Delivery, DeliveryStatus } from '../model/delivery';
import { Schedule, ScheduleInput } from '../model/schedule';
import { DeliveryJournal, ScheduleRepository } from '../port/store';

const copy = <T>(value: T): T => structuredClone(value);

/** Same behaviour as the Postgres repositories, for service tests. */
export class InMemorySchedules extends ScheduleRepository {
  private rows: Schedule[] = [];
  private next = 1;
  async list() {
    return copy([...this.rows].sort((a, b) => a.time.localeCompare(b.time) || a.id - b.id));
  }
  async get(id: number) {
    return copy(this.rows.find((r) => r.id === id) ?? null);
  }
  async create(input: ScheduleInput) {
    const row = { ...copy(input), id: this.next++, updatedAt: new Date().toISOString() };
    this.rows.push(row);
    return copy(row);
  }
  async update(id: number, input: ScheduleInput) {
    const i = this.rows.findIndex((r) => r.id === id);
    if (i < 0) return null;
    this.rows[i] = { ...copy(input), id, updatedAt: new Date().toISOString() };
    return copy(this.rows[i]);
  }
  async remove(id: number) {
    const before = this.rows.length;
    this.rows = this.rows.filter((r) => r.id !== id);
    return this.rows.length < before;
  }
  /** Test helper: pretend the round was saved at `iso`. */
  touch(id: number, iso: string) {
    const r = this.rows.find((x) => x.id === id);
    if (r) r.updatedAt = iso;
  }
}

export class InMemoryDeliveries extends DeliveryJournal {
  private rows: Delivery[] = [];
  private next = 1;
  async claim(c: Claim) {
    const now = new Date().toISOString();
    const found = this.rows.find((r) => r.runKey === c.runKey && r.groupId === c.groupId);
    if (found) {
      if (found.status !== 'failed') return false;
      Object.assign(found, { status: 'sending', body: c.body, note: null, updatedAt: now });
      return true;
    }
    this.rows.push({
      ...c,
      id: this.next++,
      status: 'sending',
      receipt: null,
      note: null,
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
