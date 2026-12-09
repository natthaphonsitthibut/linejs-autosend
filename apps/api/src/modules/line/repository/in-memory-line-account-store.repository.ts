import { defaultAccountName, type LineAccount } from '#modules/line/model/line-account.js';
import { LineAccountStore } from '#modules/line/port/line-account-store.port.js';

/**
 * Accounts in memory (every team counts as live). `inUse` tells whether a round sends from an account: wire it to the
 * in-memory rounds so removing behaves like the database's foreign key.
 */
export class InMemoryLineAccountStore extends LineAccountStore {
  private rows: LineAccount[] = [];
  private next = 1;
  constructor(
    private readonly inUse: (accountId: number) => Promise<boolean> = () => Promise.resolve(false),
  ) {
    super();
  }
  create(workspaceId: number, name: string | null, limit: number) {
    const mine = this.rows.filter((r) => r.workspaceId === workspaceId);
    if (mine.length >= limit) return Promise.resolve<LineAccount | 'limit'>('limit');
    const row = { id: this.next++, workspaceId, name: name ?? defaultAccountName(mine.length + 1) };
    this.rows.push(row);
    return Promise.resolve<LineAccount | 'limit'>({ ...row });
  }
  list(workspaceId: number) {
    return Promise.resolve(this.rows.filter((r) => r.workspaceId === workspaceId).map((r) => ({ ...r })));
  }
  get(workspaceId: number, id: number) {
    const row = this.rows.find((r) => r.id === id && r.workspaceId === workspaceId);
    return Promise.resolve(row ? { ...row } : null);
  }
  live() {
    return Promise.resolve(this.rows.map((r) => ({ ...r })));
  }
  oldest() {
    const first = [...this.rows].sort((a, b) => a.workspaceId - b.workspaceId || a.id - b.id)[0];
    return Promise.resolve(first ? { ...first } : null);
  }
  rename(workspaceId: number, id: number, name: string) {
    const row = this.rows.find((r) => r.id === id && r.workspaceId === workspaceId);
    if (row) row.name = name;
    return Promise.resolve(row ? { ...row } : null);
  }
  async remove(workspaceId: number, id: number) {
    const row = this.rows.find((r) => r.id === id && r.workspaceId === workspaceId);
    if (!row) return false;
    if (await this.inUse(id)) return 'in-use';
    this.rows = this.rows.filter((r) => r !== row);
    return true;
  }
}
