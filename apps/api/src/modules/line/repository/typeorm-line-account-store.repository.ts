import { type DataSource, QueryFailedError } from 'typeorm';
import { defaultAccountName, type LineAccount } from '#modules/line/model/line-account.js';
import { LineAccountEntity } from '#modules/line/model/line-account.entity.js';
import { LineAccountStore } from '#modules/line/port/line-account-store.port.js';

const toAccount = (r: {
  id: string;
  workspace_id?: string;
  workspaceId?: string;
  name: string;
}): LineAccount => ({
  id: Number(r.id),
  workspaceId: Number(r.workspaceId ?? r.workspace_id),
  name: r.name,
});

/**
 * line_accounts. Creating locks the team's row so two requests cannot both pass the limit; removing an account a
 * round still sends from fails on the foreign key (NO ACTION, so purging a whole team still cascades).
 */
export class TypeOrmLineAccountStore extends LineAccountStore {
  constructor(private readonly db: DataSource) {
    super();
  }
  create(workspaceId: number, name: string | null, limit: number) {
    return this.db.transaction(async (m): Promise<LineAccount | 'limit'> => {
      await m.query('SELECT id FROM workspaces WHERE id = $1 FOR UPDATE', [workspaceId]);
      const count = await m.countBy(LineAccountEntity, { workspaceId: String(workspaceId) });
      if (count >= limit) return 'limit';
      const row = await m.save(
        m.create(LineAccountEntity, {
          workspaceId: String(workspaceId),
          name: name ?? defaultAccountName(count + 1),
        }),
      );
      return toAccount(row);
    });
  }
  async list(workspaceId: number) {
    const rows = await this.db.manager.find(LineAccountEntity, {
      where: { workspaceId: String(workspaceId) },
      order: { id: 'ASC' },
    });
    return rows.map(toAccount);
  }
  async get(workspaceId: number, id: number) {
    const row = await this.db.manager.findOneBy(LineAccountEntity, {
      id: String(id),
      workspaceId: String(workspaceId),
    });
    return row ? toAccount(row) : null;
  }
  async live() {
    const rows = await this.db.query<{ id: string; workspace_id: string; name: string }[]>(
      `SELECT a.id, a.workspace_id, a.name FROM line_accounts a
         JOIN workspaces w ON w.id = a.workspace_id AND w.deleted_at IS NULL
        ORDER BY a.id`,
    );
    return rows.map(toAccount);
  }
  async oldest() {
    const [row] = await this.db.query<{ id: string; workspace_id: string; name: string }[]>(
      `SELECT a.id, a.workspace_id, a.name FROM line_accounts a
         JOIN workspaces w ON w.id = a.workspace_id AND w.deleted_at IS NULL
        ORDER BY w.id, a.id LIMIT 1`,
    );
    return row ? toAccount(row) : null;
  }
  async rename(workspaceId: number, id: number, name: string) {
    const result = await this.db.manager.update(
      LineAccountEntity,
      { id: String(id), workspaceId: String(workspaceId) },
      { name },
    );
    return result.affected === 1 ? this.get(workspaceId, id) : null;
  }
  async remove(workspaceId: number, id: number) {
    try {
      const result = await this.db.manager.delete(LineAccountEntity, {
        id: String(id),
        workspaceId: String(workspaceId),
      });
      return result.affected === 1;
    } catch (error) {
      // 23503: a round still refers to it.
      if (error instanceof QueryFailedError && (error.driverError as { code?: string }).code === '23503')
        return 'in-use';
      throw error;
    }
  }
}
