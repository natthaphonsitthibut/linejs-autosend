import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Wrong passwords per e-mail (known or not), for the login lock: one row per e-mail, counted by an UPSERT. The e-mail
 * is stored lower-case like users.email; no FK (unknown e-mails count too). A successful login deletes the row.
 */
export class CreateLoginAttempts1797700000000 implements MigrationInterface {
  name = 'CreateLoginAttempts1797700000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE login_attempts (
        email text PRIMARY KEY CHECK (email = lower(email) AND length(email) BETWEEN 1 AND 254),
        failures smallint NOT NULL CHECK (failures >= 1),
        window_started_at timestamptz NOT NULL,
        locked_until timestamptz NULL
      )`);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE login_attempts');
  }
}
