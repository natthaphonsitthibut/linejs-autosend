import type { User } from '#modules/auth/model/session.js';
import { UserStore } from '#modules/auth/port/user-store.port.js';

/** Accounts in memory, for tests and runs without a database. */
export class InMemoryUserStore extends UserStore {
  readonly rows: (User & { passwordHash: string })[] = [];
  create(email: string, passwordHash: string) {
    if (this.rows.some((r) => r.email === email)) return Promise.resolve(null);
    const row = { id: this.rows.length + 1, email, passwordHash };
    this.rows.push(row);
    return Promise.resolve({ id: row.id, email });
  }
  byId(id: number) {
    const row = this.rows.find((r) => r.id === id);
    return Promise.resolve(row ? { id: row.id, email: row.email } : null);
  }
  withPassword(email: string) {
    const row = this.rows.find((r) => r.email === email);
    return Promise.resolve(
      row ? { user: { id: row.id, email: row.email }, passwordHash: row.passwordHash } : null,
    );
  }
}
