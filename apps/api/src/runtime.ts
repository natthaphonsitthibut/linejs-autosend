import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { FakeLineGateway } from './gateway/fake-line';
import { cliInvoke, cliSpawn, LinejsGateway, profilePath } from './gateway/linejs';

/** Local folder for the LINE session file. Owner-only permissions; never committed. */
export function dataDir() {
  process.umask(0o077);
  const directory = resolve(process.env.DATA_DIR ?? 'runtime');
  mkdirSync(directory, { recursive: true, mode: 0o700 });
  return directory;
}
export function lineGateway() {
  if (process.env.LINE_FAKE === '1')
    return new FakeLineGateway({ stepMs: Number(process.env.LINE_FAKE_STEP_MS) || 1500 });
  const profile = profilePath(dataDir());
  return new LinejsGateway(cliInvoke(profile), cliSpawn(profile));
}
