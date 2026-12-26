// Toutes les vérifications, l'une après l'autre : node tools/verifier.mjs [api|web|backoffice|mobile]
// Les tests de bout en bout de l'API demandent « docker compose up -d --wait ».
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const STEPS = [
  ['structure', '.', 'node tools/structure.mjs'],
  ['api', 'apps/api', 'npx tsc --noEmit'],
  ['api', 'apps/api', 'npm run lint'],
  ['api', 'apps/api', 'npm test'],
  ['api', 'apps/api', 'npm run test:e2e'],
  ['web', 'apps/web', 'npm run typecheck'],
  ['web', 'apps/web', 'npm test'],
  ['backoffice', 'apps/backoffice', 'npx tsc --noEmit'],
  ['backoffice', 'apps/backoffice', 'npm run lint'],
  ['mobile', 'apps/mobile', 'flutter analyze'],
  ['mobile', 'apps/mobile', 'flutter test'],
];
const only = process.argv[2];
if (only && !STEPS.some(([part]) => part === only)) {
  console.error(`Partie inconnue : ${only}. Choix : ${[...new Set(STEPS.map(([p]) => p))].join(', ')}.`);
  process.exit(2);
}
const failed = [];
for (const [part, dir, command] of STEPS) {
  if (only && part !== only && part !== 'structure') continue;
  console.log(`\n▶ ${part} : ${command}`);
  const { status } = spawnSync(command, { cwd: `${root}/${dir}`, shell: true, stdio: 'inherit' });
  if (status !== 0) failed.push(`${part} : ${command}`);
}
console.log(failed.length ? `\n✖ En échec :\n- ${failed.join('\n- ')}` : '\n✔ Tout est bon.');
process.exit(failed.length ? 1 : 0);
