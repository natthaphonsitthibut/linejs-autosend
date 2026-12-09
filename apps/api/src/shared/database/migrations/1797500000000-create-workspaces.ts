import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Teams (workspaces): members with one role each (exactly one owner, by a partial unique index), invitations kept by
 * the SHA-256 of their link (one pending per e-mail per team) and a 30-day bin (`deleted_at`). Rounds, deliveries and
 * acknowledgements get `workspace_id` (NULL allowed for now; a later migration makes it NOT NULL) and go with their
 * team (ON DELETE CASCADE, for the purge). Data saved before teams existed moves into a first team for the first user
 * when there is one; otherwise the first team created adopts it.
 */
export class CreateWorkspaces1797500000000 implements MigrationInterface {
  name = 'CreateWorkspaces1797500000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE workspaces (
        id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        name text NOT NULL CHECK (length(name) BETWEEN 1 AND 80),
        created_at timestamptz NOT NULL DEFAULT now(),
        deleted_at timestamptz NULL
      )`);
    await queryRunner.query(`
      CREATE TABLE workspace_members (
        workspace_id bigint NOT NULL REFERENCES workspaces (id) ON DELETE CASCADE,
        user_id bigint NOT NULL REFERENCES users (id) ON DELETE CASCADE,
        role text NOT NULL CHECK (role IN ('owner', 'editor', 'viewer')),
        created_at timestamptz NOT NULL DEFAULT now(),
        PRIMARY KEY (workspace_id, user_id)
      )`);
    await queryRunner.query('CREATE INDEX workspace_members_user_id_idx ON workspace_members (user_id)');
    await queryRunner.query(
      `CREATE UNIQUE INDEX workspace_members_one_owner_key ON workspace_members (workspace_id) WHERE role = 'owner'`,
    );
    await queryRunner.query(`
      CREATE TABLE workspace_invitations (
        id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        workspace_id bigint NOT NULL REFERENCES workspaces (id) ON DELETE CASCADE,
        email text NOT NULL CHECK (email = lower(email) AND length(email) BETWEEN 3 AND 254),
        role text NOT NULL CHECK (role IN ('editor', 'viewer')),
        token_hash text NOT NULL CHECK (token_hash ~ '^[0-9a-f]{64}$'),
        invited_by bigint NULL REFERENCES users (id) ON DELETE SET NULL,
        created_at timestamptz NOT NULL DEFAULT now(),
        expires_at timestamptz NOT NULL,
        accepted_at timestamptz NULL,
        CONSTRAINT workspace_invitations_token_hash_key UNIQUE (token_hash)
      )`);
    await queryRunner.query(
      `CREATE UNIQUE INDEX workspace_invitations_pending_key ON workspace_invitations (workspace_id, email)
         WHERE accepted_at IS NULL`,
    );
    await queryRunner.query(
      'CREATE INDEX workspace_invitations_invited_by_idx ON workspace_invitations (invited_by)',
    );
    for (const table of ['schedules', 'deliveries', 'case_acknowledgements']) {
      await queryRunner.query(
        `ALTER TABLE ${table} ADD COLUMN workspace_id bigint NULL REFERENCES workspaces (id) ON DELETE CASCADE`,
      );
    }
    await queryRunner.query('CREATE INDEX schedules_workspace_id_idx ON schedules (workspace_id)');
    await queryRunner.query('CREATE INDEX deliveries_workspace_id_idx ON deliveries (workspace_id, id)');
    await queryRunner.query(
      'CREATE INDEX case_acknowledgements_workspace_id_idx ON case_acknowledgements (workspace_id, id)',
    );
    // UNIQUE (ticket, line_user_id) becomes per team.
    await queryRunner.query(`
      ALTER TABLE case_acknowledgements
        DROP CONSTRAINT case_acknowledgements_ticket_user_key,
        ADD CONSTRAINT case_acknowledgements_workspace_ticket_user_key
          UNIQUE NULLS NOT DISTINCT (workspace_id, ticket, line_user_id)`);
    await queryRunner.query(`
      WITH first_user AS (SELECT id FROM users ORDER BY id LIMIT 1),
           team AS (INSERT INTO workspaces (name) SELECT 'ทีมของฉัน' FROM first_user RETURNING id)
      INSERT INTO workspace_members (workspace_id, user_id, role)
        SELECT team.id, first_user.id, 'owner' FROM team, first_user`);
    for (const table of ['schedules', 'deliveries', 'case_acknowledgements']) {
      await queryRunner.query(
        `UPDATE ${table} SET workspace_id = (SELECT min(id) FROM workspaces) WHERE workspace_id IS NULL`,
      );
    }
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE case_acknowledgements
        DROP CONSTRAINT case_acknowledgements_workspace_ticket_user_key`);
    // Two teams may each have the same person acknowledging the same case: keep the oldest.
    await queryRunner.query(`
      DELETE FROM case_acknowledgements a USING case_acknowledgements b
        WHERE a.ticket = b.ticket AND a.line_user_id = b.line_user_id AND a.id > b.id`);
    await queryRunner.query(`
      ALTER TABLE case_acknowledgements
        ADD CONSTRAINT case_acknowledgements_ticket_user_key UNIQUE (ticket, line_user_id)`);
    for (const table of ['case_acknowledgements', 'deliveries', 'schedules']) {
      await queryRunner.query(`ALTER TABLE ${table} DROP COLUMN workspace_id`);
    }
    await queryRunner.query('DROP TABLE workspace_invitations');
    await queryRunner.query('DROP TABLE workspace_members');
    await queryRunner.query('DROP TABLE workspaces');
  }
}
