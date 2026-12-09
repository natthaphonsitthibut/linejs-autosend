import type { Schedule, ScheduleInput } from '#modules/schedule/model/schedule.js';
import { ScheduleRepository } from '#modules/schedule/port/schedule-repository.port.js';

const copy = <T>(value: T): T => structuredClone(value);

/** Same behaviour as the Postgres repositories, for service tests (it knows no bin: every team is live). */
export class InMemoryScheduleRepository extends ScheduleRepository {
  private rows: Schedule[] = [];
  private next = 1;
  private sorted(rows: Schedule[]) {
    return copy([...rows].sort((a, b) => a.time.localeCompare(b.time) || a.id - b.id));
  }
  async list(workspaceId: number) {
    return this.sorted(this.rows.filter((r) => r.workspaceId === workspaceId));
  }
  async live() {
    return this.sorted(this.rows);
  }
  async get(workspaceId: number, id: number) {
    return copy(this.rows.find((r) => r.id === id && r.workspaceId === workspaceId) ?? null);
  }
  async create(workspaceId: number, input: ScheduleInput) {
    const row = { ...copy(input), id: this.next++, workspaceId, updatedAt: new Date().toISOString() };
    this.rows.push(row);
    return copy(row);
  }
  async update(workspaceId: number, id: number, input: ScheduleInput) {
    const i = this.rows.findIndex((r) => r.id === id && r.workspaceId === workspaceId);
    if (i < 0) return null;
    this.rows[i] = { ...copy(input), id, workspaceId, updatedAt: new Date().toISOString() };
    return copy(this.rows[i]);
  }
  async remove(workspaceId: number, id: number) {
    const before = this.rows.length;
    this.rows = this.rows.filter((r) => !(r.id === id && r.workspaceId === workspaceId));
    return this.rows.length < before;
  }
  /** Whether a round sends from the account (for the in-memory accounts, like the database's foreign key). */
  usesAccount(accountId: number) {
    return Promise.resolve(this.rows.some((r) => r.lineAccountId === accountId));
  }
  /** Test helper: pretend the round was saved at `iso`. */
  touch(id: number, iso: string) {
    const r = this.rows.find((x) => x.id === id);
    if (r) r.updatedAt = iso;
  }
}
