import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';

// Mirrors migration 1797600000000-create-line-accounts. Secrets are stored sealed (AES-256-GCM, APP_SECRET_KEY).

@Entity('line_oa_channels')
export class OaChannelEntity {
  @PrimaryGeneratedColumn('identity', { name: 'id', type: 'bigint', generatedIdentity: 'ALWAYS' })
  id!: string;

  @Column({ name: 'workspace_id', type: 'bigint' })
  workspaceId!: string;

  @Column({ name: 'name', type: 'text' })
  name!: string;

  @Column({ name: 'channel_secret_sealed', type: 'text' })
  channelSecretSealed!: string;

  @Column({ name: 'access_token_sealed', type: 'text', nullable: true })
  accessTokenSealed!: string | null;

  @Column({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date;
}
