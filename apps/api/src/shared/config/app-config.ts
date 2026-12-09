import { resolve } from 'node:path';
import { z } from 'zod';

/** The environment the app reads, checked once at startup: a bad value stops the server with its name. */
const env = z.object({
  DATABASE_URL: z.string({ error: 'DATABASE_URL is required (see .env.example)' }).min(1),
  PORT: z.coerce.number().int().min(0).max(65535).default(4314),
  WEB_DIR: z.string().optional(),
  DATA_DIR: z.string().default('runtime'),
  COOKIE_SECURE: z.string().optional(),
  LINE_DRIVER: z.enum(['sdk', 'cli']).default('sdk'),
  LINE_FAKE: z.string().optional(),
  LINE_OA_CHANNEL_SECRET: z.string().min(1).optional(),
  LINE_OA_ACCESS_TOKEN: z.string().min(1).optional(),
  LINE_FAKE_STEP_MS: z.coerce.number().int().positive().default(1500),
  WORKSPACE_MAX_OWNED: z.coerce.number().int().min(1).default(2),
  WORKSPACE_MAX_JOINED: z.coerce.number().int().min(1).default(5),
  WORKSPACE_MAX_MEMBERS: z.coerce.number().int().min(1).default(5),
  HOME: z.string().optional(),
  PATH: z.string().optional(),
});

/** Teams a person may own and belong to, and people a team may hold. */
export interface TeamLimits {
  owned: number;
  joined: number;
  members: number;
}

/** Everything the app reads from the environment, read once at startup. Nothing else reads process.env. */
export class AppConfig {
  constructor(
    readonly databaseUrl: string,
    readonly port: number,
    readonly webDir: string,
    readonly dataDir: string,
    /** How LINE is reached: the LINEJS SDK inside this server (sdk), or one CLI process per call (cli, fallback). */
    readonly lineDriver: 'sdk' | 'cli',
    /** LINE_FAKE=1: no LINE at all (fake login, groups and sends), for demos and the journeys. */
    readonly lineFake: boolean,
    readonly lineFakeStepMs: number,
    /** The few variables the LINE CLI child process needs (it gets nothing else). */
    readonly cliEnv: { HOME?: string | undefined; PATH?: string | undefined },
    /** The LINE OA: the secret that signs its webhooks (none = OA off) and its Messaging API token. Never logged. */
    readonly oaChannelSecret: string | null = null,
    readonly oaAccessToken: string | null = null,
    /** COOKIE_SECURE=1: the session cookie is sent over HTTPS only (set it when served behind HTTPS). */
    readonly cookieSecure = false,
    readonly workspaceLimits: TeamLimits = { owned: 2, joined: 5, members: 5 },
  ) {}

  static fromEnv(source: NodeJS.ProcessEnv = process.env): AppConfig {
    const parsed = env.safeParse(source);
    if (!parsed.success) {
      const problems = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
      throw new Error(`Invalid environment: ${problems}`);
    }
    const e = parsed.data;
    return new AppConfig(
      e.DATABASE_URL,
      e.PORT,
      resolve(e.WEB_DIR ?? resolve(import.meta.dirname, '../../../../web/dist/browser')),
      resolve(e.DATA_DIR),
      e.LINE_DRIVER,
      e.LINE_FAKE === '1',
      e.LINE_FAKE_STEP_MS,
      { HOME: e.HOME, PATH: e.PATH },
      e.LINE_OA_CHANNEL_SECRET ?? null,
      e.LINE_OA_ACCESS_TOKEN ?? null,
      e.COOKIE_SECURE === '1',
      { owned: e.WORKSPACE_MAX_OWNED, joined: e.WORKSPACE_MAX_JOINED, members: e.WORKSPACE_MAX_MEMBERS },
    );
  }
}
