import type { User } from '#modules/auth/model/session.js';
import { SessionStore } from '#modules/auth/port/session-store.port.js';
import type { UserStore } from '#modules/auth/port/user-store.port.js';

/** Sessions in memory, over the in-memory accounts. */
export class InMemorySessionStore extends SessionStore {
  private rows: { userId: number; tokenHash: string; expiresAt: Date }[] = [];
  constructor(private readonly users: UserStore) {
    super();
  }
  create(userId: number, tokenHash: string, expiresAt: Date) {
    this.rows.push({ userId, tokenHash, expiresAt });
    return Promise.resolve();
  }
  async userOf(tokenHash: string, now: Date): Promise<User | null> {
    const row = this.rows.find((r) => r.tokenHash === tokenHash);
    if (!row) return null;
    if (row.expiresAt.getTime() <= now.getTime()) {
      this.rows = this.rows.filter((r) => r !== row);
      return null;
    }
    return this.users.byId(row.userId);
  }
  remove(tokenHash: string) {
    this.rows = this.rows.filter((r) => r.tokenHash !== tokenHash);
    return Promise.resolve();
  }
}
