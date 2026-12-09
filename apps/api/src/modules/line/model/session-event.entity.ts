import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';
import type { LostReason, SessionEventKind } from './session.js';

// Mirrors migration 1797000000000-create-session-events.

@Entity('session_events')
export class SessionEventEntity {
  @PrimaryGeneratedColumn('identity', { name: 'id', type: 'bigint', generatedIdentity: 'ALWAYS' })
  id!: string;

  /** NULL only for events logged before accounts belonged to teams and not adopted (migration 1797600000000). */
  @Column({ name: 'line_account_id', type: 'bigint', nullable: true })
  lineAccountId!: string | null;

  @Column({ name: 'kind', type: 'text' })
  kind!: SessionEventKind;

  @Column({ name: 'reason_kind', type: 'text', nullable: true })
  reasonKind!: LostReason | null;

  @Column({ name: 'detail', type: 'text', nullable: true })
  detail!: string | null;

  @Column({ name: 'at', type: 'timestamptz' })
  at!: Date;
}
