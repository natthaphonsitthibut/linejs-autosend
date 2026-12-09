import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * When the owner checked an `unknown` delivery in the group and settled it (arrived → sent, not → failed). NULL for
 * every delivery LINE confirmed or failed on its own. Only a settled row carries it; a failed row sent again
 * clears it.
 */
export class AddDeliveryCheckedAt1797100000000 implements MigrationInterface {
  name = 'AddDeliveryCheckedAt1797100000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE deliveries
        ADD COLUMN checked_at timestamptz,
        ADD CONSTRAINT deliveries_checked_when_settled CHECK (checked_at IS NULL OR status IN ('sent', 'failed'))`);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      'ALTER TABLE deliveries DROP CONSTRAINT deliveries_checked_when_settled, DROP COLUMN checked_at',
    );
  }
}
