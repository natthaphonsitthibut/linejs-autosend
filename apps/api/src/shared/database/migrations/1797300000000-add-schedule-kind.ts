import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * One-time rounds. `kind` weekly (every existing round, the default) or once; a once round has its `date` and no
 * weekdays, a weekly round has weekdays and no date. The old weekday CHECK becomes part of the per-kind CHECK.
 * Down removes the one-time rounds (their targets cascade; their delivery history stays) and restores the old shape.
 */
export class AddScheduleKind1797300000000 implements MigrationInterface {
  name = 'AddScheduleKind1797300000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE schedules
        ADD COLUMN kind text NOT NULL DEFAULT 'weekly' CHECK (kind IN ('weekly', 'once')),
        ADD COLUMN date date NULL,
        DROP CONSTRAINT schedules_days_check,
        ADD CONSTRAINT schedules_kind_days_check CHECK (
          days <@ '{0,1,2,3,4,5,6}' AND (
            (kind = 'weekly' AND date IS NULL AND cardinality(days) BETWEEN 1 AND 7)
            OR (kind = 'once' AND date IS NOT NULL AND cardinality(days) = 0)
          )
        )`);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DELETE FROM schedules WHERE kind = 'once'`);
    await queryRunner.query(`
      ALTER TABLE schedules
        DROP CONSTRAINT schedules_kind_days_check,
        ADD CONSTRAINT schedules_days_check
          CHECK (cardinality(days) BETWEEN 1 AND 7 AND days <@ '{0,1,2,3,4,5,6}'),
        DROP COLUMN date,
        DROP COLUMN kind`);
  }
}
