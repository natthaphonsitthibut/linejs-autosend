import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Who pressed "รับทราบ" under a case card in a LINE group (the OA's postback). One row per (case, person): the unique
 * key also settles two presses that race. Only the name LINE shows is kept about the person; no FK (cases and
 * groups live in LINE, not here).
 */
export class CreateCaseAcknowledgements1797200000000 implements MigrationInterface {
  name = 'CreateCaseAcknowledgements1797200000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE case_acknowledgements (
        id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        ticket text NOT NULL CHECK (length(ticket) BETWEEN 1 AND 40),
        group_id text NOT NULL CHECK (length(group_id) BETWEEN 1 AND 100),
        line_user_id text NOT NULL CHECK (length(line_user_id) BETWEEN 1 AND 100),
        display_name text NOT NULL CHECK (length(display_name) BETWEEN 1 AND 100),
        at timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT case_acknowledgements_ticket_user_key UNIQUE (ticket, line_user_id)
      )`);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE case_acknowledgements');
  }
}
