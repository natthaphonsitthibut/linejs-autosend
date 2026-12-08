import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * The log of LINE connections (connected), drops (lost, with why) and the owner disconnecting. Never stores a
 * token: `detail` is a short, cleaned reason. Read newest first through the primary key.
 */
export class CreateSessionEvents1797000000000 implements MigrationInterface {
  name = 'CreateSessionEvents1797000000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE session_events (
        id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        kind text NOT NULL CHECK (kind IN ('connected', 'lost', 'disconnected')),
        reason_kind text CHECK (reason_kind IN ('logged-out', 'revoked', 'unknown')),
        detail text CHECK (length(detail) <= 300),
        at timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT session_events_reason_when_lost CHECK ((kind = 'lost') = (reason_kind IS NOT NULL))
      )`);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE session_events');
  }
}
