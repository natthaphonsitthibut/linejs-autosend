import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * LINE accounts belong to teams. `line_accounts` (≤ LINE_ACCOUNTS_PER_WORKSPACE per team, checked by the app under a
 * lock on the team) goes with its team (CASCADE). A round names the account it sends from (`schedules.line_account_id`,
 * NULL = the team's first; NO ACTION, so an account still used cannot be removed, yet purging a team still cascades);
 * a delivery keeps the account it went out from (SET NULL when that account is removed); the connection log is per
 * account (CASCADE). `line_oa_channels`: one OA per team, its channel secret and access token sealed (AES-256-GCM,
 * APP_SECRET_KEY). Every existing team gets "บัญชี LINE 1"; the connection log so far belongs to the oldest team's.
 */
export class CreateLineAccounts1797600000000 implements MigrationInterface {
  name = 'CreateLineAccounts1797600000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE line_accounts (
        id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        workspace_id bigint NOT NULL REFERENCES workspaces (id) ON DELETE CASCADE,
        name text NOT NULL CHECK (length(name) BETWEEN 1 AND 80),
        created_at timestamptz NOT NULL DEFAULT now()
      )`);
    await queryRunner.query('CREATE INDEX line_accounts_workspace_id_idx ON line_accounts (workspace_id)');
    await queryRunner.query(
      'ALTER TABLE schedules ADD COLUMN line_account_id bigint NULL REFERENCES line_accounts (id)',
    );
    await queryRunner.query(
      'ALTER TABLE deliveries ADD COLUMN line_account_id bigint NULL REFERENCES line_accounts (id) ON DELETE SET NULL',
    );
    await queryRunner.query(
      'ALTER TABLE session_events ADD COLUMN line_account_id bigint NULL REFERENCES line_accounts (id) ON DELETE CASCADE',
    );
    await queryRunner.query('CREATE INDEX schedules_line_account_id_idx ON schedules (line_account_id)');
    await queryRunner.query('CREATE INDEX deliveries_line_account_id_idx ON deliveries (line_account_id)');
    await queryRunner.query(
      'CREATE INDEX session_events_account_idx ON session_events (line_account_id, id)',
    );
    await queryRunner.query(`
      CREATE TABLE line_oa_channels (
        id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        workspace_id bigint NOT NULL REFERENCES workspaces (id) ON DELETE CASCADE,
        name text NOT NULL CHECK (length(name) BETWEEN 1 AND 80),
        channel_secret_sealed text NOT NULL CHECK (channel_secret_sealed LIKE 'v1:%'),
        access_token_sealed text NULL CHECK (access_token_sealed LIKE 'v1:%'),
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT line_oa_channels_workspace_id_key UNIQUE (workspace_id)
      )`);
    await queryRunner.query(
      `INSERT INTO line_accounts (workspace_id, name) SELECT id, 'บัญชี LINE 1' FROM workspaces ORDER BY id`,
    );
    await queryRunner.query(`
      UPDATE deliveries d SET line_account_id = a.id
        FROM line_accounts a WHERE a.workspace_id = d.workspace_id`);
    await queryRunner.query(`
      UPDATE session_events SET line_account_id = (
        SELECT a.id FROM line_accounts a JOIN workspaces w ON w.id = a.workspace_id
         WHERE w.deleted_at IS NULL ORDER BY w.id, a.id LIMIT 1)`);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE line_oa_channels');
    // Before accounts there was one log: keep the oldest account's, drop the others.
    await queryRunner.query(`
      DELETE FROM session_events WHERE line_account_id IS DISTINCT FROM (SELECT min(id) FROM line_accounts)`);
    for (const table of ['session_events', 'deliveries', 'schedules'])
      await queryRunner.query(`ALTER TABLE ${table} DROP COLUMN line_account_id`);
    await queryRunner.query('DROP TABLE line_accounts');
  }
}
