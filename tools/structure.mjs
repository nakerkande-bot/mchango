// Contrôle de la structure du code (docs/genie-logiciel.md). Rien à installer : node tools/structure.mjs
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const problems = [];

const walk = (dir) =>
  readdirSync(join(root, dir), { withFileTypes: true }).flatMap((e) => {
    const path = `${dir}/${e.name}`;
    return e.isDirectory() ? walk(path) : [path];
  });
const read = (path) => readFileSync(join(root, path), 'utf8');

// 1. Un fichier = une responsabilité : 400 lignes au plus.
const MAX_LINES = 400;
const sources = ['apps/api/src', 'apps/web/src', 'apps/backoffice/src', 'apps/mobile/lib']
  .flatMap(walk)
  .filter((f) => /\.(ts|tsx|dart)$/.test(f));
for (const file of sources) {
  if (/\/(i18n|l10n)\//.test(file)) continue; // tables de traduction
  const lines = read(file).trimEnd().split('\n').length;
  if (lines > MAX_LINES) problems.push(`${file} : ${lines} lignes (au plus ${MAX_LINES}). Découpez-le par responsabilité.`);
}

// 2. Modules de l'API : infra et common ne dépendent d'aucun domaine, et aucune boucle.
const api = 'apps/api/src';
const uses = {};
for (const file of walk(api).filter((f) => f.endsWith('.ts') && !f.endsWith('.spec.ts'))) {
  const parts = file.slice(api.length + 1).split('/');
  if (parts.length < 2) continue;
  for (const [, target] of read(file).matchAll(/from '\.\.\/([a-z-]+)\//g)) {
    (uses[parts[0]] ??= new Set()).add(target);
    if (parts[0] === 'infra' || parts[0] === 'common') {
      if (target !== 'infra' && target !== 'common') problems.push(`${file} : « ${parts[0]} » ne dépend pas du domaine « ${target} ».`);
    }
  }
}
const loops = new Set();
const visit = (module, path) => {
  if (path.includes(module)) {
    const loop = path.slice(path.indexOf(module));
    loops.add([...loop].sort().join(', '));
    return;
  }
  for (const next of uses[module] ?? []) visit(next, [...path, module]);
};
Object.keys(uses).forEach((m) => visit(m, []));
for (const loop of loops) problems.push(`API : dépendance circulaire entre les modules ${loop}.`);

// 3. Chaque application a son propre code : aucune n'importe les fichiers d'une autre.
for (const file of sources) {
  const app = file.split('/')[1];
  for (const [, target] of read(file).matchAll(/(?:from|import)\s*\(?['"](\.[^'"]+)['"]/g)) {
    const inside = relative(join(root, 'apps', app), join(root, file, '..', target));
    if (inside.split(sep)[0] === '..') problems.push(`${file} : importe « ${target} », hors de son application.`);
  }
}

// 4. Web : les pièces communes ne dépendent d'aucune fonctionnalité.
for (const file of sources.filter((f) => /^apps\/web\/src\/(components|lib)\//.test(f))) {
  if (/from ['"](@\/|(\.\.\/)+)features\//.test(read(file))) problems.push(`${file} : une pièce commune ne dépend pas d'une fonctionnalité.`);
}

// 5. Une seule famille d'icônes : Phosphor, choisie dans un seul fichier par application.
for (const file of sources) {
  const code = read(file);
  if (/^apps\/mobile\//.test(file) && !file.endsWith('/app_icons.dart') && /(?<!App|Duo)\bIcons\.|\bIconData\(/.test(code)) {
    problems.push(`${file} : utilisez AppIcons ou DuoIcons (lib/ui/app_icons.dart).`);
  }
  if (/^apps\/(web|backoffice)\//.test(file) && !file.endsWith('/components/icons.tsx') && /@phosphor-icons/.test(code)) {
    problems.push(`${file} : passez par components/icons.tsx pour les icônes.`);
  }
}

// 6. Migrations : numéros uniques, sans trou.
const numbers = readdirSync(join(root, 'db')).filter((f) => /^\d{3}_.*\.sql$/.test(f)).map((f) => Number(f.slice(0, 3))).sort((a, b) => a - b);
numbers.forEach((n, i) => {
  if (n !== i + 1) problems.push(`db/ : la migration ${String(i + 1).padStart(3, '0')} manque ou un numéro est en double.`);
});

if (problems.length > 0) {
  console.error(`Structure : ${problems.length} problème(s)\n- ${problems.join('\n- ')}`);
  process.exit(1);
}
console.log(`Structure : ${sources.length} fichiers, ${Object.keys(uses).length} modules d'API, ${numbers.length} migrations. Tout est conforme.`);
