// Enforces the four layers in src/modules/<module>/: controller (resource) → service → gateway / repository,
// with port/ dto/ model/ as contracts. Runs in `pnpm lint`.
// Usage: node scripts/check-layers.mjs [path/to/src/modules]
// Exception: put `// layer-allow: <reason> until YYYY-MM-DD by <approver>` at the end of
// the offending line. Expired or incomplete exceptions fail.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const MODULES = resolve(process.argv[2] ?? join(dirname(fileURLToPath(import.meta.url)), '../src/modules'));

const ALLOWED = {
  controller: ['service', 'dto'],
  service: ['service', 'port', 'model', 'dto'],
  port: ['model'],
  repository: ['port', 'model'],
  gateway: ['port', 'model', 'dto'],
  dto: ['model'],
  model: ['model'],
};
const LAYERS = Object.keys(ALLOWED);
// Specs may also use domain types and errors, and the fakes that extend a port.
const SPEC_EXTRA = ['model', 'repository', 'gateway'];
const FAKE_FILE = /^(in-memory|fake)-[\w-]+\.(repository|gateway)\.js$/;
const PORT_FIX = 'inject the abstract class from port/ and bind the implementation in the module file';
const FIX = {
  'model->dto':
    'keep model/ free of HTTP shapes: let the function infer its type, and annotate it with the dto type in service/',
  'controller->repository': 'call a service/ use case instead',
  'controller->model': 'return a dto/ type from a service/ use case instead of an entity',
  'repository->service': 'repositories only read and write; move the rule into service/',
  'service->repository': PORT_FIX,
  'service->gateway': PORT_FIX,
};
const ALLOW = /\/\/\s*layer-allow:\s*(.+?)\s+until\s+(\d{4}-\d{2}-\d{2})\s+by\s+(\S+)/;
const CLASS_DECL =
  /^\s*(?:export\s+)?(?:default\s+)?(abstract\s+)?class\s+(\w+)(?:<[^>{]*>)?(?:\s+extends\s+(\w+))?/;
const DOUBLE_CAST = /\bas\s+unknown\s+as\b/;
const IMPORT_NAMED = /import\s+(?:type\s+)?\{([^}]*)\}\s*from\s*['"]([^'"]+)['"]/g;
const today = new Date().toISOString().slice(0, 10);

// `#modules/*` mirrors the subpath import in package.json; relative imports resolve from the file.
const resolveImport = (file, spec) =>
  spec.startsWith('#modules/') ? join(MODULES, spec.slice('#modules/'.length)) : resolve(dirname(file), spec);

const walk = (dir) =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? walk(path) : [path];
  });

const errors = [];
if (!existsSync(MODULES)) errors.push(`${MODULES}: not found`);

for (const mod of existsSync(MODULES) ? readdirSync(MODULES) : []) {
  const root = join(MODULES, mod);
  if (!statSync(root).isDirectory()) continue;

  for (const entry of readdirSync(root)) {
    const isDir = statSync(join(root, entry)).isDirectory();
    const hasCode = isDir && walk(join(root, entry)).some((f) => f.endsWith('.ts'));
    if (hasCode && !LAYERS.includes(entry)) {
      const hint = entry === 'entity' || entry === 'entities' ? ' (entities go in model/)' : '';
      errors.push(`${mod}/${entry}/: not a layer; use one of ${LAYERS.join(', ')}${hint}`);
    }
    if (!isDir && entry !== `${mod}.module.ts`) {
      errors.push(
        `${mod}/${entry}: only ${mod}.module.ts sits at the module root; move it into a layer folder`,
      );
    }
  }

  for (const file of walk(root).filter((f) => f.endsWith('.ts'))) {
    const rel = relative(root, file).split(sep);
    if (rel.length < 2 || !LAYERS.includes(rel[0])) continue;
    const layer = rel[0];
    const name = rel.at(-1);
    const isSpec = name.endsWith('.spec.ts');
    const source = readFileSync(file, 'utf8');
    const targetOf = (spec) => relative(root, resolveImport(file, spec)).split(sep);

    if (layer === 'service' && /^[a-z]+\.service(\.spec)?\.ts$/.test(name)) {
      errors.push(
        `${mod}/service/${name}: name the service after one feature (<verb>-<noun>.service.ts, e.g. create-${mod}.service.ts)`,
      );
    }

    // Names imported from this module's port/: the only valid base classes for adapters.
    const portNames = new Set(
      [...source.matchAll(IMPORT_NAMED)]
        .filter((m) => targetOf(m[2])[0] === 'port')
        .flatMap((m) =>
          m[1]
            .split(',')
            .map((n) =>
              n
                .replace(/^\s*type\s+/, '')
                .trim()
                .split(/\s+as\s+/)
                .at(-1),
            )
            .filter(Boolean),
        ),
    );

    source.split('\n').forEach((line, i) => {
      const where = `${mod}/${rel.join('/')}:${i + 1}`;
      const fail = (message) => {
        const allow = line.match(ALLOW);
        if (allow && allow[2] >= today) return;
        errors.push(
          allow
            ? `${where}: layer-allow expired on ${allow[2]}; fix it or renew with approval`
            : `${where}: ${message}`,
        );
      };

      const decl = line.match(CLASS_DECL);
      if (isSpec) {
        if (decl || /=\s*class\b/.test(line))
          fail(
            'no class declarations in specs; use a fake from repository/ or gateway/ (in-memory-*.repository.ts, fake-*.gateway.ts) or a real error class from model/',
          );
        if (DOUBLE_CAST.test(line))
          fail(
            `no double cast through \`unknown\` in specs; pass a fake that extends the abstract class in ${mod}/port/ so the compiler checks it`,
          );
      } else if (decl) {
        const [, abstract, cls, base] = decl;
        if (abstract && layer !== 'port')
          fail(
            `abstract class ${cls} belongs in ${mod}/port/; repository/ and gateway/ hold the classes that extend it`,
          );
        if (!abstract && layer === 'port')
          fail(`port/ holds only abstract classes and types; move ${cls} to repository/ or gateway/`);
        if (!abstract && (layer === 'repository' || layer === 'gateway') && !(base && portNames.has(base)))
          fail(
            `${cls} must extend an abstract class imported from ${mod}/port/ (put the contract there; the real class and its fake both extend it)`,
          );
      }

      const m = line.match(/from\s+['"]((?:\.|#modules\/)[^'"]+)['"]/);
      if (!m) return;
      const target = targetOf(m[1]);
      const to = target[0];
      if (to === '..' || to === layer || !LAYERS.includes(to)) return;
      if (ALLOWED[layer].includes(to)) return;
      if (isSpec && SPEC_EXTRA.includes(to)) {
        if (to === 'model' || FAKE_FILE.test(target.at(-1) ?? '')) return;
        fail(
          `specs import only fakes from ${to}/ (in-memory-*.repository.ts, fake-*.gateway.ts), not ${m[1]}`,
        );
        return;
      }
      const fix = FIX[`${layer}->${to}`] ?? `${layer}/ may import only ${ALLOWED[layer].join(', ')}`;
      fail(`${layer}/ must not import ${to}/ (${m[1]}); ${fix}`);
    });
  }
}

if (errors.length) {
  console.error(`Layer check failed:\n  ${errors.join('\n  ')}`);
  process.exit(1);
}
console.log('Layer check passed.');
