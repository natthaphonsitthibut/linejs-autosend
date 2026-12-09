// The environment is read once, through one schema: defaults for the optional, a named stop for the broken.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { AppConfig } from '../dist/shared/config/app-config.js';

const url = 'postgres://u@127.0.0.1:5433/db';

test('defaults: port 4314, real LINE, runtime/ for the session, the built console beside the API', () => {
  const c = AppConfig.fromEnv({ DATABASE_URL: url, HOME: '/h', PATH: '/bin', SECRET: 'x' });
  assert.equal(c.databaseUrl, url);
  assert.equal(c.port, 4314);
  assert.equal(c.lineFake, false);
  assert.equal(c.lineFakeStepMs, 1500);
  assert.ok(c.dataDir.endsWith('/runtime'));
  assert.ok(c.webDir.endsWith('/apps/web/dist/browser'));
  // The CLI child process gets HOME and PATH only, never the rest of the environment.
  assert.deepEqual(c.cliEnv, { HOME: '/h', PATH: '/bin' });
});

test('set values are used', () => {
  const c = AppConfig.fromEnv({
    DATABASE_URL: url,
    PORT: '4399',
    WEB_DIR: '/w',
    DATA_DIR: '/d',
    LINE_FAKE: '1',
    LINE_FAKE_STEP_MS: '5',
  });
  assert.deepEqual([c.port, c.webDir, c.dataDir, c.lineFake, c.lineFakeStepMs], [4399, '/w', '/d', true, 5]);
});

test('a missing or broken value stops startup and names the variable', () => {
  assert.throws(() => AppConfig.fromEnv({}), /DATABASE_URL/);
  assert.throws(() => AppConfig.fromEnv({ DATABASE_URL: url, PORT: 'abc' }), /PORT/);
  assert.throws(() => AppConfig.fromEnv({ DATABASE_URL: url, PORT: '70000' }), /PORT/);
  assert.throws(() => AppConfig.fromEnv({ DATABASE_URL: url, LINE_FAKE_STEP_MS: '0' }), /LINE_FAKE_STEP_MS/);
});

test('LINE_DRIVER picks how LINE is reached: the in-process SDK by default, the CLI to fall back', () => {
  assert.equal(AppConfig.fromEnv({ DATABASE_URL: url }).lineDriver, 'sdk');
  assert.equal(AppConfig.fromEnv({ DATABASE_URL: url, LINE_DRIVER: 'cli' }).lineDriver, 'cli');
  assert.throws(() => AppConfig.fromEnv({ DATABASE_URL: url, LINE_DRIVER: 'http' }), /LINE_DRIVER/);
});

test('APP_SECRET_KEY (it seals OA secrets) must be 32 bytes in base64; without it OA settings are off', () => {
  const url = 'postgres://x';
  assert.equal(AppConfig.fromEnv({ DATABASE_URL: url }).appSecretKey, null);
  const key = Buffer.alloc(32, 7).toString('base64');
  assert.equal(AppConfig.fromEnv({ DATABASE_URL: url, APP_SECRET_KEY: key }).appSecretKey?.length, 32);
  assert.throws(
    () => AppConfig.fromEnv({ DATABASE_URL: url, APP_SECRET_KEY: Buffer.alloc(16).toString('base64') }),
    /APP_SECRET_KEY/,
  );
  assert.equal(AppConfig.fromEnv({ DATABASE_URL: url }).lineAccountLimit, 3);
  assert.equal(
    AppConfig.fromEnv({ DATABASE_URL: url, LINE_ACCOUNTS_PER_WORKSPACE: '1' }).lineAccountLimit,
    1,
  );
});
