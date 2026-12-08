// scripts/check-layers.mjs keeps the four layers honest: it must pass on src/modules and fail on each kind of break.
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const script = fileURLToPath(new URL('../scripts/check-layers.mjs', import.meta.url));
const check = async (modules) => {
  try {
    const { stdout } = await promisify(execFile)(process.execPath, [script, ...(modules ? [modules] : [])]);
    return { code: 0, out: stdout };
  } catch (error) {
    return { code: error.code, out: String(error.stderr) };
  }
};
/** Writes a throwaway modules/ tree: { 'shop/service/x.service.ts': 'source', … }. */
function tree(files) {
  const root = mkdtempSync(join(tmpdir(), 'layers-'));
  for (const [path, source] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), source);
  }
  return root;
}
const good = {
  'shop/shop.module.ts': 'export class ShopModule {}',
  'shop/port/shop-repository.port.ts': 'export abstract class ShopRepository {}',
  'shop/repository/typeorm-shop.repository.ts':
    "import { ShopRepository } from '../port/shop-repository.port.js';\nexport class TypeOrmShopRepository extends ShopRepository {}",
  'shop/service/list-shops.service.ts':
    "import { ShopRepository } from '#modules/shop/port/shop-repository.port.js';\nexport class ListShopsService {}",
  'shop/controller/shop.controller.ts':
    "import { ListShopsService } from '../service/list-shops.service.js';\nexport class ShopController {}",
};

test('the real modules follow the layers', async () => {
  const r = await check();
  assert.equal(r.code, 0, r.out);
});

test('a tree that follows the layers passes', async () => {
  assert.equal((await check(tree(good))).code, 0);
});

test('each kind of break fails with a reason', async () => {
  const cases = [
    [
      {
        'shop/controller/bad.controller.ts': "import { X } from '../repository/typeorm-shop.repository.js';",
      },
      'controller/ must not import repository/',
    ],
    [
      {
        'shop/service/bad.service.ts':
          "import { X } from '#modules/shop/repository/typeorm-shop.repository.js';",
      },
      'service/ must not import repository/',
    ],
    [{ 'shop/port/bad.port.ts': 'export class Concrete {}' }, 'port/ holds only abstract classes'],
    [{ 'shop/repository/loose.repository.ts': 'export class Loose {}' }, 'must extend an abstract class'],
    [{ 'shop/entities/shop.entity.ts': 'export class ShopEntity {}' }, 'not a layer'],
    [{ 'shop/helpers.ts': 'export const x = 1;' }, 'only shop.module.ts sits at the module root'],
    [{ 'shop/service/shop.service.ts': 'export class ShopService {}' }, 'name the service after one feature'],
    [{ 'shop/model/shop.ts': "import { X } from '../dto/shop.request.js';" }, 'model/ must not import dto/'],
  ];
  for (const [files, reason] of cases) {
    const r = await check(tree({ ...good, ...files }));
    assert.equal(r.code, 1, reason);
    assert.match(r.out, new RegExp(reason.replace(/[/.]/g, '\\$&')), reason);
  }
});

test('an exception needs a reason, an approver and a date that has not passed', async () => {
  const line = (until) =>
    `import { X } from '../repository/typeorm-shop.repository.js'; // layer-allow: legacy until ${until} by owner`;
  assert.equal(
    (await check(tree({ ...good, 'shop/controller/a.controller.ts': line('2999-01-01') }))).code,
    0,
  );
  const expired = await check(tree({ ...good, 'shop/controller/a.controller.ts': line('2000-01-01') }));
  assert.equal(expired.code, 1);
  assert.match(expired.out, /layer-allow expired/);
});
