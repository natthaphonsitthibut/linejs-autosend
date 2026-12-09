import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';
import type { DeliveryStatus, Trigger } from './delivery.js';

// Mirrors migration 1796900000000-create-schedules.

@Entity('deliveries')
export class DeliveryEntity {
  @PrimaryGeneratedColumn('identity', { name: 'id', type: 'bigint', generatedIdentity: 'ALWAYS' })
  id!: string;

  @Column({ name: 'workspace_id', type: 'bigint', nullable: true })
  workspaceId!: string | null;

  @Column({ name: 'line_account_id', type: 'bigint', nullable: true })
  lineAccountId!: string | null;

  @Column({ name: 'run_key', type: 'text' })
  runKey!: string;

  @Column({ name: 'schedule_id', type: 'integer', nullable: true })
  scheduleId!: number | null;

  @Column({ name: 'schedule_name', type: 'text' })
  scheduleName!: string;

  @Column({ name: 'trigger', type: 'text' })
  trigger!: Trigger;

  @Column({ name: 'group_id', type: 'text' })
  groupId!: string;

  @Column({ name: 'group_name', type: 'text' })
  groupName!: string;

  @Column({ name: 'body', type: 'text' })
  body!: string;

  @Column({ name: 'status', type: 'text' })
  status!: DeliveryStatus;

  @Column({ name: 'receipt', type: 'text', nullable: true })
  receipt!: string | null;

  @Column({ name: 'note', type: 'text', nullable: true })
  note!: string | null;

  @Column({ name: 'checked_at', type: 'timestamptz', nullable: true })
  checkedAt!: Date | null;

  @Column({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @Column({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date;
}
