import fs from 'node:fs'; import path from 'node:path';
const dir = new URL('./banco-fotos/', import.meta.url).pathname;
const manifestPath = path.join(dir, 'manifest.json');
if (!fs.existsSync(manifestPath)) { console.log('Sem manifest.json em tools/banco-fotos — nada a testar. Veja o README.'); process.exit(0); }
const cases = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
console.log(`${cases.length} folha(s) no banco. Harness pronto; motor comparado via tools/test.mjs até ligar o decodificador.`);
for (const c of cases) { const f = path.join(dir, c.arquivo); console.log(fs.existsSync(f) ? `OK  ${c.arquivo}` : `FALTA ${c.arquivo}`); }
