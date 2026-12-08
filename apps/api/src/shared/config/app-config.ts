import { resolve } from 'node:path';

/** Everything the app reads from the environment, read once at startup. Nothing else reads process.env. */
export class AppConfig {
  constructor(
    readonly databaseUrl: string,
    readonly port: number,
    readonly webDir: string,
    readonly dataDir: string,
    /** LINE_FAKE=1: no LINE at all (fake login, groups and sends), for demos and the journeys. */
    readonly lineFake: boolean,
    readonly lineFakeStepMs: number,
    /** The few variables the LINE CLI child process needs (it gets nothing else). */
    readonly cliEnv: { HOME?: string; PATH?: string },
  ) {}

  static fromEnv(env: NodeJS.ProcessEnv = process.env): AppConfig {
    const databaseUrl = env.DATABASE_URL;
    if (!databaseUrl) throw new Error('DATABASE_URL is required (see .env.example)');
    return new AppConfig(
      databaseUrl,
      Number(env.PORT ?? 4314),
      resolve(env.WEB_DIR ?? resolve(import.meta.dirname, '../../../../web/dist/browser')),
      resolve(env.DATA_DIR ?? 'runtime'),
      env.LINE_FAKE === '1',
      Number(env.LINE_FAKE_STEP_MS) || 1500,
      { HOME: env.HOME, PATH: env.PATH },
    );
  }
}
