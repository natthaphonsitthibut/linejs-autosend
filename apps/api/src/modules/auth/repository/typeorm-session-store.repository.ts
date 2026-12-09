import type { DataSource } from 'typeorm';
import type { User } from '#modules/auth/model/session.js';
import { UserEntity, UserSessionEntity } from '#modules/auth/model/user.entity.js';
import { SessionStore } from '#modules/auth/port/session-store.port.js';

/** user_sessions: one row per logged-in browser, found by the hash of its cookie. */
export class TypeOrmSessionStore extends SessionStore {
  constructor(private readonly db: DataSource) {
    super();
  }
  async create(userId: number, tokenHash: string, expiresAt: Date) {
    await this.db.getRepository(UserSessionEntity).insert({ userId: String(userId), tokenHash, expiresAt });
  }
  async userOf(tokenHash: string, now: Date): Promise<User | null> {
    const row = await this.db
      .getRepository(UserSessionEntity)
      .createQueryBuilder('s')
      .innerJoin(UserEntity, 'u', 'u.id = s.user_id')
      .select(['s.id AS id', 's.expires_at AS expires_at', 'u.id AS user_id', 'u.email AS email'])
      .where('s.token_hash = :tokenHash', { tokenHash })
      .getRawOne<{ id: string; expires_at: Date; user_id: string; email: string }>();
    if (!row) return null;
    if (row.expires_at.getTime() <= now.getTime()) {
      await this.db.getRepository(UserSessionEntity).delete({ id: row.id });
      return null;
    }
    return { id: Number(row.user_id), email: row.email };
  }
  async remove(tokenHash: string) {
    await this.db.getRepository(UserSessionEntity).delete({ tokenHash });
  }
}
