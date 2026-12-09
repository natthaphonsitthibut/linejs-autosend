import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';

// Mirrors migration 1797200000000-create-case-acknowledgements.

@Entity('case_acknowledgements')
export class AcknowledgementEntity {
  @PrimaryGeneratedColumn('identity', { name: 'id', type: 'bigint', generatedIdentity: 'ALWAYS' })
  id!: string;

  @Column({ name: 'workspace_id', type: 'bigint', nullable: true })
  workspaceId!: string | null;

  @Column({ name: 'ticket', type: 'text' })
  ticket!: string;

  @Column({ name: 'group_id', type: 'text' })
  groupId!: string;

  @Column({ name: 'line_user_id', type: 'text' })
  lineUserId!: string;

  @Column({ name: 'display_name', type: 'text' })
  displayName!: string;

  @Column({ name: 'at', type: 'timestamptz' })
  at!: Date;
}
