// Roda todos os *.test.js de uma pasta. `node --test <pasta>` só funciona até o Node 20,
// e o padrão com asteriscos só a partir do 21; a lista de arquivos funciona em todos.
import { spawnSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { join } from 'node:path';

const dir = process.argv[2];
const files = readdirSync(dir, { recursive: true }).filter(f => f.endsWith('.test.js')).map(f => join(dir, f));
if (!files.length) {
  console.error(`Nenhum teste encontrado em ${dir}`);
  process.exit(1);
}
process.exit(spawnSync(process.execPath, ['--test', ...files], { stdio: 'inherit' }).status ?? 1);
