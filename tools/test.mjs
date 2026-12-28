// Testes locais do Kuarahy OMR (node tools/test.mjs) — sem navegador.
// Motor sintético (folha desenhada em pixels), worker simulado e importação.
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const index = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const workerSrc = fs.readFileSync(path.join(ROOT, 'omr-worker.js'), 'utf8');
let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => {
  console.log(`${cond ? 'OK   ' : 'FALHA'} ${name}${cond ? '' : ' — ' + extra}`);
  cond ? pass++ : fail++;
};
function extract(src, name) {
  const start = src.indexOf(`function ${name}(`);
  let i = src.indexOf('{', start), depth = 0, inStr = null, esc = false, lc = false, bc = false;
  for (let j = i; j < src.length; j++) {
    const c = src[j], n = src[j + 1] || '';
    if (lc) { if (c === '\n') lc = false; }
    else if (bc) { if (c === '*' && n === '/') { bc = false; j++; } }
    else if (inStr) { if (esc) esc = false; else if (c === '\\') esc = true; else if (c === inStr) inStr = null; }
    else if (c === '/' && n === '/') { lc = true; j++; }
    else if (c === '/' && n === '*') { bc = true; j++; }
    else if ('"\'`'.includes(c)) inStr = c;
    else if (c === '{') depth++;
    else if (c === '}' && --depth === 0) return src.slice(start, j + 1);
  }
  throw new Error(name);
}

// ---------- folha sintética ----------
const GRID = { uCol1: [0, .0875, .175, .2625, .3516], uCol2: [.6484, .7359, .8234, .9109, 1], radU: .0235, radRow: .42 };
const CORNERS = [{ x: .215, y: .085 }, { x: .785, y: .085 }, { x: .785, y: .915 }, { x: .215, y: .915 }];
function syntheticSheet(seed = 7) {
  const W = 1000, H = 1400, rgba = new Uint8ClampedArray(W * H * 4).fill(255);
  let sd = seed;
  const rnd = () => (sd = (sd * 1664525 + 1013904223) >>> 0) / 4294967296;
  const X0 = CORNERS[0].x * W, Y0 = CORNERS[0].y * H, gW = (CORNERS[2].x - CORNERS[0].x) * W, gH = (CORNERS[2].y - CORNERS[0].y) * H;
  const r = Math.min(GRID.radU * gW, GRID.radRow * gH / 44), truth = [];
  const setPx = (x, y, v) => { if (x < 0 || y < 0 || x >= W || y >= H) return; const i = (y * W + x) * 4; rgba[i] = rgba[i + 1] = rgba[i + 2] = v; };
  // cabeçalho impresso acima da grade (como na folha real): é o que denuncia folha invertida
  for (let y = 36; y < 92; y++) for (let x = Math.floor(X0); x < X0 + gW; x++) if ((x + y) % 9 < 5) setPx(x, y, 70);
  for (let q = 0; q < 90; q++) {
    const uc = q < 45 ? GRID.uCol1 : GRID.uCol2, cy = Y0 + (q % 45) / 44 * gH;
    const t = rnd(), a = Math.floor(rnd() * 5), b = (a + 1 + Math.floor(rnd() * 4)) % 5;
    const marks = t < .04 ? [] : t < .07 ? [a, b] : [a];
    truth.push(marks.length === 0 ? '-' : marks.length === 2 ? 'DUPLA' : 'ABCDE'[a]);
    for (let o = 0; o < 5; o++) {
      const cx = X0 + uc[o] * gW, R = Math.ceil(r + 2);
      for (let y = Math.floor(cy - R); y <= cy + R; y++) for (let x = Math.floor(cx - R); x <= cx + R; x++) {
        const d = Math.hypot(x - cx, y - cy);
        if (marks.includes(o) && d <= r * .88) setPx(x, y, 30);
        else if (Math.abs(d - r) <= 1.2) setPx(x, y, 85);
      }
    }
  }
  return { rgba, W, H, truth };
}
function runCore(qCount = 90, flip = false) {
  const sheet = syntheticSheet();
  let rgba = sheet.rgba;
  if (flip) {
    const out = new Uint8ClampedArray(rgba.length);
    for (let y = 0; y < sheet.H; y++) for (let x = 0; x < sheet.W; x++) {
      const i = (y * sheet.W + x) * 4, j = ((sheet.H - 1 - y) * sheet.W + (sheet.W - 1 - x)) * 4;
      out[j] = rgba[i]; out[j + 1] = rgba[i + 1]; out[j + 2] = rgba[i + 2]; out[j + 3] = 255;
    }
    rgba = out;
  }
  const ctx = vm.createContext({ console, performance });
  vm.runInContext([extract(index, 'createRingContrastTools'), extract(index, 'decideCore'), extract(index, 'createOMREngineCore')].join('\n'), ctx);
  const core = vm.runInContext('createOMREngineCore()', ctx);
  const out = core.handle({
    cmd: 'loadAndRun', rgbaBuffer: rgba.buffer.slice(0), imgW: sheet.W, imgH: sheet.H,
    corners: CORNERS.map(c => ({ ...c })), cornerLocks: [false, false, false, false],
    qCount, dayOffset: 0, key: 'A'.repeat(180), calib: 0, masterCapture: false,
    skipSnap: false, needSnap: true, liveFast: false, enhanceContrastOn: false, manual: {}, wantNorm: true
  }, () => {});
  const marks = (out.results || []).slice(0, qCount).map(r => r.marked);
  const good = marks.filter((m, i) => m === sheet.truth[i]).length;
  return { out, marks, good, truth: sheet.truth };
}
for (const [name, q, flip, min] of [['motor 90 questões', 90, false, 88], ['motor prova curta 30', 30, false, 29],
                                    ['motor prova curta 10', 10, false, 10]]) {
  const r = runCore(q, flip);
  ok(name, r.out.ok && r.good >= min, `${r.good}/${q} ok=${r.out.ok} ${r.out.error || ''}`);
  if (r.out.normBuffer) { const norm=new Uint8Array(r.out.normBuffer), RW=r.out.geoMeta.RW, RH=r.out.geoMeta.RH, paper=r.out.geoMeta.paper;
      const band=(y0,y1)=>{let d=0,n=0;for(let y=y0;y<y1;y+=2)for(let x=RW*.08;x<RW*.92;x+=2){if(norm[y*RW+Math.floor(x)]<paper*.62)d++;n++;}return (d/n).toFixed(3);};
      console.log(`      norm ${RW}x${RH} paper=${paper} topo=${band(0,RH*.024)} fundo=${band(RH*.976,RH)} topoLargo=${band(0,RH*.05)} fundoLargo=${band(RH*.95,RH)}`); }
    console.log(`      ${r.good}/${q} leituras certas edge=${r.out.edgeRatio?.toFixed(2)} cantos=${JSON.stringify(r.out.corners?.map(c=>[+c.x.toFixed(2),+c.y.toFixed(2)]))}`);
}

// ---------- worker externo simulado: ready com versão + leitura igual ----------
{
  const msgs = [];
  const self = { postMessage: m => msgs.push(m) };
  const ctx = vm.createContext({ console, self, performance });
  vm.runInContext(workerSrc, ctx);
  ok('worker ready com versão 6.3.0', msgs[0] && msgs[0].type === 'ready' && msgs[0].version === '6.3.0', JSON.stringify(msgs[0]));
  const sheet = syntheticSheet();
  self.onmessage({ data: {
    cmd: 'loadAndRun', seq: 1, rgbaBuffer: sheet.rgba.buffer.slice(0), imgW: sheet.W, imgH: sheet.H,
    corners: CORNERS.map(c => ({ ...c })), cornerLocks: [false, false, false, false],
    qCount: 90, dayOffset: 0, key: 'A'.repeat(180), calib: 0, masterCapture: false,
    skipSnap: false, needSnap: true, liveFast: false, enhanceContrastOn: false, manual: {}, wantNorm: false
  }});
  const done = msgs.find(m => m.type === 'done');
  const marks = done && done.out.results.slice(0, 90).map(r => r.marked);
  const good = marks ? marks.filter((m, i) => m === sheet.truth[i]).length : 0;
  ok('worker externo lê a folha sintética', !!done && done.out.ok && good >= 88, `${good}/90`);
  const fb = runCore(90, false);
  ok('paridade worker × fallback (mesmas marcas)', JSON.stringify(marks) === JSON.stringify(fb.marks));
}

// ---------- importação ----------
{
  const ctx = vm.createContext({ console, performance });
  vm.runInContext(`
    const DAY_SIZE = 90, TOTAL_QUESTIONS = 180;
    const clamp = (v,a,b) => v<a?a:v>b?b:v;
    const S = { key: 'A'.repeat(180), records: [{ id: 'a1', name: 'Ana', grade: 8, days: [null,null], answers: '-'.repeat(180), key: 'A'.repeat(180) }] };
    ${extract(index, 'validateBackup')}
    ${extract(index, 'normalizeBackupRecord')}
    ${extract(index, 'mergeBackupRecords')}
    const mean = a => a.length ? a.reduce((x,y)=>x+y,0)/a.length : 0;
    ${extract(index, 'recomputeRecordTotals')}
    globalThis.__api = { validateBackup, mergeBackupRecords, recomputeRecordTotals, S };
  `, ctx);
  const { validateBackup, mergeBackupRecords, recomputeRecordTotals } = ctx.__api;
  const base = { format: 'kuarahy-omr-backup', formatVersion: 1, key: 'ABCDE'.repeat(36), records: [] };
  const throws = (name, d) => { try { validateBackup(d); ok(name, false, 'não lançou'); } catch (e) { ok(name, true); } };
  ok('backup válido passa', (() => { try { validateBackup({ ...base, records: [{ id: 'x', name: 'Bia', grade: 7 }] }); return true; } catch { return false; } })());
  throws('gabarito curto demais recusado', { ...base, key: 'ABC' });
  throws('gabarito com letra inválida recusado', { ...base, key: 'ABCDF'.repeat(36) });
  throws('id duplicado recusado', { ...base, records: [{ id: 'x', name: 'A', grade: 1 }, { id: 'x', name: 'B', grade: 2 }] });
  throws('days malformado recusado', { ...base, records: [{ id: 'x', name: 'A', grade: 1, days: [{ grade: 'oi' }] }] });
  throws('respostas inválidas recusadas', { ...base, records: [{ id: 'x', name: 'A', grade: 1, answers: 'ZZZ' }] });
  const merged = mergeBackupRecords([
    { id: 'a1', name: 'Ana', grade: 9 },
    { id: 'b2', name: 'ana', grade: 5 },
    { id: 'c3', name: 'Caio', grade: 6 }
  ]);
  ok('mescla por id atualiza, homônimo não sobrescreve',
     merged.records.length === 3 && merged.conflicts === 1 &&
     merged.records.find(r => r.id === 'a1').grade === 9 &&
     merged.records.filter(r => r.name.toLowerCase() === 'ana').length === 2,
     JSON.stringify(merged.records.map(r => [r.id, r.name, r.grade])));
  const legacy = mergeBackupRecords([{ id: 'old1', name: 'Legado', grade: 7.5, total: 60, ofTotal: 90, answers: 'A'.repeat(90), key: 'A'.repeat(180) }]);
  const legRec = legacy.records.find(r => r.id === 'old1');
  recomputeRecordTotals(legRec);
  ok('backup legado sem days mantém nota na mescla', legRec.grade === 7.5 && legRec.total === 60 && legRec.ofTotal === 90,
     JSON.stringify([legRec.grade, legRec.total, legRec.ofTotal]));
}

// gabarito E: marca E é acerto, esperado é E (nunca A)
{
  const ctx = vm.createContext({ console, performance });
  vm.runInContext(extract(index, 'decideCore'), ctx);
  const scores = new Float32Array(450), concn = new Float32Array(450), rowZ = new Float32Array(90);
  for (let q = 0; q < 90; q++) { for (let o = 0; o < 5; o++) scores[q * 5 + o] = 4; scores[q * 5 + 4] = 88; }
  const otsu = () => 40;
  const r = vm.runInContext('decideCore', ctx)(scores, concn, rowZ,
    { daySize: 90, qCount: 90, dayOffset: 0, key: 'E'.repeat(180), calib: 0, masterCapture: false, manualMap: {} }, otsu);
  ok('gabarito E reconhece E como certa', r.results.every(x => x.marked === 'E' && x.expected === 'E' && x.isCorrect));
}

// ---------- turmas: parser de lista ----------
{
  const ctx = vm.createContext({ console });
  vm.runInContext(extract(index, 'parseStudentList'), ctx);
  const parse = vm.runInContext('parseStudentList', ctx);
  const r = parse('Nome;Matrícula\n1. Ana Souza;2026001\n2) Bruno Lima\n- Carla Reis - 2026003\n2026004;Diego Melo\nAna Souza;2026001\n\nÉrica Paz');
  ok('parser lista numerada/CSV/matrícula', r.students.length === 5 && r.students[0].code === '2026001' && r.students[3].name === 'Diego Melo' && r.dup === 1, JSON.stringify(r));
}

// ---------- exportação Excel (.xlsx) ----------
{
  const ctx = vm.createContext({ console, TextEncoder, safeText: v => /^[=+\-@\t\r]/.test(String(v ?? '')) ? "'" + v : v });
  const a = index.indexOf('const _crcTable'), b = index.indexOf('const _r2=');
  vm.runInContext(index.slice(a, b), ctx);
  const build = vm.runInContext('buildXLSX', ctx);
  const bytes = build([{ name: 'Notas', rows: [['Aluno', 'Nota'], ['=PERIGO', 7.5], ['Ana <b>', 10]], widths: [30, 10] }]);
  const head = Buffer.from(bytes.slice(0, 2)).toString();
  const txt = Buffer.from(bytes).toString('utf8');
  ok('xlsx é ZIP válido com abas e número de verdade', head === 'PK' && txt.includes('xl/worksheets/sheet1.xml') && txt.includes('<v>7.5</v>') && txt.includes('Ana &lt;b&gt;'));
  ok('xlsx neutraliza fórmula em nome', txt.includes("'=PERIGO") && !txt.includes('<t xml:space="preserve">=PERIGO'));
}

console.log(`\n${pass} passaram, ${fail} falharam`);
process.exit(fail ? 1 : 0);
