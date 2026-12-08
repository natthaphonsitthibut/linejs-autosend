import type { Schedule, ScheduleInput } from '#modules/schedule/model/schedule.js';
import { ScheduleRepository } from '#modules/schedule/port/schedule-repository.port.js';

const copy = <T>(value: T): T => structuredClone(value);

/** Same behaviour as the Postgres repositories, for service tests. */
export class InMemoryScheduleRepository extends ScheduleRepository {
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
