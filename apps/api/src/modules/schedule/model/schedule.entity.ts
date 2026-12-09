import {
  Column,
  Entity,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryColumn,
  PrimaryGeneratedColumn,
} from 'typeorm';

// Mirrors migration 1796900000000-create-schedules.

@Entity('schedules')
export class ScheduleEntity {
  @PrimaryGeneratedColumn('identity', { name: 'id', generatedIdentity: 'ALWAYS' })
  id!: number;

  /** NULL only for rounds saved before teams existed and not adopted yet (migration 1797500000000). */
  @Column({ name: 'workspace_id', type: 'bigint', nullable: true })
  workspaceId!: string | null;

  @Column({ name: 'line_account_id', type: 'bigint', nullable: true })
  lineAccountId!: string | null;

  @Column({ name: 'name', type: 'text' })
  name!: string;

  @Column({ name: 'kind', type: 'text' })
  kind!: 'weekly' | 'once';

  /** YYYY-MM-DD as text (TypeORM reads a date column as a string). */
  @Column({ name: 'date', type: 'date', nullable: true })
  date!: string | null;

  @Column({ name: 'time', type: 'char', length: 5 })
  time!: string;

  @Column({ name: 'days', type: 'smallint', array: true })
  days!: number[];

  @Column({ name: 'enabled', type: 'boolean' })
  enabled!: boolean;

  @Column({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date;

  @OneToMany(() => ScheduleTargetEntity, (t) => t.schedule, { cascade: true })
  targets!: ScheduleTargetEntity[];
}

@Entity('schedule_targets')
export class ScheduleTargetEntity {
  @PrimaryColumn({ name: 'schedule_id', type: 'integer' })
  scheduleId!: number;

  @PrimaryColumn({ name: 'group_id', type: 'text' })
  groupId!: string;

  @Column({ name: 'position', type: 'smallint' })
  position!: number;

  @Column({ name: 'group_name', type: 'text' })
  groupName!: string;

  @Column({ name: 'message', type: 'text' })
  message!: string;

  @ManyToOne(() => ScheduleEntity, (s) => s.targets, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'schedule_id' })
  schedule!: ScheduleEntity;
}
