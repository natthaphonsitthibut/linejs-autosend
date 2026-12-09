import { mkdirSync } from 'node:fs';
import { access, mkdir, rename, rm } from 'node:fs/promises';
import { join } from 'node:path';
import type { LineGateway } from '#modules/line/port/line-gateway.port.js';
import { LineGateways } from '#modules/line/port/line-gateways.port.js';
import { type CliEnv, cliInvoke, cliSpawn, LinejsGateway, profilePath } from './linejs-cli.gateway.js';
import { LinejsSdk, LinejsSdkGateway } from './linejs-sdk.gateway.js';

const exists = (path: string) =>
  access(path).then(
    () => true,
    () => false,
  );

/**
 * The real LINE, one LINEJS gateway per account over `<dataDir>/line-accounts/<id>/line-session.json` (folder 0700,
 * file 0600): the SDK in this server, or the CLI with LINE_DRIVER=cli (both read the same file).
 */
export class LinejsGateways extends LineGateways {
  private readonly made = new Map<number, LineGateway>();
  constructor(
    private readonly dataDir: string,
    private readonly driver: 'sdk' | 'cli',
    private readonly cliEnv: CliEnv,
  ) {
    super();
    // The session files are LINE logins: owner-only folders and files, never committed.
    process.umask(0o077);
    mkdirSync(dataDir, { recursive: true, mode: 0o700 });
  }
  private dirOf(accountId: number) {
    return join(this.dataDir, 'line-accounts', String(accountId));
  }
  for(accountId: number): LineGateway {
    let line = this.made.get(accountId);
    if (!line) {
      const dir = this.dirOf(accountId);
      mkdirSync(dir, { recursive: true, mode: 0o700 });
      const profile = profilePath(dir);
      line =
        this.driver === 'sdk'
          ? new LinejsSdkGateway(new LinejsSdk(profile))
          : new LinejsGateway(cliInvoke(profile, this.cliEnv), cliSpawn(profile, this.cliEnv));
      this.made.set(accountId, line);
    }
    return line;
  }
  async forget(accountId: number) {
    await this.made.get(accountId)?.logout();
    this.made.delete(accountId);
    await rm(this.dirOf(accountId), { recursive: true, force: true });
  }
  async adoptLegacy(accountId: number) {
    const legacy = profilePath(this.dataDir);
    const target = profilePath(this.dirOf(accountId));
    if (!(await exists(legacy)) || (await exists(target))) return false;
    await mkdir(this.dirOf(accountId), { recursive: true, mode: 0o700 });
    await rename(legacy, target);
    return true;
  }
}
