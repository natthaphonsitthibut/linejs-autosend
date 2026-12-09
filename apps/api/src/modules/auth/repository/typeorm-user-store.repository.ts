import type { DataSource } from 'typeorm';
import { UserEntity } from '#modules/auth/model/user.entity.js';
import { UserStore } from '#modules/auth/port/user-store.port.js';

/** users: the unique e-mail key decides a sign-up race (the loser gets null). */
export class TypeOrmUserStore extends UserStore {
  constructor(private readonly db: DataSource) {
    super();
  }
  async create(email: string, passwordHash: string) {
    const result = await this.db
      .createQueryBuilder()
      .insert()
      .into(UserEntity)
      .values({ email, passwordHash })
      .orIgnore()
      .returning(['id'])
      .execute();
    const row = (result.raw as { id: string }[])[0];
    return row ? { id: Number(row.id), email } : null;
  }
  async byId(id: number) {
    const row = await this.db.getRepository(UserEntity).findOneBy({ id: String(id) });
    return row ? { id: Number(row.id), email: row.email } : null;
  }
  async withPassword(email: string) {
    const row = await this.db.getRepository(UserEntity).findOneBy({ email });
    return row ? { user: { id: Number(row.id), email: row.email }, passwordHash: row.passwordHash } : null;
  }
}
