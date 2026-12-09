import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Accounts people log in with (e-mail + scrypt password hash) and their sessions. E-mails are stored lower-case
 * (CHECK), so the plain unique key is case-insensitive. A session row keeps only the SHA-256 of its cookie token and
 * goes with its user (ON DELETE CASCADE); user_id is indexed for that cascade and for "log out everywhere".
 */
export class CreateUsers1797400000000 implements MigrationInterface {
  name = 'CreateUsers1797400000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE users (
        id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        email text NOT NULL CHECK (email = lower(email) AND length(email) BETWEEN 3 AND 254),
        password_hash text NOT NULL CHECK (password_hash LIKE 'scrypt$%'),
        created_at timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT users_email_key UNIQUE (email)
      )`);
    await queryRunner.query(`
      CREATE TABLE user_sessions (
        id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        user_id bigint NOT NULL REFERENCES users (id) ON DELETE CASCADE,
        token_hash text NOT NULL CHECK (token_hash ~ '^[0-9a-f]{64}$'),
        created_at timestamptz NOT NULL DEFAULT now(),
        expires_at timestamptz NOT NULL,
        CONSTRAINT user_sessions_token_hash_key UNIQUE (token_hash)
      )`);
    await queryRunner.query('CREATE INDEX user_sessions_user_id_idx ON user_sessions (user_id)');
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE user_sessions');
    await queryRunner.query('DROP TABLE users');
  }
}
