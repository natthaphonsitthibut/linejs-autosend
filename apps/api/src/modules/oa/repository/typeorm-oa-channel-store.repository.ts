import type { DataSource } from 'typeorm';
import type { OaChannel } from '#modules/oa/model/oa.js';
import { OaChannelEntity } from '#modules/oa/model/oa-channel.entity.js';
import { OaChannelStore } from '#modules/oa/port/oa-channel-store.port.js';
import { open, seal } from '#shared/crypto/secret-box.js';

/**
 * line_oa_channels: one per team (UNIQUE workspace_id), the channel secret and access token sealed with the app's
 * key. Without the key nothing can be saved, and a stored OA cannot be opened (its webhook is then off).
 */
export class TypeOrmOaChannelStore extends OaChannelStore {
  constructor(
    private readonly db: DataSource,
    private readonly key: Buffer | null,
  ) {
    super();
  }
  private opened(row: OaChannelEntity | null): OaChannel | null {
    if (!row || !this.key) return null;
    const channelSecret = open(this.key, row.channelSecretSealed);
    if (channelSecret === null) return null;
    return {
      id: Number(row.id),
      workspaceId: Number(row.workspaceId),
      name: row.name,
      channelSecret,
      accessToken: row.accessTokenSealed ? open(this.key, row.accessTokenSealed) : null,
    };
  }
  async save(
    workspaceId: number,
    s: { name: string; channelSecret: string | null; accessToken: string | null },
  ): Promise<OaChannel | null> {
    const key = this.key;
    if (!key) return null;
    const repo = this.db.getRepository(OaChannelEntity);
    const found = await repo.findOneBy({ workspaceId: String(workspaceId) });
    if (!found && s.channelSecret === null) return null;
    const row = found ?? repo.create({ workspaceId: String(workspaceId), accessTokenSealed: null });
    row.name = s.name;
    if (s.channelSecret !== null) row.channelSecretSealed = seal(key, s.channelSecret);
    if (s.accessToken !== null) row.accessTokenSealed = seal(key, s.accessToken);
    row.updatedAt = new Date();
    return this.opened(await repo.save(row));
  }
  async forTeam(workspaceId: number) {
    return this.opened(
      await this.db.getRepository(OaChannelEntity).findOneBy({ workspaceId: String(workspaceId) }),
    );
  }
  async live(channelId: number) {
    const row = await this.db
      .getRepository(OaChannelEntity)
      .createQueryBuilder('c')
      .innerJoin('workspaces', 'w', 'w.id = c.workspace_id AND w.deleted_at IS NULL')
      .where('c.id = :channelId', { channelId })
      .getOne();
    return this.opened(row);
  }
  async remove(workspaceId: number) {
    const result = await this.db.getRepository(OaChannelEntity).delete({ workspaceId: String(workspaceId) });
    return result.affected === 1;
  }
}
