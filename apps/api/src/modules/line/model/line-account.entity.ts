import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';

// Mirrors migration 1797600000000-create-line-accounts.

@Entity('line_accounts')
export class LineAccountEntity {
  @PrimaryGeneratedColumn('identity', { name: 'id', type: 'bigint', generatedIdentity: 'ALWAYS' })
  id!: string;

  @Column({ name: 'workspace_id', type: 'bigint' })
  workspaceId!: string;

  @Column({ name: 'name', type: 'text' })
  name!: string;

  @Column({ name: 'created_at', type: 'timestamptz', insert: false })
  createdAt!: Date;
}
