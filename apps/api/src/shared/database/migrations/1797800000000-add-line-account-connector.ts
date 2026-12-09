import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Who connected each LINE account and when (the person whose phone scanned the QR): they and the owner may end or
 * replace that connection. Both NULL when nobody is connected or it was connected before this was recorded; a
 * deleted user leaves connected_at with no one (SET NULL). The index serves that SET NULL.
 */
export class AddLineAccountConnector1797800000000 implements MigrationInterface {
  name = 'AddLineAccountConnector1797800000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE line_accounts
        ADD COLUMN connected_by bigint NULL REFERENCES users (id) ON DELETE SET NULL,
        ADD COLUMN connected_at timestamptz NULL,
        ADD CONSTRAINT line_accounts_connector_check CHECK (connected_by IS NULL OR connected_at IS NOT NULL)`);
    await queryRunner.query(
      'CREATE INDEX line_accounts_connected_by_idx ON line_accounts (connected_by) WHERE connected_by IS NOT NULL',
    );
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP INDEX line_accounts_connected_by_idx');
    await queryRunner.query(`
      ALTER TABLE line_accounts
        DROP CONSTRAINT line_accounts_connector_check,
        DROP COLUMN connected_at,
        DROP COLUMN connected_by`);
  }
}
