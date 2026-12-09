import type { MigrationInterface, QueryRunner } from 'typeorm';

const tables = ['workspaces', 'line_accounts', 'line_oa_channels'];

/**
 * Team, LINE account and OA names: 1–50 characters (was 80), like the API. A name already longer stops the
 * migration with the table named instead of cutting it: rename it to 50 characters or fewer and start again.
 */
export class ShortenDisplayNames1797900000000 implements MigrationInterface {
  name = 'ShortenDisplayNames1797900000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await this.limit(queryRunner, 50);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await this.limit(queryRunner, 80);
  }

  private async limit(queryRunner: QueryRunner, max: number) {
    for (const table of tables) {
      const [row] = (await queryRunner.query(
        `SELECT count(*)::int AS n FROM ${table} WHERE length(name) > $1`,
        [max],
      )) as { n: number }[];
      if (row && row.n > 0) throw new Error(`${row.n} name(s) in ${table} are longer than ${max} characters`);
      await queryRunner.query(`
        ALTER TABLE ${table}
          DROP CONSTRAINT ${table}_name_check,
          ADD CONSTRAINT ${table}_name_check CHECK (length(name) BETWEEN 1 AND ${max})`);
    }
  }
}
