import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';

// Mirrors migrations 1797600000000-create-line-accounts and 1797800000000-add-line-account-connector.

@Entity('line_accounts')
export class LineAccountEntity {
  @PrimaryGeneratedColumn('identity', { name: 'id', type: 'bigint', generatedIdentity: 'ALWAYS' })
  id!: string;

  @Column({ name: 'workspace_id', type: 'bigint' })
  workspaceId!: string;

  @Column({ name: 'name', type: 'text' })
  name!: string;

  @Column({ name: 'connected_by', type: 'bigint', nullable: true })
  connectedBy!: string | null;

  @Column({ name: 'connected_at', type: 'timestamptz', nullable: true })
  connectedAt!: Date | null;

  @Column({ name: 'created_at', type: 'timestamptz', insert: false })
  createdAt!: Date;
}
