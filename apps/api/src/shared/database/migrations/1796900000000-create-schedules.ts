import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Rounds (schedules) with their target groups and per-group message, and the delivery journal.
 * deliveries (run_key, group_id) is unique: a row is claimed as 'sending' before LINE is called,
 * so one occurrence can never be sent twice to one group.
 */
export class CreateSchedules1796900000000 implements MigrationInterface {
  name = 'CreateSchedules1796900000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE schedules (
        id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        name text NOT NULL CHECK (length(name) BETWEEN 1 AND 80),
        time char(5) NOT NULL CHECK (time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
        days smallint[] NOT NULL CHECK (cardinality(days) BETWEEN 1 AND 7 AND days <@ '{0,1,2,3,4,5,6}'),
        enabled boolean NOT NULL,
        updated_at timestamptz NOT NULL DEFAULT now()
      )`);
    await queryRunner.query(`
      CREATE TABLE schedule_targets (
        schedule_id integer NOT NULL REFERENCES schedules (id) ON DELETE CASCADE,
        group_id text NOT NULL CHECK (group_id ~ '^c[0-9a-f]{32}$'),
        position smallint NOT NULL,
        group_name text NOT NULL,
        message text NOT NULL CHECK (length(message) BETWEEN 1 AND 5000),
        PRIMARY KEY (schedule_id, group_id)
      )`);
    await queryRunner.query(`
      CREATE TABLE deliveries (
        id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        run_key text NOT NULL,
        schedule_id integer,
        schedule_name text NOT NULL,
        trigger text NOT NULL CHECK (trigger IN ('schedule', 'manual')),
        group_id text NOT NULL,
        group_name text NOT NULL,
        body text NOT NULL,
        status text NOT NULL CHECK (status IN ('sending', 'sent', 'failed', 'unknown')),
        receipt text,
        note text,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT deliveries_run_group_key UNIQUE (run_key, group_id)
      )`);
    await queryRunner.query(
      `CREATE INDEX deliveries_sending_idx ON deliveries (status) WHERE status = 'sending'`,
    );
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE deliveries');
    await queryRunner.query('DROP TABLE schedule_targets');
    await queryRunner.query('DROP TABLE schedules');
  }
}
