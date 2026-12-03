// O service worker serve JS, CSS e imagens da cópia offline sem esperar a rede (#41). Isso só é seguro
// se esses arquivos nunca mudarem dentro de uma geração. Esta checagem compara dist/ com uma base
// (padrão: origin/main) e falha quando um arquivo versionado da cópia mudou sem trocar a geração.
// Uso, na raiz: node qa/generation-guard.mjs [base]
import {execFileSync} from 'node:child_process';
import {createRequire} from 'node:module';

const base = process.argv[2] || 'origin/main';
const git = (...args) => execFileSync('git', args, {encoding:'utf8'});
const OfflineGuide = createRequire(import.meta.url)('../dist/offline-model.js');

const scope = 'https://estante.example/';
const files = OfflineGuide.inventory(scope)
  .filter(entry => ['script', 'style', 'image'].includes(entry.kind))
  .map(entry => 'dist/' + new URL(entry.url).pathname.slice(1));

let previous;
try {
  previous = Number(/const generation = (\d+);/.exec(git('show', base + ':dist/offline-model.js'))[1]);
} catch {
  console.log('Trava de geração: base ' + base + ' indisponível; nada a comparar.');
  process.exit(0);
}
const changed = git('diff', '--name-only', base, '--', ...files).split('\n').filter(Boolean);

if (OfflineGuide.generation < previous) {
  console.error(`A geração offline voltou de ${previous} para ${OfflineGuide.generation}.`);
  process.exit(1);
}
if (changed.length && OfflineGuide.generation === previous) {
  console.error('Arquivos da cópia offline mudaram sem trocar a geração (' + previous + '):\n  ' + changed.join('\n  '));
  console.error('Quem já tem a cópia continuaria com a versão antiga. Troque a geração e o ?v= (ver docs/plano-do-changelog.md).');
  process.exit(1);
}
console.log(`Trava de geração: ${changed.length} arquivo(s) versionado(s) mudou/mudaram desde ${base}; geração ${previous} → ${OfflineGuide.generation}.`);
