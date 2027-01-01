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
  ok('worker ready com versão 6.43.0', msgs[0] && msgs[0].type === 'ready' && msgs[0].version === '6.43.0', JSON.stringify(msgs[0]));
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


// ---------- ranking + resultado do aluno compartilhável ----------
{
  const ctx = vm.createContext({ console });
  vm.runInContext(`
    const fmt = (n, d = 1) => (Number.isFinite(+n) ? Number(n).toFixed(d).replace('.', ',') : '—');
    ${extract(index, 'reportFooter')}
    ${extract(index, 'latestByStudent')}
    ${extract(index, 'buildRanking')}
    ${extract(index, 'studentReportText')}
    ${extract(index, 'rankingText')}
    globalThis.__api = { buildRanking, studentReportText, rankingText };
  `, ctx);
  const { buildRanking, studentReportText, rankingText } = ctx.__api;
  const ranked = buildRanking([
    { name: 'Caio', grade: 7, total: 14, ofTotal: 20 },
    { name: 'Ana', grade: 9, total: 18, ofTotal: 20 },
    { name: 'Bia', grade: 9, total: 18, ofTotal: 20 },
    { name: 'Davi', grade: 9, total: 17, ofTotal: 20 }
  ]);
  ok('ranking ordena e empate divide posição (1,1,3,4)',
     ranked.map(x => x.rec.name + ':' + x.pos).join(' ') === 'Ana:1 Bia:1 Davi:3 Caio:4',
     ranked.map(x => x.rec.name + ':' + x.pos).join(' '));
  const txtRank = rankingText(ranked, { title: '9º A · Simulado', avg: 8.5, version: '6.4.0', date: '28/12/2026' });
  ok('texto do ranking pronto p/ WhatsApp',
     txtRank.includes('🥇 1º Ana') && txtRank.includes('nota *9,0* (18/20)') && txtRank.includes('Média da turma: 8,5') && txtRank.includes('Kuarahy OMR v6.4.0'),
     txtRank);
  // Dia 1 com 5 questões: Q1 certa, Q2 errada, Q3 branco, Q4 dupla, Q5 anulada. Dia 2 não corrigido.
  const rec = {
    name: 'Ana Souza', className: '9º A', examName: 'Simulado', grade: 6, total: 2, ofTotal: 5,
    days: [{ activeCount: 5, hits: 2, grade: 6 }, null],
    answers: 'AB-XC' + '-'.repeat(175),
    key: 'AACD*' + 'A'.repeat(175)
  };
  rec.key = 'AACD*' + 'A'.repeat(175); // Q1 A=A certa, Q2 B≠A, Q3 branco gab C, Q4 dupla gab D, Q5 anulada
  const txt = studentReportText(rec, { areas: [{ name: 'Matemática', h: 2, n: 5 }], version: '6.4.0', date: '28/12/2026' });
  ok('resultado do aluno: nota, áreas e erradas marcada×gabarito',
     txt.includes('*Resultado — Ana Souza*') && txt.includes('Nota: *6,0* · 2/5 acertos') &&
     txt.includes('Matemática 2/5 (40%)') && txt.includes('Q2 marcou B, gabarito A') && !txt.includes('Q5 marcou'),
     txt);
  ok('resultado do aluno: dia não corrigido nunca vira zero; branco/dupla/anulada separados',
     txt.includes('Dia 2: não corrigido') && !txt.includes('Dia 2: 0') &&
     txt.includes('Em branco: Q3') && txt.includes('Dupla marcação: Q4') && txt.includes('Anuladas (contam como acerto): Q5'),
     txt);
}


// ---------- cópias de segurança locais (funções puras) ----------
{
  const ctx = vm.createContext({ console });
  vm.runInContext(`
    ${extract(index, 'snapshotMeta')}
    ${extract(index, 'pruneSnapshots')}
    ${extract(index, 'shouldAutoSnapshot')}
    ${extract(index, 'snapshotPreviewText')}
    globalThis.__api = { snapshotMeta, pruneSnapshots, shouldAutoSnapshot, snapshotPreviewText };
  `, ctx);
  const { snapshotMeta, pruneSnapshots, shouldAutoSnapshot, snapshotPreviewText } = ctx.__api;
  const meta = snapshotMeta({
    records: [{ name: 'Ana' }, { name: 'Bia' }, { name: 'Caio' }],
    classes: [{ name: '9º A' }, { name: '9º B' }],
    className: '9º A', examName: 'Simulado', keyDefined: [true, false]
  }, 1700000000000, 'manual');
  ok('snapshotMeta conta alunos/turmas e guarda contexto',
     meta.records === 3 && meta.classes === 2 && meta.className === '9º A' && meta.examName === 'Simulado' &&
     meta.keyDefined[0] === true && meta.keyDefined[1] === false && meta.createdAt === 1700000000000 &&
     meta.reason === 'manual' && !!meta.id && meta.bytes > 0,
     JSON.stringify(meta));
  const empty = snapshotMeta({}, 1700000000000, 'automática');
  ok('snapshotMeta de estado vazio não inventa dados',
     empty.records === 0 && empty.classes === 0 && empty.className === '' && empty.examName === '' &&
     empty.keyDefined[0] === false && empty.keyDefined[1] === false,
     JSON.stringify(empty));
  const list = [1, 2, 3, 4, 5, 6, 7].map(i => ({ id: 's' + i, createdAt: i * 1000 }));
  const pruned = pruneSnapshots(list.slice().reverse(), 5);
  ok('pruneSnapshots mantém 5 e remove as mais antigas',
     pruned.keep.length === 5 && pruned.remove.length === 2 &&
     pruned.keep[0].id === 's7' && pruned.remove.map(x => x.id).join(',') === 's2,s1',
     JSON.stringify([pruned.keep.map(x => x.id), pruned.remove.map(x => x.id)]));
  ok('pruneSnapshots nunca remove a mais recente',
     pruneSnapshots(list, 0).keep.length === 1 && pruneSnapshots(list, 0).keep[0].id === 's7' &&
     pruneSnapshots([], 5).keep.length === 0 && pruneSnapshots([], 5).remove.length === 0);
  const MIN = 60 * 1000, t0 = 1700000000000;
  ok('shouldAutoSnapshot respeita 15 min e hasData',
     shouldAutoSnapshot(0, t0, true) === true &&
     shouldAutoSnapshot(t0, t0 + 14 * MIN, true) === false &&
     shouldAutoSnapshot(t0, t0 + 15 * MIN, true) === true &&
     shouldAutoSnapshot(0, t0, false) === false &&
     shouldAutoSnapshot(t0, t0 + 60 * MIN, 0) === false);
  const preview = snapshotPreviewText(
    { createdAt: t0, reason: 'automática', records: 12, classes: 2, className: '', examName: '', keyDefined: [true, false] },
    { records: 15, classes: 2, className: '9º A', examName: 'Simulado', keyDefined: [true, true] });
  ok('snapshotPreviewText compara cópia × agora e marca vazio como não definida',
     preview.includes('Cópia de ') && preview.includes('(automática)') &&
     preview.includes('Alunos: 12 na cópia · 15 agora') &&
     preview.includes('Turma: não definida na cópia · 9º A agora') &&
     preview.includes('Prova: não definida na cópia · Simulado agora') &&
     preview.includes('Gabarito Dia 2: não definido na cópia · definido agora'),
     preview);
}

// ---------- lista de lançamento de notas (função pura) ----------
{
  const ctx = vm.createContext({ console });
  vm.runInContext(extract(index, 'latestByStudent') + '\n' + extract(index, 'buildLaunchList') + '\nglobalThis.__launch = buildLaunchList;', ctx);
  const got = ctx.__launch([
    { name: 'Zeca "Zé" Silva', className: '9º A', grade: 7.5 },
    { name: '=cmd', className: '9º A', grade: 10, reviewPending: true },
    { name: 'Ana Beatriz', className: '9º B', grade: 6.666 },
    { name: 'Sem Nota', className: '', grade: null }
  ]);
  ok('lançamento ordena alfabeticamente e conta revisão pendente',
     got.count === 4 && got.pending === 1 && got.tsv.split('\n')[0].startsWith('=cmd\t') &&
     got.tsv.split('\n')[1].startsWith('Ana Beatriz\t9º B\t6,67'),
     got.tsv);
  ok('lançamento CSV limpo: cabeçalho, vírgula decimal, aspas e anti-fórmula',
     got.csv.startsWith('Aluno;Turma;Nota\n"\'=cmd";"9º A";"10,00"') &&
     got.csv.includes('"Zeca ""Zé"" Silva";"9º A";"7,50"'),
     got.csv);
  ok('lançamento sem nota nunca vira zero e lista vazia só tem cabeçalho',
     got.tsv.includes('Sem Nota\t\t') && !got.csv.includes('"0,00"') &&
     ctx.__launch([]).csv === 'Aluno;Turma;Nota' && ctx.__launch(null).count === 0,
     got.csv);
}

// ---------- recuperação / segunda chamada (funções puras) ----------
{
  const ctx = vm.createContext({ console });
  const fmtStub = "const fmt = (n, d = 1) => (Number.isFinite(+n) ? Number(n).toFixed(d).replace('.', ',') : '—');\n";
  vm.runInContext(fmtStub + extract(index, 'reportFooter') + '\n' +
    extract(index, 'buildRecoveryList') + '\n' + extract(index, 'recoveryText') +
    '\nglobalThis.__rec = { buildRecoveryList, recoveryText };', ctx);
  const got = ctx.__rec.buildRecoveryList([
    { name: 'Ana', className: '9º A', grade: 8.5, total: 40, ofTotal: 45 },
    { name: 'Beto', className: '9º A', grade: 5.25, total: 20, ofTotal: 45, reviewPending: true },
    { name: 'Cida', className: '9º B', grade: 7, total: 30, ofTotal: 45 },
    { name: 'Davi', className: '9º B', grade: 3.5, total: 10, ofTotal: 45 },
    { name: 'Sem Nota', className: '', grade: null }
  ], 7);
  ok('recuperação lista abaixo do corte, menor primeiro, sem nota fora',
     got.below.map(r => r.name).join(',') === 'Davi,Beto' && got.total === 4 && got.pending === 1,
     JSON.stringify(got.below.map(r => r.name)));
  const txt = ctx.__rec.recoveryText(got, { title: '9º ano · Simulado', version: '6.10.0', date: '28/12/2026' });
  ok('recuperação texto WhatsApp com corte, revisão e rodapé',
     txt.includes('*📚 Recuperação / segunda chamada — 9º ano · Simulado*') &&
     txt.includes('Nota abaixo de 7,0 · 2 de 4') &&
     txt.includes('1. Davi (9º B) — nota *3,5* (10/45)') &&
     txt.includes('⚠️ revisão') && txt.includes('_Kuarahy OMR v6.10.0 · 28/12/2026_'), txt);
  ok('recuperação corte inválido volta a 7 e ninguém abaixo celebra',
     ctx.__rec.buildRecoveryList([{ name: 'Ana', grade: 9 }], 'x').cutoff === 7 &&
     ctx.__rec.recoveryText(ctx.__rec.buildRecoveryList([{ name: 'Ana', grade: 9 }], 7), {})
       .includes('Ninguém abaixo do corte') &&
     ctx.__rec.buildRecoveryList(null, 99).cutoff === 99);
}

// ---------- gabarito suspeito (função pura) ----------
{
  const ctx = vm.createContext({ console });
  vm.runInContext(extract(index, 'suspectKeyOption') + '\nglobalThis.__sus = suspectKeyOption;', ctx);
  const f = ctx.__sus;
  const hit = f({ A: 1, B: 6, C: 2, D: 1, E: 0 }, 'A', 10);
  ok('gabarito suspeito: melhores preferem outra alternativa',
     hit && hit.option === 'B' && hit.count === 6 && hit.keyCount === 1 && hit.topN === 10,
     JSON.stringify(hit));
  ok('gabarito suspeito: gabarito preferido ou empate não alerta',
     f({ A: 6, B: 2, C: 1, D: 1, E: 0 }, 'A', 10) === null &&
     f({ A: 4, B: 4, C: 2, D: 0, E: 0 }, 'A', 10) === null);
  ok('gabarito suspeito: amostra pequena, anulada e dispersão não alertam',
     f({ A: 0, B: 3, C: 0, D: 0, E: 0 }, 'A', 3) === null &&
     f({ A: 0, B: 9, C: 1, D: 0, E: 0 }, '*', 10) === null &&
     f({ A: 2, B: 3, C: 3, D: 2, E: 0 }, 'A', 10) === null &&
     f(null, 'A', 10) === null);
}

// ---------- habilidades/temas por questão (funções puras) ----------
{
  const ctx = vm.createContext({ console });
  vm.runInContext([extract(index, 'parseSkills'), extract(index, 'skillsForQuestion'),
                   extract(index, 'summarizeSkills')].join('\n') +
    '\nglobalThis.__sk = { parseSkills, skillsForQuestion, summarizeSkills };', ctx);
  const { parseSkills, skillsForQuestion, summarizeSkills } = ctx.__sk;
  const sk = parseSkills('EF09CI15 · Astronomia: 1, 3, 5-8\nFunções: 140-136, 136; 999, 0, abc\nlinha sem dois pontos\nVazia: \n: 1,2', 180);
  ok('habilidades: lista, faixa, dedupe, ordena e ignora inválido',
     sk.length === 2 && sk[0].name === 'EF09CI15 · Astronomia' &&
     sk[0].qs.join(',') === '1,3,5,6,7,8' && sk[1].qs.join(',') === '136,137,138,139,140',
     JSON.stringify(sk));
  ok('habilidades: questão pode ter mais de uma e texto vazio não inventa',
     skillsForQuestion(parseSkills('A: 1-3\nB: 3, 4', 180), 3).join(',') === 'A,B' &&
     skillsForQuestion(sk, 42).length === 0 && parseSkills('', 180).length === 0 &&
     parseSkills(null, 180).length === 0);
  const qa = [
    { q: 1, key: 'A', P: 80, n: 10 }, { q: 3, key: 'B', P: 40, n: 10 },
    { q: 5, key: '*', P: 100, n: 10 }, { q: 136, key: 'C', P: 90, n: 20 }
  ];
  const sum = summarizeSkills(parseSkills('Astronomia: 1, 3, 5\nFunções: 136\nSem dados: 50', 180), qa);
  ok('habilidades: média ponderada sem anulada, mais fraca primeiro, sem dados por último',
     sum[0].name === 'Astronomia' && sum[0].avgP === 60 && sum[0].measured === 2 &&
     sum[0].hardestQ === 3 && sum[1].name === 'Funções' && sum[1].avgP === 90 &&
     sum[2].avgP === null && sum[2].hardestQ === null,
     JSON.stringify(sum));
}

// ---------- prova B embaralhada (funções puras) ----------
{
  const ctx = vm.createContext({ console });
  vm.runInContext([extract(index, 'parseOrderMap'), extract(index, 'shuffledKeyFromOrder'),
                   extract(index, 'remapAnswersToOriginal')].join('\n') +
    '\nglobalThis.__ab = { parseOrderMap, shuffledKeyFromOrder, remapAnswersToOriginal };', ctx);
  const { parseOrderMap, shuffledKeyFromOrder, remapAnswersToOriginal } = ctx.__ab;
  const good = parseOrderMap('3, 1, 2 5;4', 5);
  ok('prova B: ordem válida com separadores variados',
     good.ok && good.map.join(',') === '3,1,2,5,4', JSON.stringify(good));
  ok('prova B: ordem inválida é recusada apontando a questão',
     !parseOrderMap('3,1,2,5', 5).ok && /Q4/.test(parseOrderMap('3,1,2,5', 5).error) &&
     !parseOrderMap('3,1,2,5,5', 5).ok && /duas vezes/.test(parseOrderMap('3,1,2,5,5', 5).error) &&
     !parseOrderMap('3,1,2,5,9', 5).ok && !parseOrderMap('3,1,2,5,x', 5).ok &&
     !parseOrderMap('', 5).ok && !parseOrderMap(null, 5).ok);
  // gabarito A = ABC*E; B na ordem 3,1,2,5,4 -> C A B E *
  ok('prova B: gabarito gerado segue a ordem, anulada viaja com a questão',
     shuffledKeyFromOrder('ABC*E', good.map) === 'CABE*' &&
     shuffledKeyFromOrder('ABCDE', [1, 2, 3, 4, 5]) === 'ABCDE');
  // aluno B marcou C A B E X (posições B) -> original: Q1=A Q2=B Q3=C Q4=X Q5=E
  const remapped = remapAnswersToOriginal('CABEX' + '-'.repeat(85), good.map);
  const hitsB = [...'CABEX'].filter((a, i) => 'CABE*'[i] === '*' || a === 'CABE*'[i]).length;
  const hitsOrig = [...remapped.slice(0, 5)].filter((a, i) => 'ABC*E'[i] === '*' || a === 'ABC*E'[i]).length;
  ok('prova B: respostas remapeadas p/ numeração original, acertos iguais',
     remapped.slice(0, 5) === 'ABCXE' && remapped.length === 90 && hitsB === hitsOrig && hitsOrig === 5,
     remapped.slice(0, 10));
}

// ---------- qualidade da captura: todos os problemas + o que fazer ----------
{
  const ctx = vm.createContext({ console });
  vm.runInContext(extract(index, 'captureIssues') + '\nglobalThis.__ci = captureIssues;', ctx);
  const captureIssues = ctx.__ci;
  ok('foto boa não inventa problema (limiares no limite passam)',
     captureIssues({ sharp: 0.9, bright: 200, glare: 0 }).length === 0 &&
     captureIssues({ sharp: 0.40, bright: 85, glare: 0.06 }).length === 0 &&
     captureIssues(null).length === 0 && captureIssues(undefined).length === 0);
  const all = captureIssues({ sharp: 0.1, bright: 40, glare: 0.3 });
  ok('foto ruim lista desfocada + escura + reflexo de uma vez, cada um com dica',
     all.map(i => i.code).join(',') === 'blur,dark,glare' &&
     all.every(i => i.label && i.tip && i.tip.length > 20), JSON.stringify(all));
  ok('um problema só não arrasta os outros',
     captureIssues({ sharp: 0.9, bright: 200, glare: 0.2 }).map(i => i.code).join() === 'glare' &&
     captureIssues({ sharp: 0.2, bright: 200, glare: 0 }).map(i => i.code).join() === 'blur');
}

// ---------- acessibilidade: fonte maior + alto contraste (funções puras) ----------
{
  const ctx = vm.createContext({ console });
  vm.runInContext([extract(index, 'normalizeA11y'), extract(index, 'nextFontSize')].join('\n') +
    '\nglobalThis.__a11y = { normalizeA11y, nextFontSize };', ctx);
  const { normalizeA11y, nextFontSize } = ctx.__a11y;
  ok('acessibilidade: padrão normal sem contraste p/ vazio/corrompido',
     JSON.stringify(normalizeA11y(null)) === '{"font":"normal","contrast":false}' &&
     JSON.stringify(normalizeA11y('{quebrado')) === '{"font":"normal","contrast":false}' &&
     JSON.stringify(normalizeA11y(42)) === '{"font":"normal","contrast":false}');
  ok('acessibilidade: aceita salvo válido e recusa fonte inventada',
     JSON.stringify(normalizeA11y('{"font":"maior","contrast":true}')) === '{"font":"maior","contrast":true}' &&
     JSON.stringify(normalizeA11y({ font: 'gigante', contrast: 'alto' })) === '{"font":"normal","contrast":true}');
  ok('acessibilidade: fonte gira normal → grande → maior → normal',
     nextFontSize('normal') === 'grande' && nextFontSize('grande') === 'maior' &&
     nextFontSize('maior') === 'normal' && nextFontSize('qualquer') === 'normal');
}


// ---------- cronômetro de prova / projetor (funções puras) ----------
{
  const ctx = vm.createContext({ console });
  vm.runInContext([extract(index, 'normalizeTimerMinutes'), extract(index, 'formatTimer'),
                   extract(index, 'timerPhase')].join('\n') +
    '\nglobalThis.__timer = { normalizeTimerMinutes, formatTimer, timerPhase };', ctx);
  const { normalizeTimerMinutes, formatTimer, timerPhase } = ctx.__timer;
  ok('cronômetro: minutos inválidos voltam a 45 e extremos são limitados',
     normalizeTimerMinutes('') === 45 && normalizeTimerMinutes('abc') === 45 &&
     normalizeTimerMinutes(0) === 45 && normalizeTimerMinutes(-5) === 45 &&
     normalizeTimerMinutes('1,5') === 2 && normalizeTimerMinutes(9999) === 600 &&
     normalizeTimerMinutes(45) === 45);
  ok('cronômetro: formato mm:ss e h:mm:ss, nunca negativo',
     formatTimer(45 * 60) === '45:00' && formatTimer(61) === '1:01' &&
     formatTimer(3661) === '1:01:01' && formatTimer(0) === '0:00' &&
     formatTimer(-10) === '0:00' && formatTimer(59.2) === '1:00');
  ok('cronômetro: fases pronto/normal/atenção/final/fim nos limites',
     timerPhase(2700, 2700) === 'pronto' && timerPhase(1800, 2700) === 'normal' &&
     timerPhase(300, 2700) === 'atencao' && timerPhase(61, 2700) === 'atencao' &&
     timerPhase(60, 2700) === 'final' && timerPhase(1, 2700) === 'final' &&
     timerPhase(0, 2700) === 'fim' && timerPhase(-5, 2700) === 'fim');
}

// ---------- chamada pela folha (funções puras) ----------
{
  const ctx = vm.createContext({ console });
  vm.runInContext([extract(index, 'normalizeNameKey'), extract(index, 'buildAttendance'),
                   extract(index, 'attendanceText'), extract(index, 'attendanceCSV'),
                   extract(index, 'reportFooter')].join('\n') +
    '\nglobalThis.__att = { normalizeNameKey, buildAttendance, attendanceText, attendanceCSV };', ctx);
  const { normalizeNameKey, buildAttendance, attendanceText, attendanceCSV } = ctx.__att;
  const students = [{ name: 'João Silva', code: '101' }, { name: 'Maria Souza', code: '102' },
                    { name: 'Ana Lima', code: '' }, { name: '=Perigoso', code: '103' }];
  const records = [{ name: 'joao  silva' }, { name: 'MARIA SOUZA', reviewPending: true },
                   { name: 'Aluno De Fora' }, { name: 'aluno de fora' }, { name: '' }];
  const got = buildAttendance(students, records);
  ok('chamada: presente sem acento/caixa, falta e fora-da-lista sem duplicar',
     normalizeNameKey('  João   SILVA ') === 'joao silva' &&
     got.total === 4 && got.present === 2 && got.absent.map(r => r.name).join(',') === 'Ana Lima,=Perigoso' &&
     got.extras.length === 1 && got.extras[0].name === 'Aluno De Fora' &&
     got.rows[1].reviewPending === true, JSON.stringify(got));
  const txt = attendanceText(got, { title: '9º A · Prova 1', version: '6.15.0', date: '28/12/2026' });
  ok('chamada: texto com faltas numeradas, fora-da-lista e revisão',
     txt.includes('2 presente(s) · 2 falta(s) · 4 na lista') && txt.includes('1. Ana Lima') &&
     txt.includes('fora da lista') && txt.includes('aguardando revisão'), txt);
  const csv = attendanceCSV(got);
  ok('chamada: CSV Aluno;Matrícula;Situação anti-fórmula',
     csv.split('\n')[0] === 'Aluno;Matrícula;Situação' &&
     csv.includes('"João Silva";"101";"Presente"') && csv.includes('"Ana Lima";"";"Falta"') &&
     csv.includes('"\'=Perigoso";"103";"Falta"'), csv);
  ok('chamada: sem lista não inventa presença',
     buildAttendance([], records).total === 0 && buildAttendance(null, null).present === 0 &&
     attendanceText(buildAttendance(students, students.map(s2 => ({ name: s2.name }))), {}).includes('Nenhuma falta'));
}

// ---------- prova rápida: gabarito colado (função pura) ----------
{
  const ctx = vm.createContext({ console });
  vm.runInContext(extract(index, 'parseQuickExam') + '\nglobalThis.__qe = parseQuickExam;', ctx);
  const parseQuickExam = ctx.__qe;
  const simples = parseQuickExam('ABCDE', 5);
  ok('prova rápida: formato simples e minúsculas',
     simples.ok && simples.key === 'ABCDE' && simples.found === 5 && simples.missing === 0 && simples.extra === 0 &&
     parseQuickExam('abcde', '5').key === 'ABCDE', JSON.stringify(simples));
  ok('prova rápida: separadores e números (1-A 2-B...) são ignorados',
     parseQuickExam('1-A 2-B, 3) C; 4. D\n5-E', 5).ok &&
     parseQuickExam('A B C D E', 5).key === 'ABCDE' &&
     parseQuickExam('1a2b3c', 3).key === 'ABC');
  ok('prova rápida: * é questão anulada e conta como resposta',
     parseQuickExam('AB*DE', 5).ok && parseQuickExam('AB*DE', 5).key === 'AB*DE');
  const incompleto = parseQuickExam('ABC', 5), sobrando = parseQuickExam('ABCDEA', 5);
  ok('prova rápida: incompleto e sobrando são recusados com a conta certa',
     !incompleto.ok && incompleto.found === 3 && incompleto.missing === 2 && incompleto.extra === 0 &&
     !sobrando.ok && sobrando.found === 6 && sobrando.extra === 1 && sobrando.missing === 0,
     JSON.stringify({ incompleto, sobrando }));
  const invalida = parseQuickExam('ABFDE', 5);
  ok('prova rápida: letra inválida (F-Z) avisa e não conta como resposta',
     !invalida.ok && invalida.invalid.join(',') === 'F' && invalida.found === 4 &&
     parseQuickExam('ABGZF', 5).invalid.join(',') === 'G,Z,F',
     JSON.stringify(invalida));
  ok('prova rápida: nº de questões inválido é recusado',
     !parseQuickExam('ABCDE', 0).ok && !parseQuickExam('ABCDE', 91).ok &&
     !parseQuickExam('ABCDE', 'x').ok && !parseQuickExam('ABCDE', '').ok &&
     !parseQuickExam('ABCDE', 2.5).ok && parseQuickExam('ABCDE', 5).count === 5);
}

// ---------- relatório p/ coordenação (funções puras) ----------
{
  const ctx = vm.createContext({ console });
  const fmtStub = "const fmt = (n, d = 1) => (Number.isFinite(+n) ? Number(n).toFixed(d).replace('.', ',') : '—');\n";
  vm.runInContext(fmtStub + [extract(index, 'reportFooter'), extract(index, 'buildCoordinationReport'),
                   extract(index, 'coordinationText'), extract(index, 'coordinationCSV')].join('\n') +
    '\nglobalThis.__coord = { buildCoordinationReport, coordinationText, coordinationCSV };', ctx);
  const { buildCoordinationReport, coordinationText, coordinationCSV } = ctx.__coord;
  const got = buildCoordinationReport([
    { name: 'Ana', className: '9º A', examName: 'Prova 1', grade: 8 },
    { name: 'Beto', className: '9º A', examName: 'Prova 1', grade: 6 },
    { name: 'Cida', className: '9º A', examName: 'Prova 1', grade: 10, reviewPending: true },
    { name: 'Davi', className: '9º B', examName: 'Prova 1', grade: 4 },
    { name: 'Eva', className: '9º B', examName: 'Prova 1', grade: 6 },
    { name: 'Fafa', className: '9º B', examName: 'Prova 1', grade: null },
    { name: 'Guto', className: '=cmd', examName: 'Prova 1', grade: 9 },
    { name: 'Hebe', className: '', examName: '', grade: '' },
    null
  ], 7);
  const a = got.groups[1], b = got.groups[2];
  ok('coordenação agrupa por turma/prova, ordena por média e sem nota fora da média',
     got.groups.map(g => g.className).join(',') === '=cmd,9º A,9º B,' &&
     a.count === 3 && a.avg === 8 && a.median === 8 && a.max === 10 && a.min === 6 &&
     a.above === 2 && a.below === 1 && a.pctAbove === 67 && a.pending === 1 &&
     b.count === 2 && b.avg === 5 && b.median === 5 && b.noGrade === 1 &&
     got.total === 6 && got.totalNoGrade === 2 && got.totalPending === 1 &&
     Math.abs(got.overallAvg - 43 / 6) < 1e-9 && got.overallAbove === 3 && got.overallPct === 50,
     JSON.stringify(got.groups));
  const txt = coordinationText(got, { version: '6.16.0', date: '28/12/2026' });
  ok('coordenação texto sem nome de aluno, com geral e revisão',
     txt.includes('*🏫 Relatório para a coordenação*') &&
     txt.includes('• *9º A · Prova 1* — 3 aluno(s) · média *8,0*') &&
     txt.includes('Acima do corte: 2/3 (67%)') && txt.includes('*Geral:* média 7,2') &&
     txt.includes('aguardando revisão') && txt.includes('Sem turma') &&
     !txt.includes('Ana') && !txt.includes('Cida'), txt);
  const csv = coordinationCSV(got);
  ok('coordenação CSV uma linha por turma, vírgula decimal e anti-fórmula',
     csv.split('\n')[0].startsWith('Turma;Prova;Alunos;Média;Mediana') &&
     csv.includes('"9º A";"Prova 1";"3";"8,00";"8,00";"10,00";"6,00";"2";"67";"1";"1";"0"') &&
     csv.includes('"\'=cmd"'), csv);
  ok('coordenação vazia não inventa média e corte inválido volta a 7',
     buildCoordinationReport([], 7).total === 0 &&
     buildCoordinationReport(null, 'x').cutoff === 7 &&
     coordinationText(buildCoordinationReport([], 7), {}).includes('Nenhuma folha salva') &&
     coordinationCSV(buildCoordinationReport([], 7)).split('\n').length === 1);
}


// ---------- revisão guiada (funções puras) ----------
{
  const ctx = vm.createContext({ console });
  vm.runInContext([extract(index, 'reviewAttentionList'), extract(index, 'applyManualAnswer'),
                   extract(index, 'nextPendingReview'), extract(index, 'finishReview')].join('\n') +
    '\nglobalThis.__rev = { reviewAttentionList, applyManualAnswer, nextPendingReview, finishReview };', ctx);
  const { reviewAttentionList, applyManualAnswer, nextPendingReview, finishReview } = ctx.__rev;
  const rec = { id: 'r1', name: 'Ana', reviewPending: true, reviewReasons: '1 dupla(s)',
    answers: 'AXC-' + '-'.repeat(176), key: 'ABCD' + 'A'.repeat(176),
    days: [{ activeCount: 4, maxGrade: 10, grade: 5, hits: 2, col1: 2, col2: 0,
             answers: 'AXC-'.padEnd(90, '-'), key: 'ABCD'.padEnd(90, 'A') }, null],
    total: 2, ofTotal: 4, grade: 5 };
  const att = reviewAttentionList(rec);
  ok('revisão: atenção lista dupla antes do branco, com gabarito',
     att.length === 2 && att[0].q === 2 && att[0].kind === 'dupla' && att[0].key === 'B' &&
     att[1].q === 4 && att[1].kind === 'branco', JSON.stringify(att));
  const fixed = applyManualAnswer(rec, 0, 1, 'B', '2026-12-28T16:40:00Z');
  ok('revisão: corrigir dupla p/ gabarito recalcula nota e guarda histórico',
     fixed.ok && fixed.changed && fixed.from === 'X' && fixed.rec.days[0].hits === 3 &&
     fixed.rec.grade === 7.5 && fixed.rec.answers.startsWith('ABC-') &&
     fixed.rec.manualEdits.length === 1 && fixed.rec.manualEdits[0].q === 2 &&
     rec.days[0].answers.startsWith('AXC-'), JSON.stringify(fixed.rec.grade));
  const blanked = applyManualAnswer(fixed.rec, 0, 0, '-', '');
  ok('revisão: corrigir acerto p/ branco derruba a nota (sem inventar)',
     blanked.ok && blanked.rec.days[0].hits === 2 && blanked.rec.grade === 5 &&
     reviewAttentionList(blanked.rec).length === 2, JSON.stringify(blanked.rec.grade));
  ok('revisão: mesma letra não muda nada e inválido é recusado',
     applyManualAnswer(rec, 0, 0, 'A', '').changed === false &&
     !applyManualAnswer(rec, 0, 0, 'F', '').ok && !applyManualAnswer(rec, 0, 4, 'A', '').ok &&
     !applyManualAnswer(rec, 1, 0, 'A', '').ok && !applyManualAnswer(null, 0, 0, 'A', '').ok);
  const annulled = applyManualAnswer({ ...rec, days: [{ ...rec.days[0], key: 'A*CD'.padEnd(90, 'A') }, null] }, 0, 1, 'E', '');
  ok('revisão: questão anulada continua contando acerto após correção',
     annulled.ok && annulled.rec.days[0].hits === 3, JSON.stringify(annulled.rec.days[0].hits));
  const queue = [{ id: 'a', reviewPending: true }, { id: 'b' }, { id: 'c', reviewPending: true }];
  ok('revisão: próxima pendente gira a fila e some quando acaba',
     nextPendingReview(queue, 'a').id === 'c' && nextPendingReview(queue, 'c').id === 'a' &&
     nextPendingReview(queue, 'zzz').id === 'a' &&
     nextPendingReview([{ id: 'a', reviewPending: true }], 'a') === null &&
     nextPendingReview([], 'a') === null);
  const done = finishReview(rec, '2026-12-28T16:41:00Z');
  ok('revisão: concluir tira pendência/motivo e registra quando',
     !done.reviewPending && !done.reviewReasons && done.reviewedAt === '2026-12-28T16:41:00Z' &&
     rec.reviewPending === true && finishReview(null, '') === null);
}


// ---------- espelhos em lote (funções puras) ----------
{
  const ctx = vm.createContext({ console });
  vm.runInContext([extract(index, 'mirrorCells'), extract(index, 'buildBatchMirrors')].join('\n') +
    '\nglobalThis.__mir = { mirrorCells, buildBatchMirrors };', ctx);
  const { mirrorCells, buildBatchMirrors } = ctx.__mir;
  const ana = { name: 'Ana', className: '9A', answers: 'AXC-' + '-'.repeat(86) + 'B' + '-'.repeat(89),
    key: 'AB*D' + 'A'.repeat(86) + 'B' + 'A'.repeat(89),
    days: [{ activeCount: 4 }, { activeCount: 1 }], grade: 7.5, total: 3, ofTotal: 5 };
  const cells = mirrorCells(ana);
  ok('espelho: células só dos dias corrigidos, com status certo',
     cells.length === 5 && cells.map(c => c.status).join(',') === 'acerto,dupla,anulada,branco,acerto' &&
     cells[1].marked === 'DUPLA' && cells[3].marked === '—' && cells[4].q === 91,
     JSON.stringify(cells));
  const semDia2 = mirrorCells({ ...ana, days: [{ activeCount: 2 }, null] });
  ok('espelho: dia não corrigido não entra (não vira branco/zero)',
     semDia2.length === 2 && mirrorCells(null).length === 0 && mirrorCells({}).length === 0);
  const lote = buildBatchMirrors([
    { name: 'Zeca', className: '9A', reviewPending: true, days: [{ activeCount: 1 }, null], answers: 'A', key: 'A' },
    ana,
    { name: 'Ana', className: '9B', days: [{ activeCount: 1 }, null], answers: 'B', key: 'A' }]);
  ok('espelhos em lote: ordem alfabética (turma desempata) e pendentes contados',
     lote.count === 3 && lote.pending === 1 &&
     lote.mirrors.map(m => m.rec.name + '/' + m.rec.className).join(',') === 'Ana/9A,Ana/9B,Zeca/9A' &&
     buildBatchMirrors([]).count === 0 && buildBatchMirrors(null).pending === 0,
     JSON.stringify(lote.mirrors.map(m => m.rec.name)));
}

// ---------- organização das abas (v6.19.0) ----------
{
  const tabs = [...index.matchAll(/role="tab"[^>]*data-tab="(\w+)"/g)].map(m => m[1]);
  ok('abas: Início, Corrigir, Gabarito, Notas nesta ordem',
     tabs.join(',') === 'home,scan,key,history', tabs.join(','));
  ok('início é a aba aberta e Corrigir não nasce ativa',
     index.includes('id="tab-home" class="panel active"') &&
     index.includes('id="tab-scan" class="panel"'));
  const home = index.slice(index.indexOf('id="tab-home"'), index.indexOf('id="tab-scan"'));
  ok('início: turma/prova e atalhos antes das ferramentas recolhidas',
     home.indexOf('classNameInput') < home.indexOf('shortcut-grid') &&
     home.indexOf('shortcut-grid') < home.indexOf('Prova rápida') &&
     (home.match(/<details class="tool-card">/g) || []).length === 5);
  ok('seletor de dia nasce escondido e só aparece em Corrigir/Gabarito',
     index.includes('id="daySwitcher" hidden') &&
     index.includes("ds.hidden = !(tab === 'scan' || tab === 'key')") &&
     index.includes("['home', 'scan', 'key', 'history']"));
  const hist = index.slice(index.indexOf('id="tab-history"'), index.indexOf('id="printReport"'));
  ok('notas: tabela antes de exportar/backup/análises recolhidos',
     hist.indexOf('historyTableBody') < hist.indexOf('Exportar e imprimir') &&
     hist.indexOf('Exportar e imprimir') < hist.indexOf('Backup e segurança') &&
     hist.indexOf('clearHistory') > hist.indexOf('Backup e segurança') &&
     (hist.match(/<details class="tool-card">/g) || []).length === 20);
  ok('câmera não liga sozinha na tela de Início',
     index.includes("wantsLiveCam = true; if ($('tab-scan').classList.contains('active')) startLiveCamera();"));
  ok('recolhidos avisam estado escondido (prova B ativa, edições manuais)',
     index.includes('id="orderBSummary"') && index.includes('prova B ativa no Dia') &&
     index.includes('id="photoAdjustSummary"') && index.includes('edição(ões) manual(is)'));
  const ids = [...index.matchAll(/\bid="([A-Za-z][\w-]*)"/g)].map(m => m[1]);
  ok('sem id duplicado depois da reorganização', new Set(ids).size === ids.length,
     ids.filter((x, i) => ids.indexOf(x) !== i).join(','));
}

// ---------- folhas com nome da turma (v6.22.0) ----------
{
  const ctx = vm.createContext({ console });
  vm.runInContext([extract(index, 'sheetQrPayload'), extract(index, 'parseSheetQr'), extract(index, 'buildNamedSheets')].join('\n') +
    '\nglobalThis.__sheet = { sheetQrPayload, parseSheetQr, buildNamedSheets };', ctx);
  const { sheetQrPayload, parseSheetQr, buildNamedSheets } = ctx.__sheet;
  const novo = sheetQrPayload({ className: '9A', examName: 'Prova 1', day: 1, qCount: 20, studentName: 'Ana Souza', studentCode: '123' });
  const lido = parseSheetQr(novo);
  ok('folha com nome: QR leva e volta turma/prova/dia/questões/aluno/matrícula',
     novo === 'KUARAHY1|9A|Prova 1|1|20|Ana Souza|123' &&
     lido.className === '9A' && lido.examName === 'Prova 1' && lido.day === 1 && lido.qCount === 20 &&
     lido.studentName === 'Ana Souza' && lido.studentCode === '123', novo);
  const antigo = parseSheetQr('KUARAHY1|9A|Prova 1|2|45');
  ok('folha antiga (QR sem nome) continua lida, sem inventar aluno',
     antigo.className === '9A' && antigo.day === 2 && antigo.qCount === 45 && antigo.studentName === '' &&
     parseSheetQr('KTURMA1|abc') === null && parseSheetQr('') === null && parseSheetQr(null) === null);
  const sujo = sheetQrPayload({ className: '9|A', examName: 'Prova\n1', day: 9, qCount: 999, studentName: 'Ana|Souza', studentCode: '1|2' });
  ok('campo com | ou quebra de linha não desloca o QR; dia/questões limitados',
     sujo.split('|').length === 7 && parseSheetQr(sujo).studentName === 'Ana Souza' &&
     parseSheetQr(sujo).day === 2 && parseSheetQr(sujo).qCount === 90, sujo);
  const lote = buildNamedSheets([{ name: ' Zeca ', code: ' 9 ' }, 'Ana', { name: '  ' }, null, { name: 'Bia' }]);
  ok('folhas com nome: ordem da lista, vazios fora, matrícula contada',
     lote.count === 3 && lote.withCode === 1 &&
     lote.sheets.map(s => s.name).join(',') === 'Zeca,Ana,Bia' && lote.sheets[0].code === '9' &&
     buildNamedSheets([]).count === 0 && buildNamedSheets(null).count === 0,
     JSON.stringify(lote));
  ok('botão de folhas com nome ligado e QR preenche o aluno (fora do lote)',
     index.includes('data-act="printNamedSheets"') && index.includes('printNamedSheets: () => printNamedSheets()') &&
     index.includes('pendingQrStudent = { name: studentName'));
}


// ---------- modelo próprio de folha (v6.22.0) ----------
{
  const ctx = vm.createContext({ console });
  vm.runInContext('const ESC_MAP = {"&":"&amp;","<":"&lt;",">":"&gt;",\'"\':"&quot;","\'":"&#39;"};' +
    'const esc = s => String(s ?? "").replace(/[&<>"\']/g, c => ESC_MAP[c]);' +
    [extract(index, 'sheetQrPayload'), extract(index, 'parseSheetQr'),
     extract(index, 'ownSheetLayout'), extract(index, 'ownSheetBubble'),
     extract(index, 'buildOwnSheetHtml'), extract(index, 'ownSheetPages')].join('\n') +
    '\nglobalThis.__own = { sheetQrPayload, parseSheetQr, ownSheetLayout, ownSheetBubble, buildOwnSheetHtml, ownSheetPages };', ctx);
  const { sheetQrPayload: qp, parseSheetQr: pq, ownSheetLayout, ownSheetBubble, buildOwnSheetHtml, ownSheetPages } = ctx.__own;
  const conf = ownSheetLayout('conforto'), econ = ownSheetLayout('frenteverso');
  const b1 = ownSheetBubble(conf, 0, 0), bE = ownSheetBubble(conf, 89, 4), b46 = ownSheetBubble(conf, 45, 0);
  ok('modelo próprio: bolhas na geometria exata do leitor (u 0→1, 45 linhas)',
     b1.u === 0 && bE.u === 1 && Math.abs(b46.u - 0.6484) < 1e-9 &&
     Math.abs((bE.y - b1.y) - conf.gridH) < 1e-9 && b1.d > 4 && b1.d < 5,
     JSON.stringify({ b1, bE }));
  ok('econômico frente/verso: mesma geometria do conforto, 1 folha por página',
     econ.perPage === 1 && econ.spanW === conf.spanW && econ.gridH === conf.gridH &&
     ownSheetPages('frenteverso', [1, 2]).length === 2 &&
     ownSheetPages('conforto', [1, 2]).length === 2);
  const html = buildOwnSheetHtml({ layout: 'conforto', day: 2, qCount: 60, className: '9A',
    examName: 'Simulado <b>', student: { name: 'Ana <Souza>', code: '123' }, qrHtml: '<canvas></canvas>' });
  ok('folha própria: 450 bolhas, inativas clarinhas, nome escapado, Dia 2 numera 46–135',
     (html.match(/k-bubble/g) || []).length === 450 &&
     (html.match(/k-bubble inactive/g) || []).length === 150 &&
     html.includes('Ana &lt;Souza&gt;') && html.includes('Simulado &lt;b&gt;') &&
     html.includes('>46<') && html.includes('>135<') && html.includes('rascunho'));
  const payload = qp({ className: '9A', examName: 'Prova', day: 1, qCount: 45, model: 'K2' });
  const payloadNome = qp({ className: '9A', examName: 'Prova', day: 1, qCount: 45, studentName: 'Ana', studentCode: '7', model: 'K2' });
  ok('QR do modelo próprio: marcador K2 sem deslocar campos; folha antiga sem modelo',
     pq(payload).model === 'K2' && pq(payload).studentName === '' && pq(payload).qCount === 45 &&
     pq(payloadNome).studentName === 'Ana' && pq(payloadNome).model === 'K2' &&
     pq('KUARAHY1|9A|Prova|1|45').model === '', payload);
  ok('botões do modelo próprio ligados (sem remover o modelo atual)',
     index.includes('data-act="printOwnSheet"') && index.includes('data-act="printOwnNamedSheets"') &&
     index.includes('data-act="printSheet"') && index.includes('printOwnSheet: () => printOwnSheets(false)'));
  // leitura sintética da folha própria desenhada nas proporções reais (mm)
  for (const [nome, L, W] of [['conforto', conf, 900]]) {
    const H = Math.round(W * 284 / L.sheetW), rgba = new Uint8ClampedArray(W * H * 4).fill(255);
    const px = mm => mm / L.sheetW * W;
    let sd = 11; const rnd = () => (sd = (sd * 1664525 + 1013904223) >>> 0) / 4294967296;
    const truth = [];
    for (let q = 0; q < 90; q++) {
      const marked = q < 60 ? Math.floor(rnd() * 5) : -1;
      truth.push(marked < 0 ? '-' : 'ABCDE'[marked]);
      for (let o = 0; o < 5; o++) {
        const b = ownSheetBubble(L, q, o), cx = px(b.x), cy = px(b.y), r = px(b.d) / 2;
        for (let y = Math.floor(cy - r - 2); y <= cy + r + 2; y++) for (let x = Math.floor(cx - r - 2); x <= cx + r + 2; x++) {
          if (x < 0 || y < 0 || x >= W || y >= H) continue;
          const dist = Math.hypot(x - cx, y - cy), i = (y * W + x) * 4;
          if (o === marked && dist <= r * 0.92) rgba[i] = rgba[i + 1] = rgba[i + 2] = 30;
          else if (Math.abs(dist - r) <= 1.1) rgba[i] = rgba[i + 1] = rgba[i + 2] = q < 60 ? 60 : 205;
        }
      }
    }
    const cctx = vm.createContext({ console, performance });
    vm.runInContext([extract(index, 'createRingContrastTools'), extract(index, 'decideCore'), extract(index, 'createOMREngineCore')].join('\n'), cctx);
    const core = vm.runInContext('createOMREngineCore()', cctx);
    const corners = [ownSheetBubble(L, 0, 0), ownSheetBubble(L, 45, 4), ownSheetBubble(L, 89, 4), ownSheetBubble(L, 44, 0)]
      .map(b => ({ x: b.x / L.sheetW, y: b.y / 284 }));
    const out = core.handle({ cmd: 'loadAndRun', rgbaBuffer: rgba.buffer.slice(0), imgW: W, imgH: H,
      corners, cornerLocks: [false, false, false, false], qCount: 60, dayOffset: 0,
      key: 'A'.repeat(180), calib: 0, masterCapture: false, skipSnap: false, needSnap: true,
      liveFast: false, enhanceContrastOn: false, manual: {}, wantNorm: false }, () => {});
    const marks = (out.results || []).slice(0, 60).map(r => r.marked);
    const good = marks.filter((m, i) => m === truth[i]).length;
    ok(`modelo próprio ${nome}: motor lê a folha desenhada (sintético)`, out.ok && good >= 58, `${good}/60 ok=${out.ok} ${out.error || ''}`);
  }
}


// ---------- evolução da turma (v6.22.0) ----------
{
  const ctx = vm.createContext({ console });
  vm.runInContext([extract(index, 'buildEvolution'), extract(index, 'evolutionText')].join('\n') +
    '\nglobalThis.__evo = { buildEvolution, evolutionText };', ctx);
  const { buildEvolution, evolutionText } = ctx.__evo;
  const rec = (name, examName, grade, day) => ({ name, className: '9A', examName, grade,
    savedAt: `2026-0${day}-10T12:00:00.000Z` });
  const got = buildEvolution([
    rec('Ana', 'Prova 2', 9, 3), rec('Ana', 'Prova 1', 6, 2), rec('Ana', 'Prova 1', 7, 2),
    rec('Bruno', 'Prova 1', 8, 2), rec('Bruno', 'Prova 2', 6, 3),
    rec('Caio', 'Prova 1', 5, 2),
    { name: 'SemNota', className: '9A', examName: 'Prova 1', grade: 'x' },
    { name: 'Duda', className: '', examName: '', grade: 10, savedAt: '2026-02-10T12:00:00.000Z' },
  ], 7);
  const c = got.classes.find(x => x.className === '9A');
  ok('evolução: provas na ordem da correção, média e variação vs anterior',
     c.exams.map(e => e.examName).join(',') === 'Prova 1,Prova 2' &&
     Math.abs(c.exams[0].avg - (7 + 8 + 5) / 3) < 1e-9 &&
     Math.abs(c.exams[1].deltaAvg - (7.5 - 20 / 3)) < 1e-9 &&
     c.exams[0].pctAbove === 67 && got.comparable === 1,
     JSON.stringify(c.exams));
  const ana = c.students.find(st => st.name === 'Ana'), bruno = c.students.find(st => st.name === 'Bruno'),
        caio = c.students.find(st => st.name === 'Caio');
  ok('evolução: recorreção vale a recente, tendência ▲/▼ e aluno de 1 prova sem tendência',
     ana.series.join(',') === '7,9' && ana.trend === '▲' && bruno.trend === '▼' &&
     caio.trend === '' && c.improved === 1 && c.declined === 1,
     JSON.stringify(c.students));
  const txt = evolutionText(got, { version: '6.22.0', date: '28/12/2026' });
  ok('evolução: texto de envio só com números da turma, sem nome de aluno',
     txt.includes('9A') && txt.includes('média') && !txt.includes('Ana') && !txt.includes('Bruno') &&
     buildEvolution([], 7).classes.length === 0 && buildEvolution(null, 'x').cutoff === 7, txt);
  ok('evolução ligada na aba Notas (accordion, render e botões)',
     index.includes('id="evolutionList"') && index.includes('renderEvolution();') &&
     index.includes('data-act="shareEvolution"') && index.includes('shareEvolution:'));
}

// ---------- plano de retomada (v6.23.0) ----------
{
  const ctx = vm.createContext({ console });
  vm.runInContext([extract(index, 'retakeItemsFor'), extract(index, 'buildRetakePlan'), extract(index, 'retakePlanText')].join('\n') +
    '\nglobalThis.__ret = { buildRetakePlan, retakePlanText };', ctx);
  const { buildRetakePlan, retakePlanText } = ctx.__ret;
  const mkRec = (name, className, cols, keyCols, opts = {}) => {
    const answers = new Array(180).fill('-'), key = new Array(180).fill('A');
    for (const [q, a] of Object.entries(cols)) answers[+q - 1] = a;
    for (const [q, k] of Object.entries(keyCols)) key[+q - 1] = k;
    const act = opts.active || [6, 0];
    return { name, className, examName: 'Prova 1', answers: answers.join(''), key: key.join(''),
      reviewPending: !!opts.pending,
      days: [0, 1].map(di => ({ activeCount: act[di], key: key.slice(di * 90, di * 90 + 90).join(''),
        grade: 5, hits: 0 })) };
  };
  const keyCols = { 1: 'A', 2: 'A', 3: 'B', 4: 'B', 5: 'A', 6: 'A' };
  const rows = ['CBAAAB', 'CBAAAA', 'CBBAA-', 'BA-AA-', 'A--BA-', 'A--BA-'];
  const recs = rows.map((r, i) => mkRec(['Zuleica', 'Marcondes', 'Palmira', 'Baltazar', 'Creuza', 'Epitácio'][i],
    '9A', Object.fromEntries([...r].map((a, j) => [j + 1, a])), keyCols));
  const got = buildRetakePlan(recs, { skills: [{ name: 'Astronomia', qs: [2] }, { name: 'Funções', qs: [1, 4] }] });
  ok('retomada: ordena por % de erro, desempata por mais erros e depois menor questão; sem erro e com poucas respostas fica fora',
     got.items.map(x => x.q).join(',') === '2,1,4,3' && got.total === 4 &&
     got.items[0].errPct === 75 && got.items[1].errPct === 67 && got.items[1].wrong === 4 &&
     got.items[3].wrong === 2 && got.sheets === 6 && !got.smallSample &&
     buildRetakePlan(recs, { limit: 2 }).items.length === 2 &&
     buildRetakePlan(recs, { limit: 2 }).total === 4,
     JSON.stringify(got.items));
  const key2 = { 1: '*', 2: 'A', 3: 'A' };
  const recs2 = [['B', 'B', 'B'], ['B', 'B', '-'], ['B', 'A', 'X'], ['B', '-', '-'], ['B', 'X', 'X']]
    .map((r, i) => mkRec('Aluno ' + i, '9A', { 1: r[0], 2: r[1], 3: r[2] }, key2, { active: [3, 0] }));
  const got2 = buildRetakePlan(recs2, {});
  ok('retomada: anulada fora; branco/dupla contam à parte, fora da % de erro',
     got2.items.length === 1 && got2.items[0].q === 2 && got2.items[0].answered === 3 &&
     got2.items[0].wrong === 2 && got2.items[0].errPct === 67 &&
     got2.items[0].blank === 1 && got2.items[0].double === 1 && got2.sheets === 5,
     JSON.stringify(got2.items));
  const txt = retakePlanText(got, { title: '9A · Prova 1', version: '6.23.0', date: '28/12/2026' });
  ok('retomada: distrator mais marcado e habilidade na linha; texto sem nome de aluno, com data e versão',
     got.items[1].topWrong.letter === 'C' && got.items[1].topWrong.count === 3 &&
     got.items[2].topWrong.letter === 'A' && got.items[2].topWrong.count === 4 &&
     got.items[1].skills.join() === 'Funções' && txt.includes('*Q2* (Dia 1)') &&
     txt.includes('75% de erro* (3/4)') && txt.includes('errada mais marcada: B (3)') &&
     txt.includes('🎯 Astronomia') && txt.includes('28/12/2026') && txt.includes('v6.23.0') &&
     !txt.includes('Zuleica') && !txt.includes('Marcondes') && !txt.includes('Epitácio'), txt);
  const day2 = (name, className, a, pending) =>
    mkRec(name, className, { 91: a }, { 91: 'C' }, { active: [0, 5], pending });
  const mixed = [day2('Zuleica', '9A', 'D', true), day2('Marcondes', '9A', 'D'),
                 day2('Palmira', '9B', 'C'), day2('Baltazar', '9B', 'C'), day2('Creuza', '9B', 'C')];
  const onlyA = buildRetakePlan(mixed, { className: '9A' });
  const txtA = retakePlanText(onlyA, { version: '6.23.0', date: '28/12/2026' });
  ok('retomada: filtro de turma, Dia 2, turma pequena entra com todas as folhas e avisa amostra/revisão',
     onlyA.items.length === 1 && onlyA.items[0].q === 91 && onlyA.items[0].day === 2 &&
     onlyA.items[0].errPct === 100 && onlyA.items[0].topWrong.letter === 'D' &&
     onlyA.sheets === 2 && onlyA.smallSample && onlyA.pending === 1 &&
     buildRetakePlan(mixed, { className: '9B' }).items.length === 0 &&
     buildRetakePlan(mixed, {}).groups.length === 2 && buildRetakePlan(mixed, {}).groups[0].items[0].errPct === 100 &&
     txtA.includes('Amostra pequena (2 folha(s))') && txtA.includes('aguardando revisão') &&
     buildRetakePlan([], {}).sheets === 0 && buildRetakePlan(null, null).items.length === 0,
     JSON.stringify(onlyA));
  ok('retomada ligada na aba Notas (accordion, render e botões)',
     index.includes('id="retakeList"') && index.includes('renderRetakePlan();') &&
     index.includes('data-act="shareRetake"') && index.includes('data-act="copyRetake"') &&
     index.includes('shareRetake:') && index.includes('copyRetake:'));
}


// ---------- simular anulação de questão (v6.24.0) ----------
{
  const ctx = vm.createContext({ console });
  vm.runInContext([extract(index, 'buildAnnulSimulation'), extract(index, 'annulSimulationText')].join('\n') +
    '\nglobalThis.__annul = { buildAnnulSimulation, annulSimulationText };', ctx);
  const { buildAnnulSimulation, annulSimulationText } = ctx.__annul;
  // Dia 1 com 10 questões, gabarito todo A, nota máxima 10 (fórmula do app:
  // anulada = ponto p/ todos, total do dia não muda).
  const mk = (name, className, ans1, opts = {}) => {
    const key1 = (opts.key1 || 'A'.repeat(10)).padEnd(90, 'A');
    const days = [{ activeCount: opts.act1 || 10, maxGrade: opts.max1 || 10,
      grade: opts.grade1 || 0, hits: 0, answers: ans1.padEnd(90, '-'), key: key1 }, opts.day2 || null];
    return { name, className, examName: 'Prova 1', reviewPending: !!opts.pending, days,
      answers: (ans1.padEnd(90, '-') + '-'.repeat(90)), key: key1 + 'A'.repeat(90) };
  };
  const recs = [
    mk('Aluno A', '9A', 'AAAAAABBBB'),   // acertou a Q1: 6/10, fica igual
    mk('Aluno B', '9A', 'BAAAAAABBB'),   // errou a Q1: 6/10 -> 7/10, cruza o corte 7
    mk('Aluno C', '9A', '-BBBBBBBBB'),   // branco na Q1: 0 -> 1
    mk('Aluno D', '9A', 'XAAAAAAAAA', { pending: true }), // dupla na Q1: 9 -> 10
  ];
  const before = JSON.stringify(recs);
  const got = buildAnnulSimulation(recs, { day: 1, question: 1, activeLimit: 10,
    key: 'A'.repeat(180), keyDefined: true, cutoff: 7,
    skills: [{ name: 'Astronomia', qs: [1] }] });
  ok('anulação: quem acertou fica igual; erro/branco/dupla ganha 1 acerto (ponto p/ todos)',
     got.ok && got.sheets === 4 && got.correct === 1 && got.up === 3 && got.same === 1 &&
     got.down === 0 && got.maxGain === 1 && got.maxLoss === 0 && got.key === 'A' &&
     got.skills.join() === 'Astronomia' && got.pending === 1,
     JSON.stringify(got));
  ok('anulação: média atual -> simulada e cruzamento do corte p/ cima (ninguém desce)',
     Math.abs(got.avgNow - 5.25) < 1e-9 && Math.abs(got.avgSim - 6) < 1e-9 &&
     got.crossUp === 1 && got.crossDown === 0 &&
     JSON.stringify(recs) === before,   // prévia não altera folha nenhuma
     JSON.stringify(got));
  const txt = annulSimulationText(got, { title: '9A · Prova 1', version: '6.24.0', date: '28/12/2026' });
  ok('anulação: texto de envio só com números, sem nome de aluno, com aviso de simulação',
     txt.includes('*Q1* (Dia 1, questão 1 do dia)') && txt.includes('gabarito atual: A') &&
     txt.includes('Média da turma: *5,25 → 6,00* (+0,75)') && txt.includes('🎯 Astronomia') &&
     txt.includes('É só simulação') && txt.includes('v6.24.0') &&
     !txt.includes('Aluno A') && !txt.includes('Aluno B'), txt);
  // dois dias: nota final = média das notas dos dias (escalas iguais)
  const twoDays = [mk('Aluno E', '9A', 'BAAAAABBBB', { grade1: 5,
    day2: { activeCount: 10, maxGrade: 10, grade: 8, hits: 8,
            answers: 'AAAAAAAA'.padEnd(90, '-'), key: 'A'.repeat(90) } })];
  const got2 = buildAnnulSimulation(twoDays, { day: 1, question: 1, activeLimit: 10, cutoff: 7 });
  ok('anulação: dois dias combinam como no app (média dos dias) e cruza o corte',
     got2.ok && Math.abs(got2.avgNow - 6.5) < 1e-9 && Math.abs(got2.avgSim - 7) < 1e-9 &&
     got2.crossUp === 1 && got2.maxGain === 0.5, JSON.stringify(got2));
  // escalas diferentes: média ponderada pelas questões ativas
  const weighted = [mk('Aluno F', '9A', 'BAAAAABBBB', { grade1: 5,
    day2: { activeCount: 30, maxGrade: 100, grade: 80, hits: 24,
            answers: 'A'.repeat(24).padEnd(90, 'B'), key: 'A'.repeat(90) } })];
  const gotW = buildAnnulSimulation(weighted, { day: 1, question: 1, activeLimit: 10, cutoff: 7 });
  ok('anulação: escalas diferentes ponderam pelas questões ativas, como no app',
     Math.abs(gotW.avgNow - 61.25) < 1e-9 && Math.abs(gotW.avgSim - 61.5) < 1e-9,
     JSON.stringify(gotW));
  // bordas: já anulada (gabarito atual e folha), fora do ativo, sem gabarito, sem folha
  const annulledKey = '*' + 'A'.repeat(179);
  const mixed = [mk('Aluno G', '9A', 'BBBBBBBBBB', { key1: '*AAAAAAAAA' }),
                 mk('Aluno H', '9B', 'BBBBBBBBBB')];
  ok('anulação: já anulada/fora do ativo/sem gabarito/sem folha avisam sem simular',
     buildAnnulSimulation(recs, { day: 1, question: 1, activeLimit: 10, key: annulledKey }).reason === 'ja-anulada' &&
     buildAnnulSimulation(recs, { day: 1, question: 11, activeLimit: 10 }).reason === 'questao-fora' &&
     buildAnnulSimulation(recs, { day: 1, question: 0, activeLimit: 10 }).reason === 'questao-fora' &&
     buildAnnulSimulation(recs, { day: 1, question: 'x', activeLimit: 10 }).reason === 'questao-fora' &&
     buildAnnulSimulation(recs, { day: 1, question: 1, activeLimit: 10, keyDefined: false }).reason === 'sem-gabarito' &&
     buildAnnulSimulation(recs, { day: 2, question: 1, activeLimit: 10 }).reason === 'sem-folhas' &&
     buildAnnulSimulation([], { day: 1, question: 1, activeLimit: 10 }).reason === 'sem-folhas' &&
     buildAnnulSimulation(null, null).ok === false);
  const gotMixed = buildAnnulSimulation(mixed, { day: 1, question: 1, activeLimit: 10, className: '9A' });
  const gotAll = buildAnnulSimulation(mixed, { day: 1, question: 1, activeLimit: 10 });
  ok('anulação: filtro de turma respeitado; folha com questão já anulada fica fora e é contada',
     gotMixed.reason === 'ja-anulada' && gotMixed.sheets === 0 &&
     gotAll.ok && gotAll.sheets === 1 && gotAll.excludedAnnulled === 1 &&
     Math.abs(gotAll.avgSim - 1) < 1e-9, JSON.stringify({ gotMixed, gotAll }));
  // Dia 2: número no dia vira numeração geral (Q91) p/ habilidade
  const day2Rec = [{ name: 'Aluno I', className: '9A', examName: 'Prova 1',
    answers: '-'.repeat(90) + 'B'.padEnd(90, '-'), key: 'A'.repeat(180),
    days: [null, { activeCount: 10, maxGrade: 10, grade: 0, hits: 0,
                   answers: 'BBBBBBBBBB'.padEnd(90, '-'), key: 'A'.repeat(90) }] }];
  const gotD2 = buildAnnulSimulation(day2Rec, { day: 2, question: 1, activeLimit: 10,
    skills: [{ name: 'Funções', qs: [91] }] });
  ok('anulação: Dia 2 usa questão no dia e mostra a numeração geral Q91 + habilidade',
     gotD2.ok && gotD2.q === 91 && gotD2.day === 2 && gotD2.skills.join() === 'Funções' &&
     Math.abs(gotD2.avgNow - 0) < 1e-9 && Math.abs(gotD2.avgSim - 1) < 1e-9,
     JSON.stringify(gotD2));
  ok('anulação ligada na aba Notas (accordion, campos, render e botões)',
     index.includes('id="annulDay"') && index.includes('id="annulQuestion"') &&
     index.includes('id="annulSimResult"') && index.includes('data-act="simulateAnnul"') &&
     index.includes('data-act="shareAnnulSim"') && index.includes('data-act="copyAnnulSim"') &&
     index.includes('simulateAnnul:') && index.includes('shareAnnulSim:') &&
     index.includes('copyAnnulSim:') && index.includes('refreshAnnulSim();'));
}

// ---------- quantos acertos faltam para o corte (v6.26.0) ----------
{
  const ctx = vm.createContext({ console });
  vm.runInContext([extract(index, 'reportFooter'), extract(index, 'buildMissingHits'),
    extract(index, 'missingHitsText')].join('\n') +
    '\nglobalThis.__missing = { buildMissingHits, missingHitsText };', ctx);
  const { buildMissingHits, missingHitsText } = ctx.__missing;
  const day = (ans, opts = {}) => ({ activeCount: opts.act || 10,
    maxGrade: opts.max || 10, grade: 0, hits: 0,
    answers: ans.padEnd(90, '-'), key: (opts.key || 'A'.repeat(10)).padEnd(90, 'A') });
  const rec = (name, days, opts = {}) => ({ name, className: opts.className || '9A',
    examName: 'Prova 1', reviewPending: !!opts.pending, days,
    answers: days.map(d => d ? d.answers : '-'.repeat(90)).join(''),
    key: days.map(d => d ? d.key : 'A'.repeat(90)).join('') });
  const recs = [
    rec('Perto', [day('AAAAAABBBB'), null]),          // 6,0 -> falta 1 acerto p/ 7
    rec('Longe', [day('AAABBBBBBB'), null], { pending: true }), // 3,0 -> faltam 4
    rec('Acima', [day('AAAAAAAAAB'), null]),          // 9,0 já atingiu
    rec('AnuladaConta', [day('BBBBBBBBBB', { key: '*AAAAAAAAA' }), null]), // anulada = ponto: 1,0 -> faltam 6
  ];
  const before = JSON.stringify(recs);
  const got = buildMissingHits(recs, 7);
  ok('faltam: mínimo exato por aluno, do mais perto p/ o mais longe, acima fora da lista',
     got.total === 4 && got.above === 1 && got.rows.length === 3 &&
     got.rows[0].name === 'Perto' && got.rows[0].needed === 1 && got.rows[0].gradeAfter === 7 &&
     got.rows[1].name === 'Longe' && got.rows[1].needed === 4 && got.rows[1].gradeAfter === 7 &&
     got.rows[2].name === 'AnuladaConta' && got.rows[2].grade === 1 && got.rows[2].needed === 6 &&
     got.pending === 1 && JSON.stringify(recs) === before,
     JSON.stringify(got));
  // dois dias, escalas iguais: final = média dos dias; acerto vale igual nos dois
  const two = [rec('DoisDias', [day('AAAAABBBBB'), day('AAAAAAABBB')])]; // 5 e 7 -> 6,0; +2 acertos -> 7
  const got2 = buildMissingHits(two, 7);
  ok('faltam: dois dias combinam como no app (média) e distribuição soma o mínimo',
     got2.rows.length === 1 && got2.rows[0].grade === 6 && got2.rows[0].needed === 2 &&
     got2.rows[0].gradeAfter === 7 &&
     got2.rows[0].split.reduce((n, x) => n + x.extra, 0) === 2,
     JSON.stringify(got2));
  // escalas diferentes: ponderado pelas questões; acerto no Dia 2 vale mais
  const weighted = [rec('Ponderado', [day('AAAAABBBBB'), day('B'.repeat(30), { act: 30, max: 100, key: 'A'.repeat(30) })])];
  const gotW = buildMissingHits(weighted, 7); // final 1,25; 3 acertos no Dia 2 -> 8,75 (2 nao bastam: 6,25)
  ok('faltam: escalas diferentes ponderam e preferem o dia em que o acerto vale mais',
     gotW.rows.length === 1 && gotW.rows[0].grade === 1.25 && gotW.rows[0].needed === 3 &&
     gotW.rows[0].gradeAfter === 8.75 &&
     gotW.rows[0].split.length === 1 && gotW.rows[0].split[0].day === 2 && gotW.rows[0].split[0].extra === 3,
     JSON.stringify(gotW));
  // impossível: corte acima da nota máxima do dia
  const impossible = [rec('SemChance', [day('BBBBBBBBBB', { max: 5 }), null])];
  const gotI = buildMissingHits(impossible, 7);
  ok('faltam: nem acertando tudo atinge o corte -> needed null sinalizado',
     gotI.rows.length === 1 && gotI.rows[0].needed === null && gotI.impossible === 1,
     JSON.stringify(gotI));
  // sem detalhe válido (gabarito inválido) não é estimado; corte inválido vira 7
  const bad = [rec('SemDetalhe', [day('BBBBBBBBBB', { key: 'ZAAAAAAAAA' }), null])];
  const gotB = buildMissingHits(bad, 'x');
  ok('faltam: folha sem gabarito válido não é estimada; corte inválido usa 7',
     gotB.cutoff === 7 && gotB.semDetalhe === 1 && gotB.rows.length === 0,
     JSON.stringify(gotB));
  const txt = missingHitsText(got, { title: '9A · Prova 1', version: '6.26.0', date: '28/12/2026' });
  ok('faltam: texto de envio com faltam/nota resultante/revisão e aviso de referência',
     txt.includes('*🎯 Quantos acertos faltam para o corte — 9A · Prova 1*') &&
     txt.includes('1. Perto (9A) — nota *6,00* · faltam *1 acerto* → 7,00') &&
     txt.includes('faltam *4 acertos*') && txt.includes('⚠️ revisão') &&
     txt.includes('nada foi alterado') && txt.includes('v6.26.0'), txt);
  ok('faltam ligado na aba Notas (accordion, lista, render e botões)',
     index.includes('id="missingList"') && index.includes('data-act="shareMissing"') &&
     index.includes('data-act="copyMissing"') && index.includes('shareMissing:') &&
     index.includes('copyMissing:') && index.includes('renderMissingHits();'));
}


// ---------- estabilização v6.26.0 ----------
{
  const acts = new Set([...index.matchAll(/data-act="([\w-]+)"/g)].map(m => m[1]));
  const block = index.slice(index.indexOf('const ACTIONS = {'), index.indexOf('\n};', index.indexOf('const ACTIONS = {')));
  const wired = new Set([...block.matchAll(/^\s{2}(\w+)[:,]/gm)].map(m => m[1]));
  ok('auditoria: todo botão data-act tem ação ligada', [...acts].every(a => wired.has(a)),
     [...acts].filter(a => !wired.has(a)).join(','));
  const ids = [...index.matchAll(/\bid="([A-Za-z][\w-]*)"/g)].map(m => m[1]);
  const refs = [...index.matchAll(/\$\('([\w-]+)'\)/g)].map(m => m[1]);
  ok('auditoria: sem id duplicado e toda referência $() existe (ou nasce dinâmica)',
     new Set(ids).size === ids.length &&
     refs.every(r => ids.includes(r) || ['btnBatchReview', 'sheetQr'].includes(r)),
     refs.filter(r => !ids.includes(r)).join(','));
  ok('folha antiga e com nome usam a geometria exata do modelo próprio',
     !index.includes('sheetColsHtml') &&
     (index.match(/buildOwnSheetHtml\(\{ layout: 'conforto'/g) || []).length >= 2);
  const ctx = vm.createContext({ console });
  vm.runInContext([extract(index, 'buildEvolution'), extract(index, 'retakeItemsFor'),
    extract(index, 'buildRetakePlan'), extract(index, 'retakePlanText')].join('\n') +
    '\nglobalThis.__stab = { buildEvolution, buildRetakePlan, retakePlanText };', ctx);
  const { buildEvolution, buildRetakePlan, retakePlanText } = ctx.__stab;
  const evo = buildEvolution([
    { name: 'Ana', className: '9A', examName: 'P1', grade: 8, savedAt: '2026-02-10T12:00:00Z' },
    { name: 'Bruno', className: '9A', examName: 'P1', grade: null, savedAt: '2026-02-10T12:00:00Z' },
    { name: 'Caio', className: '9A', examName: 'P1', grade: '', savedAt: '2026-02-10T12:00:00Z' },
  ], 70);
  ok('estabilização: nota ausente não vira zero na evolução; corte acima de 10 é aceito',
     evo.classes[0].exams[0].count === 1 && evo.classes[0].exams[0].avg === 8 && evo.cutoff === 70,
     JSON.stringify(evo));
  const mk = (examName, a, k, day) => ({ name: 'Aluno ' + a + examName, className: '9A', examName,
    answers: (a + '-'.repeat(179)).slice(0, 180), savedAt: `2026-0${day}-10T12:00:00Z`,
    days: [{ activeCount: 1, key: k.padEnd(90, 'A'), answers: a.padEnd(90, '-') }, null] });
  const plan = buildRetakePlan([mk('P1', 'B', 'A', 2), mk('P1', 'B', 'A', 2), mk('P1', 'B', 'A', 2),
                                mk('P2', 'A', 'B', 3), mk('P2', 'A', 'B', 3), mk('P2', 'A', 'B', 3)], {});
  const planTxt = retakePlanText(plan, { version: '6.26.0', date: '28/12/2026' });
  ok('estabilização: plano de retomada separa provas com gabaritos diferentes',
     plan.groups.length === 2 && plan.groups[0].examName === 'P2' && plan.groups[0].items[0].key === 'B' &&
     plan.groups[1].items[0].key === 'A' && planTxt.includes('9A · P2') && planTxt.includes('9A · P1'),
     JSON.stringify(plan.groups.map(g => [g.examName, g.items[0] && g.items[0].key])));
}

// ---------- conferência final antes de lançar (v6.27.0) ----------
{
  const ctx = vm.createContext({ console });
  vm.runInContext([extract(index, 'normalizeNameKey'), extract(index, 'reportFooter'),
    extract(index, 'buildFinalCheck'), extract(index, 'finalCheckText')].join('\n') +
    '\nglobalThis.__final = { buildFinalCheck, finalCheckText };', ctx);
  const { buildFinalCheck, finalCheckText } = ctx.__final;
  const rec = (name, opts = {}) => ({ name, className: opts.className ?? '9A',
    examName: opts.examName ?? 'Prova 1', grade: 'grade' in opts ? opts.grade : 8,
    reviewPending: !!opts.pending, savedAt: opts.savedAt || '2026-06-10T12:00:00Z' });
  const roster = { students: [{ name: 'Ana' }, { name: 'Bruno' }, { name: 'Carla' }],
    className: '9A', examName: 'Prova 1' };
  // tudo ok: pronto para lançar
  const okGot = buildFinalCheck([rec('Ana'), rec('Bruno', { grade: 0 }), rec('Carla', { grade: 10 })], roster);
  ok('conferência: tudo certo -> pronto, zero pontos (nota 0 é nota, não ausência)',
     okGot.ready && okGot.issueCount === 0 && okGot.total === 3 &&
     okGot.missingStudents.length === 0 && okGot.offRoster.length === 0,
     JSON.stringify(okGot));
  // sem folha: sem lista não inventa ponto; com lista, todos sem folha
  const empty = buildFinalCheck([], null);
  const emptyRoster = buildFinalCheck(null, roster);
  ok('conferência: sem folha não é "pronto"; com lista, lista inteira sem folha',
     empty.total === 0 && !empty.ready && empty.issueCount === 0 &&
     empty.missingStudents === null && emptyRoster.missingStudents.length === 3 &&
     emptyRoster.issueCount === 3 && !emptyRoster.ready,
     JSON.stringify({ empty, emptyRoster }));
  // duplicata: mesmo aluno+turma+prova (caixa/acento não escondem); outra prova/turma não
  const dupRecs = [
    rec('Ana', { grade: 5, savedAt: '2026-06-08T12:00:00Z' }),
    rec('ANA ', { grade: 8, savedAt: '2026-06-10T12:00:00Z' }),
    rec('Ana', { grade: 6, savedAt: '2026-06-09T12:00:00Z' }),
    rec('Ana', { examName: 'Prova 2' }), rec('Ana', { className: '9B' }), rec('Bruno'),
  ];
  const before = JSON.stringify(dupRecs);
  const dup = buildFinalCheck(dupRecs, null);
  ok('conferência: duplicata conta as folhas e vale a mais recente (nota/data), sem alterar nada',
     dup.duplicates.length === 1 && dup.duplicates[0].count === 3 &&
     dup.duplicates[0].latestGrade === 8 &&
     dup.duplicates[0].latestTs === Date.parse('2026-06-10T12:00:00Z') &&
     JSON.stringify(dupRecs) === before,
     JSON.stringify(dup.duplicates));
  // empate de data: a última salva na lista vale
  const tie = buildFinalCheck([rec('Ana', { grade: 5 }), rec('Ana', { grade: 9 })], null);
  ok('conferência: duplicata com mesma data vale a última da lista',
     tie.duplicates[0].latestGrade === 9, JSON.stringify(tie.duplicates));
  // sem nota: null, '', ausente e texto contam; 0 não
  const noGrade = buildFinalCheck([
    rec('A', { grade: null }), rec('B', { grade: '' }), rec('C', { grade: undefined }),
    rec('D', { grade: 'x' }), rec('E', { grade: 0 }), rec('F', { grade: '7.5' }),
  ], null);
  ok('conferência: sem nota pega null/""/ausente/inválida e nunca trata 0 como ausência',
     noGrade.noGrade.map(x => x.name).join() === 'A,B,C,D' && noGrade.issueCount === 4,
     JSON.stringify(noGrade.noGrade));
  // revisão + lista: sem folha, fora da lista e escopo turma+prova
  const mixed = buildFinalCheck([
    rec('Ana', { pending: true }), rec('Bruno', { examName: 'Prova 2' }),
    rec('Davi', { pending: true }), rec('Carla', { className: '9B' }),
  ], roster);
  ok('conferência: revisão, aluno da lista sem folha (escopo prova/turma) e nome fora da lista',
     mixed.review.map(x => x.name).join() === 'Ana,Davi' &&
     mixed.missingStudents.join() === 'Bruno,Carla' &&
     mixed.offRoster.length === 1 && mixed.offRoster[0].name === 'Davi' &&
     mixed.offRoster[0].reviewPending && mixed.issueCount === 5 && !mixed.ready,
     JSON.stringify(mixed));
  // sem lista aplicável: seção omitida (null), texto avisa em vez de fingir conferido
  const noRosterTxt = finalCheckText(buildFinalCheck([rec('Ana')], null),
    { title: '9A · Prova 1', version: '6.27.0', date: '28/12/2026' });
  ok('conferência: sem lista a parte da lista é omitida e o texto diz que não conferiu',
     noRosterTxt.includes('Lista da turma não conferida') &&
     noRosterTxt.includes('Pronto para lançar') && noRosterTxt.includes('v6.27.0'),
     noRosterTxt);
  // texto completo + teto de 10 nomes por seção
  const many = buildFinalCheck(Array.from({ length: 12 }, (_, i) =>
    rec('Aluno ' + String(i + 1).padStart(2, '0'), { pending: true })), null);
  const manyTxt = finalCheckText(many, { version: '6.27.0', date: '28/12/2026' });
  const dupTxt = finalCheckText(dup, { title: '9A · Prova 1', version: '6.27.0', date: '28/12/2026' });
  ok('conferência: texto com veredito, contagem, teto de 10 + "e mais N" e duplicata explicada',
     manyTxt.includes('12 pontos para conferir') && manyTxt.includes('Aguardando revisão (12)') &&
     manyTxt.includes('… e mais 2') && !manyTxt.includes('Aluno 11') &&
     dupTxt.includes('1 ponto para conferir') &&
     dupTxt.includes('3 folhas — vale a mais recente (nota 8,00') &&
     dupTxt.includes('nada foi alterado'),
     manyTxt + '\n---\n' + dupTxt);
  ok('conferência: texto sem folha salva avisa e não diz pronto',
     finalCheckText(empty, { version: '6.27.0' }).includes('Nenhuma folha salva para conferir.'));
  // ligação na aba Notas + nenhuma ação interna duplicada (colisão copyMissing)
  const block = index.slice(index.indexOf('const ACTIONS = {'), index.indexOf('\n};', index.indexOf('const ACTIONS = {')));
  const keys = [...block.matchAll(/^\s{2}(\w+)[:,]/gm)].map(m => m[1]);
  ok('conferência ligada na aba Notas e ACTIONS sem chave duplicada',
     index.includes('id="finalCheckList"') && index.includes('data-act="shareFinalCheck"') &&
     index.includes('data-act="copyFinalCheck"') && index.includes('shareFinalCheck:') &&
     index.includes('copyFinalCheck:') && index.includes('renderFinalCheck();') &&
     index.includes('data-act="copyRosterMissing"') && index.includes('copyRosterMissing:') &&
     new Set(keys).size === keys.length,
     keys.filter((k, i) => keys.indexOf(k) !== i).join(','));
}

// ---------- brancos e duplas por aluno (v6.28.0) ----------
{
  const ctx = vm.createContext({ console });
  vm.runInContext(['function fmt(v, d) { return (+v).toFixed(d == null ? 1 : d).replace(".", ","); }',
    extract(index, 'reportFooter'), extract(index, 'buildBlankDouble'),
    extract(index, 'blankDoubleText')].join('\n') +
    '\nglobalThis.__bd = { buildBlankDouble, blankDoubleText };', ctx);
  const { buildBlankDouble, blankDoubleText } = ctx.__bd;
  const rec = (name, answers, key, extra = {}) => ({ name, className: '9A', examName: 'Prova 1',
    grade: extra.grade ?? 5, reviewPending: !!extra.pending, answers, key,
    days: [{ activeCount: extra.act ?? answers.length, answers, key }] });
  // Ana: 10 ativas, 1 anulada (branco nela não conta), 3 brancos, 1 dupla
  const ana = rec('Ana', 'A---XABC-D', 'A*AAAAAAAA', { grade: 4 });
  const bruno = rec('Bruno', 'ABCDEABCDE', 'ABCDEABCDE', { grade: 10 });
  const carla = rec('Carla', 'XXX-------', 'AAAAAAAAAA', { grade: 0, pending: true });
  const got = buildBlankDouble([bruno, ana, carla, { name: 'Sem detalhe' }, null]);
  const a = got.rows.find(x => x.name === 'Ana'), c = got.rows.find(x => x.name === 'Carla');
  ok('brancos/duplas: anulada fora do denominador e contagem por aluno',
     a.total === 9 && a.blank === 3 && a.double === 1 && a.annulled === 1 && a.marked === 5 &&
     a.blankQs.join() === '3,4,9' && a.doubleQs.join() === '5', JSON.stringify(a));
  ok('brancos/duplas: ordena por branco+dupla, sinaliza muitos e resume a turma',
     got.rows[0].name === 'Carla' && c.manyBlank && c.manyDouble && a.manyBlank && !a.manyDouble &&
     got.students === 3 && got.clean === 1 && got.manyBlank === 2 && got.manyDouble === 1 &&
     got.pending === 1 && got.semDetalhe === 1 && got.blank === 10 && got.double === 4,
     JSON.stringify(got));
  const txt = blankDoubleText(got, { title: '9A · Prova 1', version: '6.28.0', date: '28/12/2026' });
  ok('brancos/duplas: texto com resumo, questões, avisos e sem inventar detalhe',
     txt.includes('Brancos e duplas por aluno — 9A · Prova 1') && txt.includes('Carla') &&
     txt.includes('muitos brancos') && txt.includes('muitas duplas') &&
     txt.includes('Em branco: Q4') && txt.includes('Dupla: Q1') &&
     txt.includes('aguardando revisão') && txt.includes('sem detalhe por dia') &&
     txt.includes('nada foi alterado') && txt.includes('v6.28.0'), txt);
  const empty = buildBlankDouble([]);
  const cleanTxt = blankDoubleText(buildBlankDouble([bruno]), { version: '6.28.0' });
  ok('brancos/duplas: vazio e turma limpa avisam sem fingir',
     empty.students === 0 && blankDoubleText(empty, { version: '6.28.0' }).includes('Nenhuma folha') &&
     cleanTxt.includes('Ninguém deixou questão em branco'), cleanTxt);
  ok('brancos/duplas: ligado na aba Notas (card, render e ações)',
     index.includes('id="blankDoubleList"') && index.includes('data-act="shareBlankDouble"') &&
     index.includes('data-act="copyBlankDouble"') && index.includes('shareBlankDouble:') &&
     index.includes('copyBlankDouble:') && index.includes('renderBlankDouble();'));
}


// ---------- faixas de nota (v6.29.0) ----------
{
  const ctx = vm.createContext({ console });
  vm.runInContext(['function fmt(v, d) { return (+v).toFixed(d == null ? 1 : d).replace(".", ","); }',
    extract(index, 'reportFooter'), extract(index, 'buildGradeBands'),
    extract(index, 'gradeBandsText')].join('\n') +
    '\nglobalThis.__gb = { buildGradeBands, gradeBandsText };', ctx);
  const { buildGradeBands, gradeBandsText } = ctx.__gb;
  const rec = (grade, extra = {}) => ({ name: extra.name || 'Aluno Secreto', grade,
    reviewPending: !!extra.pending });
  const grades = [0, 3.9, 4, 5.9, 6, 7.9, 8, 8.9, 9, 10];
  const recs = [...grades.map((g, i) => rec(g, { pending: i === 0 })),
    rec(null), rec(''), rec('x'), null];
  const before = JSON.stringify(recs);
  const got = buildGradeBands(recs, 7, 10);
  ok('faixas: fronteiras 4/6/8/9 sobem de faixa e cada faixa conta 2 (20%)',
     got.count === 10 && got.bands.map(b => b.count).join() === '2,2,2,2,2' &&
     got.bands.every(b => Math.abs(b.pct - 20) < 1e-9) &&
     got.bands[0].label === 'Abaixo de 4' && got.bands[4].label === '9 ou mais',
     JSON.stringify(got.bands));
  ok('faixas: média/mediana/quartis/min/max e acima do corte exatos',
     Math.abs(got.avg - 6.36) < 1e-9 && Math.abs(got.median - 6.95) < 1e-9 &&
     Math.abs(got.q1 - 4.475) < 1e-9 && Math.abs(got.q3 - 8.675) < 1e-9 &&
     Math.abs(got.iqr - 4.2) < 1e-9 && got.min === 0 && got.max === 10 &&
     got.above === 5 && got.below === 5 && got.pctAbove === 50,
     JSON.stringify(got));
  ok('faixas: sem nota nunca vira zero, revisão sinalizada, nada alterado',
     got.noGrade === 3 && got.pending === 1 && JSON.stringify(recs) === before,
     JSON.stringify({ noGrade: got.noGrade, pending: got.pending }));
  const txt = gradeBandsText(got, { title: '9A · Prova 1', version: '6.29.0', date: '28/12/2026' });
  ok('faixas: texto só com números, sem nome de aluno, com avisos',
     txt.includes('Faixas de nota — 9A · Prova 1') && txt.includes('Acima do corte 7,0: 5 (50,0%)') &&
     txt.includes('• 6 a menos de 8: 2 (20,0%)') && txt.includes('Faixa mais cheia: Abaixo de 4') &&
     txt.includes('aguardando revisão') && txt.includes('sem nota não entraram') &&
     txt.includes('sem nome de aluno') && !txt.includes('Aluno Secreto') && txt.includes('v6.29.0'), txt);
  // escala diferente de 10, nota acima da escala e corte fora da escala
  const big = buildGradeBands([rec(39), rec(40), rec(90), rec(110)], 70, 100);
  const clamped = buildGradeBands([rec(5)], 999, 10);
  const fallback = buildGradeBands([rec(5)], 'x', 0);
  ok('faixas: escala 100, nota acima da escala na faixa de cima, corte limitado',
     big.bands.map(b => b.count).join() === '1,1,0,0,2' && big.above === 2 &&
     big.bands[0].label === 'Abaixo de 40' && clamped.cutoff === 10 &&
     fallback.scale === 10 && fallback.cutoff === 7,
     JSON.stringify({ big: big.bands, clamped: clamped.cutoff, fallback }));
  const empty = buildGradeBands([rec(null)], 7, 10);
  ok('faixas: vazio avisa sem fingir distribuição',
     empty.count === 0 && empty.median === null && empty.topBand === null &&
     gradeBandsText(empty, { version: '6.29.0' }).includes('Nenhuma nota salva') &&
     gradeBandsText(empty, { version: '6.29.0' }).includes('nunca vira zero'));
  ok('faixas: ligado na aba Notas (card, render e ações)',
     index.includes('id="gradeBandsList"') && index.includes('data-act="shareGradeBands"') &&
     index.includes('data-act="copyGradeBands"') && index.includes('shareGradeBands:') &&
     index.includes('copyGradeBands:') && index.includes('renderGradeBands();'));
}

// ---------- Dia 1 x Dia 2 (v6.30.0) ----------
{
  const ctx = vm.createContext({ console });
  vm.runInContext(['function fmt(v, d) { return (+v).toFixed(d == null ? 1 : d).replace(".", ","); }',
    extract(index, 'reportFooter'), extract(index, 'buildDayCompare'),
    extract(index, 'dayCompareText')].join('\n') +
    '\nglobalThis.__dc = { buildDayCompare, dayCompareText };', ctx);
  const { buildDayCompare, dayCompareText } = ctx.__dc;
  const day = (hits, activeCount) => ({ hits, activeCount });
  const recs = [
    { name: 'Ana', className: '9A', days: [day(45, 90), day(72, 90)] },   // 50 -> 80 (+30)
    { name: 'Beto', className: '9A', days: [day(80, 100), day(30, 50)], reviewPending: true }, // 80 -> 60 (-20)
    { name: 'Cida', className: '9A', days: [day(60, 100), day(63, 100)] }, // 60 -> 63 estável
    { name: 'Davi', className: '9A', days: [day(10, 20), null] },          // só Dia 1
    { name: 'Eva', className: '9A', days: [null, day(5, 10)] },            // só Dia 2
    { name: 'Fabi', className: '9A', days: [null, null] },                 // sem detalhe
    { name: 'Gabi', className: '9A', days: [day('', 90), day('x', 90)] },  // inválido = sem dia
    null
  ];
  const before = JSON.stringify(recs);
  const got = buildDayCompare(recs);
  ok('dia1xdia2: contagens por dia, só um dia e sem detalhe',
     got.count1 === 4 && got.count2 === 4 && got.both === 3 && got.only1 === 1 &&
     got.only2 === 1 && got.none === 2 && got.pending === 1, JSON.stringify(got));
  ok('dia1xdia2: médias por % de acerto e variação média exatas',
     Math.abs(got.avg1 - (50 + 80 + 60 + 50) / 4) < 1e-9 &&
     Math.abs(got.avg2 - (80 + 60 + 63 + 50) / 4) < 1e-9 &&
     Math.abs(got.avgBoth1 - 190 / 3) < 1e-9 && Math.abs(got.avgBoth2 - 203 / 3) < 1e-9 &&
     Math.abs(got.avgDelta - 13 / 3) < 1e-9, JSON.stringify(got));
  ok('dia1xdia2: subiu/estável/caiu no limiar de 5 p.p. e maiores alta/queda',
     got.improved === 1 && got.stable === 1 && got.declined === 1 &&
     got.topRise[0].name === 'Ana' && got.topDrop[0].name === 'Beto' &&
     JSON.stringify(recs) === before, JSON.stringify(got.rows));
  const txt = dayCompareText(got, { title: '9A · Prova 1', version: '6.30.0', date: '29/12/2026' });
  ok('dia1xdia2: texto com médias, altas/quedas e avisos',
     txt.includes('Dia 1 × Dia 2 — 9A · Prova 1') && txt.includes('Com os dois dias: 3') &&
     txt.includes('Ana: 50,0% → 80,0% (+30,0 p.p.)') && txt.includes('Beto: 80,0% → 60,0% (-20,0 p.p.)') &&
     txt.includes('nunca vira zero') && txt.includes('aguardando revisão') &&
     txt.includes('Confira o destinatário') && txt.includes('v6.30.0'), txt);
  const oneDay = buildDayCompare([{ name: 'Ana', days: [day(9, 10), null] }]);
  const empty = buildDayCompare([]);
  ok('dia1xdia2: um dia só e vazio avisam sem fingir comparação',
     oneDay.both === 0 && dayCompareText(oneDay, { version: '6.30.0' }).includes('Nenhum aluno tem os dois dias') &&
     empty.count1 === 0 && dayCompareText(empty, { version: '6.30.0' }).includes('Nenhum dia corrigido'));
  ok('dia1xdia2: ligado na aba Notas (card, render e ações)',
     index.includes('id="dayCompareList"') && index.includes('data-act="shareDayCompare"') &&
     index.includes('data-act="copyDayCompare"') && index.includes('shareDayCompare:') &&
     index.includes('copyDayCompare:') && index.includes('renderDayCompare();'));
}


// ---------- discriminação das questões (v6.31.0) ----------
{
  const ctx = vm.createContext({ console });
  vm.runInContext(['function fmt(v, d) { return (+v).toFixed(d == null ? 1 : d).replace(".", ","); }',
    extract(index, 'reportFooter'), extract(index, 'buildDiscrimination'),
    extract(index, 'discriminationText')].join('\n') +
    '\nglobalThis.__disc = { buildDiscrimination, discriminationText };', ctx);
  const { buildDiscrimination, discriminationText } = ctx.__disc;
  const rec = (grade, ans, extra = {}) => ({
    name: extra.name || 'Aluno Secreto', className: extra.className || '9A',
    examName: extra.examName || 'Prova 1', grade, reviewPending: !!extra.pending,
    days: extra.days !== undefined ? extra.days
      : [{ activeCount: ans.length, answers: ans, key: extra.key || 'AAA*' }, null],
    answers: ans, key: extra.key || 'AAA*'
  });
  // 10 folhas válidas (notas 10..1, grupos de 3 = 27% de 10), gabarito AAA*:
  // Q1: superiores 3/3, inferiores 0/3 (erro, branco e dupla) -> D +1 (boa)
  // Q2: superiores 0/3, inferiores 3/3 -> D -1 (negativa, conferir gabarito)
  // Q3: superiores 2/3, inferiores 2/3 -> D 0 (fraca) · Q4 anulada: fora
  const rows = [
    [10, 'ABAA'], [9, 'ABAB'], [8, 'ABBA'], [7, 'AAAB'], [6, 'BBBA'],
    [5, 'AAAB'], [4, 'BBBA'], [3, 'BAAB'], [2, '-AA-'], [1, 'XABX']
  ];
  const recs = rows.map(([g, a], i) => rec(g, a, { pending: i === 0 }));
  recs.push(rec(null, 'AAAA'));                                   // sem nota: fora dos grupos
  recs.push(rec(8, '', { days: [null, null] }));                  // sem detalhe por dia
  recs.push(null);
  const before = JSON.stringify(recs);
  const got = buildDiscrimination(recs, { skills: [{ name: 'Frações', qs: [2] }] });
  const items = got.groups[0].items;
  ok('discriminação: D alto, negativo e zero exatos; anulada fora; piores primeiro',
     got.totalQuestions === 3 && got.good === 1 && got.weak === 1 && got.negative === 1 &&
     items.map(x => x.q).join() === '2,3,1' &&
     Math.abs(items[0].D + 1) < 1e-9 && items[0].band === 'negativa' &&
     Math.abs(items[1].D) < 1e-9 && items[1].band === 'fraca' &&
     Math.abs(items[2].D - 1) < 1e-9 && items[2].band === 'boa' &&
     items[2].hitPct === 50 && items[2].topPct === 100 && items[2].bottomPct === 0 &&
     items[0].key === 'A' && items[0].skills.join() === 'Frações',
     JSON.stringify(items));
  ok('discriminação: grupos de 27%, sem nota nunca vira zero, revisão sinalizada, nada alterado',
     got.sheets === 12 && got.validSheets === 10 && got.noGrade === 1 && got.semDetalhe === 1 &&
     got.pending === 1 && got.groups[0].days[0].groupSize === 3 &&
     got.groups[0].days[0].valid === 10 && got.smallSample === true &&
     JSON.stringify(recs) === before,
     JSON.stringify({ sheets: got.sheets, valid: got.validSheets, noGrade: got.noGrade }));
  const txt = discriminationText(got, { title: '9A · Prova 1', version: '6.31.0', date: '29/12/2026' });
  ok('discriminação: texto só com questões/números, selos e avisos, sem nome de aluno',
     txt.includes('Discriminação das questões — 9A · Prova 1') &&
     txt.includes('1. *Q2* (Dia 1) — *D -1,00*') && txt.includes('conferir gabarito/questão') &&
     txt.includes('🎯 Frações') && txt.includes('Amostra pequena') &&
     txt.includes('aguardando revisão') && txt.includes('sem nota não entraram') &&
     txt.includes('sem nome de aluno') && !txt.includes('Aluno Secreto') && txt.includes('v6.31.0'), txt);
  // amostra insuficiente: 5 válidas não inventam D; 6 válidas já calculam
  // (grupos de 2) e a numeração geral do Dia 2 começa na Q91
  const few = buildDiscrimination([10, 8, 6, 4, 2].map(g => rec(g, 'A', { key: 'A' })));
  const day2 = buildDiscrimination([10, 8, 6, 4, 2, 0].map((g, i) => rec(g, '', {
    days: [null, { activeCount: 1, answers: i < 2 ? 'A' : 'B', key: 'A' }] })));
  ok('discriminação: menos de 6 folhas avisa sem inventar; 6 folhas no Dia 2 geram Q91 com D +1',
     few.totalQuestions === 0 && few.sufficient === false &&
     few.groups[0].days[0].sufficient === false &&
     discriminationText(few, { version: '6.31.0' }).includes('amostra insuficiente') &&
     discriminationText(few, { version: '6.31.0' }).includes('pelo menos 6') &&
     day2.totalQuestions === 1 && day2.groups[0].items[0].q === 91 &&
     day2.groups[0].items[0].day === 2 && Math.abs(day2.groups[0].items[0].D - 1) < 1e-9 &&
     day2.groups[0].days[0].groupSize === 2,
     JSON.stringify({ few: few.groups[0].days, day2: day2.groups[0].items }));
  // empate de nota no corte: grupo NÃO expande e, entre notas iguais, vale a
  // ordem das folhas salvas (desempate pelo índice, nunca pelo nome). Notas
  // 10,9,8,8,8,... com grupo de 3: entra o primeiro 8 (resposta B), não os
  // outros dois (A) — D = 2/3, e repetir a chamada dá o mesmo resultado.
  const tieRows = [
    [10, 'A', 'Zeca'], [9, 'A', 'Yara'], [8, 'B', 'Zeca Empatado'],
    [8, 'A', 'Ana Empatada'], [8, 'A', 'Bia Empatada'], [5, 'B', 'Cida'],
    [4, 'B', 'Davi'], [3, 'B', 'Eva'], [2, 'B', 'Fabi'], [1, 'B', 'Gabi']
  ];
  const tieRecs = tieRows.map(([g, a, name]) => rec(g, a, { key: 'A', name }));
  const tie = buildDiscrimination(tieRecs);
  const tieAgain = buildDiscrimination(tieRecs);
  ok('discriminação: empate no corte é determinístico (tamanho fixo, ordem das folhas)',
     tie.groups[0].items[0].topN === 3 && tie.groups[0].items[0].topHits === 2 &&
     Math.abs(tie.groups[0].items[0].D - 2 / 3) < 1e-9 &&
     JSON.stringify(tie) === JSON.stringify(tieAgain),
     JSON.stringify(tie.groups[0].items[0]));
  // turma+prova não mistura gabaritos: mesma turma, duas provas com gabaritos
  // opostos — cada grupo calcula com o seu e ambos discriminam bem
  const mkGroup = (examName, key, topAns, botAns) => [10, 8, 6, 4, 2, 0].map((g, i) =>
    rec(g, i < 2 ? topAns : botAns, { key, examName }));
  const two = buildDiscrimination([
    ...mkGroup('Prova 1', 'A', 'A', 'B'),
    ...mkGroup('Prova 2', 'B', 'B', 'A')
  ]);
  const byExam = Object.fromEntries(two.groups.map(g => [g.examName, g]));
  ok('discriminação: separa por turma+prova sem misturar gabaritos',
     two.groups.length === 2 && two.totalQuestions === 2 &&
     byExam['Prova 1'].items[0].key === 'A' && Math.abs(byExam['Prova 1'].items[0].D - 1) < 1e-9 &&
     byExam['Prova 2'].items[0].key === 'B' && Math.abs(byExam['Prova 2'].items[0].D - 1) < 1e-9 &&
     discriminationText(two, { version: '6.31.0' }).includes('🏫 9A · Prova 2'),
     JSON.stringify(two.groups.map(g => [g.examName, g.items])));
  const empty = buildDiscrimination([]);
  ok('discriminação: vazio avisa sem fingir índice',
     empty.sheets === 0 && empty.totalQuestions === 0 &&
     discriminationText(empty, { version: '6.31.0' }).includes('Nenhuma folha salva'));
  ok('discriminação: ligado na aba Notas (card, render e ações)',
     index.includes('id="discriminationList"') && index.includes('data-act="shareDiscrimination"') &&
     index.includes('data-act="copyDiscrimination"') && index.includes('shareDiscrimination:') &&
     index.includes('copyDiscrimination:') && index.includes('renderDiscrimination();'));
}

// ---------- equilíbrio do gabarito (v6.33.0) ----------
{
  const ctx = vm.createContext({ console });
  vm.runInContext(['function fmt(v, d) { return (+v).toFixed(d == null ? 1 : d).replace(".", ","); }',
    extract(index, 'reportFooter'), extract(index, 'buildKeyBalance'),
    extract(index, 'keyBalanceText')].join('\n') +
    '\nglobalThis.__kb = { buildKeyBalance, keyBalanceText };', ctx);
  const { buildKeyBalance, keyBalanceText } = ctx.__kb;
  // Dia 1: 20 válidas, 4 de cada letra (equilibrado) + 1 anulada fora da conta;
  // Dia 2 não definido nunca entra, mesmo com o padrão A guardado
  const bal = buildKeyBalance('ABCDE'.repeat(4) + '*' + 'A'.repeat(69),
    { dayCounts: [21, 90], keyDefined: [true, false], keyVersion: ['A', 'A'] });
  ok('equilíbrio: 20% por letra é equilibrado, anulada fora, dia não definido fora',
     bal.days.length === 1 && bal.verdict === 'equilibrado' && bal.days[0].valid === 20 &&
     bal.days[0].annulled === 1 && bal.days[0].letters.every(x => x.n === 4 && x.pct === 20) &&
     bal.days[0].expected === 4 && bal.days[0].missing.length === 0 && bal.days[0].runs.length === 0,
     JSON.stringify(bal));
  // desequilibrado: A domina (8/20 = 40%), E ausente com 15+ válidas e
  // sequência de 5 A's a partir da Q1; Dia 2 (prova B) equilibrado não salva o geral
  const skewKey = 'AAAAA' + 'BCD'.repeat(3) + 'AAA' + 'BCD' + 'A'.repeat(70) + 'ABCDE'.repeat(2) + 'A'.repeat(80);
  const skew = buildKeyBalance(skewKey,
    { dayCounts: [20, 10], keyDefined: [true, true], keyVersion: ['A', 'B'] });
  ok('equilíbrio: letra dominante, ausente e sequência de 5 acendem desequilibrado',
     skew.verdict === 'desequilibrado' && skew.days[0].verdict === 'desequilibrado' &&
     skew.days[0].top.letter === 'A' && skew.days[0].top.n === 8 &&
     skew.days[0].missing.join() === 'E' &&
     skew.days[0].runs.length === 1 && skew.days[0].runs[0].start === 1 && skew.days[0].runs[0].length === 5 &&
     skew.days[1].version === 'B' && skew.days[1].verdict === 'equilibrado',
     JSON.stringify(skew.days.map(d => [d.verdict, d.top, d.missing, d.runs])));
  const txt = keyBalanceText(skew, { title: '9A · Prova 1', version: '6.33.0', date: '29/12/2026' });
  ok('equilíbrio: texto com veredito, contagens, alertas e sem nome de aluno',
     txt.includes('Equilíbrio do gabarito — 9A · Prova 1') && txt.includes('desequilibrado') &&
     txt.includes('A: 8 (40,0%)') && txt.includes('nunca aparece(m): E') &&
     txt.includes('5× A a partir da Q1') && txt.includes('(prova B)') &&
     txt.includes('sem nome de aluno') && txt.includes('v6.33.0'), txt);
  // atenção: sequência de 4 sem dominância; prova curta não julga; anulada quebra sequência
  const att = buildKeyBalance('AAAABCDABCDABCDABCDE' + 'A'.repeat(70),
    { dayCounts: [20, 90], keyDefined: [true, false] });
  const short = buildKeyBalance('AAAAA' + 'A'.repeat(85),
    { dayCounts: [5, 90], keyDefined: [true, false] });
  const broken = buildKeyBalance('AAA*AAA' + 'BCDE'.repeat(3) + 'B' + 'A'.repeat(70),
    { dayCounts: [20, 90], keyDefined: [true, false] });
  ok('equilíbrio: sequência de 4 é atenção, prova curta não julga, anulada quebra sequência',
     att.days[0].verdict === 'atenção' && att.days[0].runs[0].length === 4 &&
     short.days[0].verdict === 'curta' &&
     broken.days[0].runs.length === 0 && broken.days[0].annulled === 1,
     JSON.stringify([att.days[0].verdict, short.days[0].verdict, broken.days[0].runs]));
  const empty = buildKeyBalance('A'.repeat(180), { dayCounts: [90, 90], keyDefined: [false, false] });
  ok('equilíbrio: sem gabarito definido avisa sem fingir conferência',
     empty.days.length === 0 && empty.verdict === null &&
     keyBalanceText(empty, { version: '6.33.0' }).includes('Nenhum gabarito definido'));
  ok('equilíbrio: ligado na aba Notas (card, render e ações)',
     index.includes('id="keyBalanceList"') && index.includes('data-act="shareKeyBalance"') &&
     index.includes('data-act="copyKeyBalance"') && index.includes('shareKeyBalance:') &&
     index.includes('copyKeyBalance:') && index.includes('renderKeyBalance();'));
}


// ---------- ciclo 1 (2027-01-01): bordas de Notas ----------
{
  const ctx = vm.createContext({ console });
  vm.runInContext(['latestByStudent', 'buildRanking', 'buildLaunchList', 'buildRecoveryList',
    'buildCoordinationReport', 'buildEvolution'].map(n => extract(index, n)).join('\n') +
    '\nglobalThis.__c1 = { buildRanking, buildLaunchList, buildRecoveryList, buildCoordinationReport, buildEvolution };', ctx);
  const x = ctx.__c1;
  const ranked = x.buildRanking([
    { name: 'Ana', className: '9A', examName: 'P1', grade: 5, total: 5, savedAt: '2026-02-01T12:00:00Z' },
    { name: 'Ana', className: '9A', examName: 'P1', grade: 8, total: 8, savedAt: '2026-02-02T12:00:00Z' },
    { name: 'Bruno', className: '9A', examName: 'P1', grade: null, total: 0 },
    { name: 'Caio', className: '9A', examName: 'P1', grade: '', total: 0 },
    { name: 'Duda', className: '9A', examName: 'P2', grade: 9, total: 9, savedAt: '2026-03-01T12:00:00Z' },
  ]);
  ok('ciclo1: ranking ignora sem nota (não vira zero) e duplicata vale a mais recente',
     ranked.length === 2 && ranked[0].rec.name === 'Duda' &&
     ranked[1].rec.name === 'Ana' && ranked[1].rec.grade === 8, JSON.stringify(ranked));
  const launch = x.buildLaunchList([
    { name: 'Ana', className: '9A', examName: 'P1', grade: 5, savedAt: '2026-02-01T12:00:00Z' },
    { name: 'Ana', className: '9A', examName: 'P1', grade: 8, savedAt: '2026-02-02T12:00:00Z' },
    { name: 'Bruno', className: '9A', examName: 'P1', grade: null },
  ]);
  ok('ciclo1: lançamento sem nota duplicada; sem nota entra com nota vazia',
     launch.count === 2 && launch.csv.includes('"8,00"') && !launch.csv.includes('"5,00"') &&
     launch.csv.includes('"Bruno";"9A";""'), launch.csv);
  const rec70 = x.buildRecoveryList([{ name: 'Ana', grade: 65 }, { name: 'Bruno', grade: 80 }], 70);
  const coord70 = x.buildCoordinationReport(
    [{ name: 'Ana', className: '9A', examName: 'P1', grade: 65, answers: '-'.repeat(180), days: [null, null] }], 70);
  ok('ciclo1: corte acompanha escala >10 em recuperação e coordenação',
     rec70.cutoff === 70 && rec70.below.length === 1 && coord70.cutoff === 70,
     JSON.stringify([rec70.cutoff, coord70.cutoff]));
  const evo = x.buildEvolution([
    { name: 'Ana', className: '9A', examName: 'P1', grade: 70, savedAt: '2026-02-01T12:00:00Z' },
    { name: 'Ana', className: '9A', examName: 'P2', grade: 35, savedAt: '2026-03-01T12:00:00Z' },
  ], 70);
  ok('ciclo1: evolução expõe escala p/ barra proporcional fora do 0–10',
     evo.scale >= 70 && index.includes('e.avg / (got.scale || 10) * 100'), JSON.stringify(evo.scale));
}


// ---------- ciclo 2 (2027-01-01): backup/import/export ----------
{
  const ctx = vm.createContext({ console, TextEncoder, Blob });
  const line = re => index.match(re)[0];
  vm.runInContext(`
    const DAY_SIZE = 90, TOTAL_QUESTIONS = 180;
    const clamp = (v,a,b) => v<a?a:v>b?b:v;
    ${line(/const fmt = .*;/)}
    ${line(/const mean = .*;/)}
    const median = a => { if (!a.length) return 0; const s=[...a].sort((x,y)=>x-y), m=s.length>>1; return s.length%2?s[m]:(s[m-1]+s[m])/2; };
    const stdev = a => { if (a.length<2) return 0; const m=mean(a); return Math.sqrt(a.reduce((s,v)=>s+(v-m)**2,0)/a.length); };
    function __max(a){let m=-Infinity;for(let i=0;i<a.length;i++)if(a[i]>m)m=a[i];return m}
    function __min(a){let m=Infinity;for(let i=0;i<a.length;i++)if(a[i]<m)m=a[i];return m}
    const BRAND = 'Zelho Pereira';
    const S = { key: 'A'.repeat(180), records: [
      { id:'a', name:'Ana', grade:8, total:72, ofTotal:90, date:'01/01/2027', answers:'A'.repeat(180), days:[{hits:72,activeCount:90,grade:8},null] },
      { id:'b', name:'Bruno', grade:null, total:0, ofTotal:0, date:'', answers:'-'.repeat(180), days:[null,null] },
      { id:'c', name:'Caio', grade:'', total:0, ofTotal:0, date:'', answers:'-'.repeat(180), days:[null,null] },
      { id:'d', name:'Duda', grade:6, total:54, ofTotal:90, date:'01/01/2027', answers:'B'.repeat(180), days:[{hits:54,activeCount:90,grade:6},null] },
    ]};
    const parseAreas = () => []; const areaPct = () => ({h:0,n:0});
    const analyzeQuestions = () => []; const toast = () => {};
    let __blob = null; const download = blob => { __blob = blob; };
    ${line(/const csvCell = .*;/)}
    ${line(/const safeText = .*;/)}
    ${extract(index, 'exportCSV')}
    ${extract(index, 'validateBackup')}
    ${extract(index, 'normalizeBackupRecord')}
    ${extract(index, 'mergeBackupRecords')}
    ${extract(index, 'recomputeRecordTotals')}
    globalThis.__c2 = { fmt, exportCSV, validateBackup, mergeBackupRecords, recomputeRecordTotals, S, blob: () => __blob, safeText };
  `, ctx);
  const x = ctx.__c2;
  ok('ciclo2: fmt sem nota é traço, nunca 0,00', x.fmt(null,2)==='—' && x.fmt('',2)==='—' && x.fmt(0,2)==='0,00' && x.fmt(7.5,2)==='7,50');
  x.exportCSV();
  const csv = await x.blob().text();
  ok('ciclo2: CSV sem nota = célula vazia e média só de quem tem nota (7,00)',
     csv.includes('"Bruno";"";"";"";"";"";"";"0";"0";""') && csv.includes('"Notas médias";"7,00";"7,00"') && !csv.includes('21,50'),
     csv.split('\n').slice(0,8).join(' | '));
  const base = { format:'kuarahy-omr-backup', formatVersion:1, key:'A'.repeat(180) };
  const bad = rec => { try { x.validateBackup({ ...base, records:[rec] }); return false; } catch { return true; } };
  ok('ciclo2: backup recusa nota de dia absurda/negativa, acertos > questões e grade booleana',
     bad({id:'a',name:'A',grade:8,days:[{grade:99999,hits:999,activeCount:90},null]}) &&
     bad({id:'a',name:'A',grade:8,days:[{grade:-5},null]}) &&
     bad({id:'a',name:'A',grade:true}) &&
     !bad({id:'a',name:'A',grade:8,days:[{grade:8,hits:72,activeCount:90,maxGrade:10},null]}));
  const merged = x.mergeBackupRecords([{ id:'n1', name:'SemDia', grade:7.5, total:60, ofTotal:90, days:[null,null] }]);
  const rec = merged.records.find(r => r.id==='n1'); x.recomputeRecordTotals(rec);
  ok('ciclo2: mescla de registro sem detalhe por dia preserva nota/total',
     rec.grade===7.5 && rec.total===60 && rec.ofTotal===90, JSON.stringify([rec.grade,rec.total,rec.ofTotal]));
  ok('ciclo2: substituir normaliza igual à mescla e import aceita BOM',
     index.includes('records: valid.map(r => normalizeBackupRecord(r, d.key))') &&
     index.includes("replace(/^\\uFEFF/, '')"));
  ok('ciclo2: safeText neutraliza fórmula com espaços antes', x.safeText(' =2+2').startsWith("'") && x.safeText('Ana')==='Ana');
  const ctx2 = vm.createContext({ console, TextEncoder, safeText: x.safeText });
  const a2 = index.indexOf('const _crcTable'), b2 = index.indexOf('const _r2=');
  vm.runInContext(index.slice(a2, b2), ctx2);
  const bytes = vm.runInContext('buildXLSX', ctx2)([{ name:'Notas', rows:[['Aluno'],['Ana\u0000Silva']], widths:[20] }]);
  ok('ciclo2: xlsx sem caractere de controle inválido no XML', Buffer.from(bytes).toString('utf8').includes('>AnaSilva</t>'));
}


// ---------- ciclo 3 (2027-01-01): gabarito / prova B / anulação / QR ----------
{
  const ctx = vm.createContext({ console });
  const line = re => index.match(re)[0];
  vm.runInContext(`
    const DAY_SIZE = 90, TOTAL_QUESTIONS = 180;
    const clamp = (v,a,b) => v<a?a:v>b?b:v;
    const mean = a => a.length ? a.reduce((x,y)=>x+y,0)/a.length : 0;
    let currentDay = 1, hasImage = false, geo = null, masterIssues = new Set();
    const els = { activeQCount:{value:'5'}, maxGradeInput:{value:'10'} };
    const $ = id => els[id] || null;
    const keyInput = { value:'' };
    const toasts = []; const toast = m => toasts.push(String(m));
    const persist = () => {}; const updateDayUI = () => {}; const renderHistory = () => {};
    const switchTab = () => {}; const runPipeline = () => {};
    const syncInputs = () => { keyInput.value = S.key.slice(0,5); };
    let confirmAnswer = true; const confirm = () => confirmAnswer;
    const window = { confirm: () => confirmAnswer };
    const dayOffset = () => (currentDay-1)*DAY_SIZE;
    const autoCommitKey = () => {};
    const S = { key:'ABCDE'+'A'.repeat(175), keyDefined:[true,false], qCount:5, maxGrade:10,
      dayCounts:[5,90], dayMaxGrades:[10,10], orderB:['3,1,2,5,4',''], keyVersion:['A','A'],
      keyOther:['',''], areas:'', records:[] };
    const QR_TAG = 'KGAB1';
    ${line(/const cleanKey = .*;/)}
    ${extract(index, 'invalidKeyLetters')}
    ${line(/const keyTotal = .*;/)}
    ${line(/const keyScaleInput = .*;/)}
    ${extract(index, 'recomputeRecordTotals')}
    ${extract(index, 'offerRegradeRecords')}
    ${extract(index, 'saveKey')}
    ${extract(index, 'qrCheck')}
    ${extract(index, 'buildKeyCode')}
    ${extract(index, 'parseKeyCode')}
    ${extract(index, 'applyKeyCode')}
    ${extract(index, 'parseOrderMap')}
    ${extract(index, 'shuffledKeyFromOrder')}
    ${extract(index, 'remapAnswersToOriginal')}
    ${extract(index, 'examVersion')}
    ${extract(index, 'keySegment')}
    ${extract(index, 'setKeySegment')}
    ${extract(index, 'originalKeySegment')}
    ${extract(index, 'originalKey')}
    ${extract(index, 'refreshOtherKey')}
    ${extract(index, 'keyBPreview')}
    ${extract(index, 'toggleExamVersion')}
    globalThis.__c3 = { S, els, keyInput, toasts, saveKey, toggleExamVersion, keyBPreview,
      buildKeyCode, parseKeyCode, applyKeyCode, invalidKeyLetters, qrCheck };
  `, ctx);
  const x = ctx.__c3;
  // A=ABCDE, ordem B 3,1,2,5,4 -> B=CABED. Vai p/ B, volta p/ A (cache), anula Q1 do A:
  // o B tem de acompanhar (C*BED), não ficar com o cache velho CABED.
  x.toggleExamVersion(); x.toggleExamVersion();
  x.keyInput.value = '*BCDE'; x.saveKey(true);
  const bAfterAnnul = x.keyBPreview(0);
  x.toggleExamVersion();
  ok('ciclo3: anular no gabarito A acompanha a prova B (cache não fica velho)',
     bAfterAnnul === 'C*BED' && x.S.key.slice(0,5) === 'C*BED' && x.S.keyOther[0].slice(0,5) === '*BCDE',
     JSON.stringify([bAfterAnnul, x.S.key.slice(0,5), x.S.keyOther[0].slice(0,5)]));
  // QR exportado corrigindo B leva o gabarito A + flag de definido por dia
  const code = x.buildKeyCode(), parsed = x.parseKeyCode(code);
  ok('ciclo3: QR exporta gabarito A mesmo em B, com definido por dia (Dia 2 não definido)',
     parsed.key.slice(0,5) === '*BCDE' && parsed.defined[0] === true && parsed.defined[1] === false,
     JSON.stringify([parsed.key.slice(0,5), parsed.defined]));
  const mk = (n,m,key) => { const b = ['KGAB1',n,m,key,''].join('|'); return b + '|' + x.qrCheck(b); };
  ok('ciclo3: QR recusa nº de questões fracionário e código antigo sem flags ainda importa',
     !!x.parseKeyCode(mk('5.5,90','10,10','A'.repeat(180))).err &&
     x.parseKeyCode(mk('5,90','10,10','ABCDE'+'A'.repeat(175))).defined === null);
  // Importar limpa versão/cache B e respeita flag de não definido
  x.S.keyOther[0] = 'EDCBA' + 'A'.repeat(85);
  const imp = x.applyKeyCode(code);
  ok('ciclo3: importar gabarito volta p/ prova A, limpa cache B e mantém Dia 2 não definido',
     imp && x.S.keyVersion[0] === 'A' && x.S.keyOther[0] === '' &&
     x.S.keyDefined[0] === true && x.S.keyDefined[1] === false && x.S.key.slice(0,5) === '*BCDE',
     JSON.stringify([x.S.keyVersion, x.S.keyDefined, x.S.key.slice(0,5)]));
  // Letra inválida não salva deslocado; escala limitada a 1000
  x.keyInput.value = 'ABFDEA';
  const savedInvalid = x.saveKey(true);
  const keyAfterInvalid = x.S.key.slice(0,5);
  x.els.maxGradeInput.value = '99999'; x.keyInput.value = 'ABCDE'; x.saveKey(true);
  ok('ciclo3: letra inválida bloqueia salvar deslocado e nota máxima tem teto 1000',
     savedInvalid === false && keyAfterInvalid === '*BCDE' &&
     x.invalidKeyLetters('ABFDEA').join() === 'F' && x.S.maxGrade === 1000,
     JSON.stringify([savedInvalid, keyAfterInvalid, x.S.maxGrade]));
  ok('ciclo3: folha-mestre marca gabarito definido e sincroniza outra versão',
     index.includes('S.keyDefined[currentDay - 1] = true; // gabarito lido e salvo') &&
     index.includes('refreshOtherKey(currentDay - 1);\n  persist();'));
}


// ---------- ciclo 4 (2027-01-01): acessibilidade / teclado ----------
{
  const ctx = vm.createContext({ console });
  vm.runInContext(`
    const document = { activeElement: null };
    ${extract(index, 'modalKeydown')}
    ${extract(index, 'restoreFocus')}
    globalThis.__c4 = { modalKeydown, restoreFocus, document };
  `, ctx);
  const x = ctx.__c4;
  const mkEl = name => ({ name, focused: false, getClientRects: () => [1],
    focus() { this.focused = true; x.document.activeElement = this; } });
  const els = [mkEl('a'), mkEl('b'), mkEl('c')];
  const root = { querySelectorAll: () => els, contains: el => els.includes(el) };
  const ev = (key, shiftKey = false) => ({ key, shiftKey, prevented: false,
    preventDefault() { this.prevented = true; }, stopPropagation() {} });
  let escaped = 0;
  x.document.activeElement = els[2];
  const tabEnd = ev('Tab'); x.modalKeydown(tabEnd, root, () => escaped++);
  const wrappedToFirst = x.document.activeElement === els[0] && tabEnd.prevented;
  const shiftTab = ev('Tab', true); x.modalKeydown(shiftTab, root, () => escaped++);
  const wrappedToLast = x.document.activeElement === els[2] && shiftTab.prevented;
  x.document.activeElement = els[1];
  const tabMid = ev('Tab'); x.modalKeydown(tabMid, root, () => escaped++);
  const esc = ev('Escape'); x.modalKeydown(esc, root, () => escaped++);
  ok('ciclo4: diálogo prende Tab (volta ao início/fim), Esc fecha, Tab no meio passa',
     wrappedToFirst && wrappedToLast && !tabMid.prevented && esc.prevented && escaped === 1,
     JSON.stringify([wrappedToFirst, wrappedToLast, tabMid.prevented, escaped]));
  ok('ciclo4: atalhos não roubam Ctrl/Cmd/Alt, select, Espaço em controle nem agem atrás de diálogo',
     index.includes('if (e.ctrlKey || e.metaKey || e.altKey) return;') &&
     index.includes("e.target.tagName === 'SELECT'") &&
     index.includes("e.code === 'Space' && !onControl") &&
     index.includes('if (e.defaultPrevented) return;') &&
     index.includes(`document.querySelector('[aria-modal="true"]:not([hidden])')`));
  ok('ciclo4: estado ligado/selecionado exposto (aria-pressed em filtros, modo, cantos, letras, câmera)',
     index.includes("el.setAttribute('aria-pressed', String(n === active))") &&
     index.includes("b.setAttribute('aria-pressed', String(on))") &&
     index.includes("p.setAttribute('aria-pressed', String(on))") &&
     index.includes('aria-pressed="${it.marked === o}"') &&
     index.includes('aria-pressed="${cur === letter}"') &&
     index.includes("autoBtn.setAttribute('aria-pressed'") &&
     index.includes("aria-pressed=\"${selectedQNum === r.qNum}\""));
  ok('ciclo4: linha do aluno sem botão dentro de botão; excluir diz de quem é',
     !index.includes('class="rec-row" tabindex="0" role="button"') &&
     index.includes('class="rec-name-btn"') &&
     index.includes('aria-expanded="${!!isExp}"') &&
     index.includes('aria-label="Excluir nota de ${esc(r.name)}"'));
  ok('ciclo4: toast em região live fixa, QR é diálogo rotulado e campos QR têm rótulo',
     index.includes('id="toastLive" role="status"') &&
     index.includes("$('toastLive')") &&
     index.includes('role="dialog" aria-modal="true" aria-label="${esc(label') &&
     index.includes('id="qrPaste" aria-label=') && index.includes('id="classPaste" aria-label=') &&
     index.includes('id="qrCodeText" aria-label=') && index.includes('id="classCodeText" aria-label='));
  ok('ciclo4: alvos de toque >= 40px e azul primário com contraste (branco sobre #0369a1)',
     index.includes('.filter-chip, .corner-pill, .btn-sm, .qe-btn { min-height: 40px; }') &&
     index.includes('.qe-btn { min-width: 40px; height: 40px;') &&
     index.includes('linear-gradient(135deg, #0369a1, #075985)') &&
     index.includes('.filter-chip.active { background: #0369a1;'));
}

// ---------- ciclo 5 (2027-01-01): PWA / offline / service worker ----------
// SW simulado em laboratório (mocks de caches/fetch): não é PWA instalado real.
{
  const swSrc = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.json'), 'utf8'));
  const appVersion = index.match(/const APP_VERSION = '([\d.]+)'/)[1];
  const mkSw = ({ online = true, seed = {} } = {}) => {
    const listeners = {}, stores = new Map();
    for (const [n, e] of Object.entries(seed)) stores.set(n, new Map(Object.entries(e)));
    const norm = u => new URL(u, 'https://zelho.github.io/kuarahy-omr/').href;
    const cacheObj = name => ({
      addAll: async urls => { for (const u of urls) { if (!online) throw new Error('offline'); stores.get(name).set(norm(u), 'NET:' + u); } },
      add: async u => { if (!online) throw new Error('offline'); stores.get(name).set(norm(u), 'NET:' + u); },
      put: async (req, res) => stores.get(name).set(norm(typeof req === 'string' ? req : req.url), await res.clone().text()),
      match: async req => { const b = stores.get(name).get(norm(typeof req === 'string' ? req : req.url)); return b === undefined ? undefined : new Response(b); },
    });
    const caches = {
      open: async name => { if (!stores.has(name)) stores.set(name, new Map()); return cacheObj(name); },
      keys: async () => [...stores.keys()],
      delete: async name => stores.delete(name),
      match: async (req, opts) => {
        const url = norm(typeof req === 'string' ? req : req.url);
        for (const m of stores.values()) {
          if (m.has(url)) return new Response(m.get(url));
          if (opts && opts.ignoreSearch) for (const [k, v] of m) if (k.split('?')[0] === url.split('?')[0]) return new Response(v);
        }
        return undefined;
      },
    };
    const self = { location: new URL('https://zelho.github.io/kuarahy-omr/sw.js'),
      addEventListener: (t, fn) => listeners[t] = fn,
      skipWaiting: async () => { self._skipped = true; }, clients: { claim: async () => { self._claimed = true; } } };
    const fetchMock = async req => { if (!online) throw new Error('offline'); return new Response('NET:' + (typeof req === 'string' ? req : req.url)); };
    vm.runInNewContext(swSrc, { self, caches, fetch: fetchMock, URL, Response, Promise, console });
    const fire = async (type, event = {}) => { let p; event.waitUntil = x => p = x; listeners[type](event); await p; };
    const doFetch = async (url, mode = 'cors', method = 'GET') => {
      let respP = null, intercepted = false;
      listeners.fetch({ request: { method, url, mode }, respondWith: p => { intercepted = true; respP = p; } });
      if (!intercepted) return { intercepted: false };
      const r = await respP; return { intercepted: true, status: r.status, body: await r.text() };
    };
    return { listeners, stores, self, fire, doFetch };
  };
  const cacheName = 'kuarahy-omr-v' + appVersion;
  const seeded = { [cacheName]: { 'https://zelho.github.io/kuarahy-omr/index.html': '<html>APP</html>' } };

  // Versão consistente e assets essenciais existem de verdade no disco
  const coreAssets = [...swSrc.match(/const CORE_ASSETS = \[([\s\S]*?)\]/)[1].matchAll(/'\.\/([^']*)'/g)].map(m => m[1]).filter(Boolean);
  ok('ciclo5: versão igual em index/manifest/sw e assets do cache existem no disco',
     manifest.version === appVersion && swSrc.includes(`const CACHE_NAME = '${cacheName}'`) &&
     manifest.start_url === './index.html' && manifest.scope === './' &&
     coreAssets.every(a => fs.existsSync(path.join(ROOT, a))) &&
     manifest.icons.every(i => fs.existsSync(path.join(ROOT, i.src.replace('./', '')))),
     JSON.stringify([appVersion, manifest.version, coreAssets]));

  // Activate apaga só caches deste app (origem do GitHub Pages é compartilhada)
  {
    const env = mkSw({ seed: { [cacheName]: {}, 'kuarahy-omr-v0.0.1': {}, 'outro-projeto-v1': {} } });
    await env.fire('activate');
    ok('ciclo5: activate apaga cache velho do Kuarahy e preserva cache de outro projeto',
       env.stores.has(cacheName) && !env.stores.has('kuarahy-omr-v0.0.1') && env.stores.has('outro-projeto-v1') && env.self._claimed === true,
       [...env.stores.keys()].join(','));
  }
  // Offline: navegação cai p/ index guardado; worker/manifest fora do cache = 503, nunca HTML
  {
    const env = mkSw({ online: false, seed: seeded });
    const nav = await env.doFetch('https://zelho.github.io/kuarahy-omr/', 'navigate');
    const wrk = await env.doFetch('https://zelho.github.io/kuarahy-omr/omr-worker.js', 'same-origin');
    const man = await env.doFetch('https://zelho.github.io/kuarahy-omr/manifest.json', 'same-origin');
    ok('ciclo5: offline navegação usa index guardado; worker/manifest sem cache dão 503 (sem HTML disfarçado)',
       nav.status === 200 && nav.body === '<html>APP</html>' && wrk.status === 503 && man.status === 503,
       JSON.stringify([nav, wrk, man]));
  }
  // Outro site não é interceptado; POST também não
  {
    const env = mkSw({ online: false, seed: seeded });
    const xo = await env.doFetch('https://exemplo.com/index.html', 'cors');
    const xo2 = await env.doFetch('https://exemplo.com/foto.png', 'cors');
    const post = await env.doFetch('https://zelho.github.io/kuarahy-omr/x', 'same-origin', 'POST');
    ok('ciclo5: pedido p/ outro site e POST não são interceptados pelo SW',
       !xo.intercepted && !xo2.intercepted && !post.intercepted, JSON.stringify([xo, xo2, post]));
  }
  // Online: código e CHANGELOG vêm da rede (não ficam velhos no cache da mesma versão)
  {
    const env = mkSw({ online: true, seed: { [cacheName]: {
      'https://zelho.github.io/kuarahy-omr/CHANGELOG.md': 'VELHO',
      'https://zelho.github.io/kuarahy-omr/icon-192.png': 'ICONE-CACHE' } } });
    const chg = await env.doFetch('https://zelho.github.io/kuarahy-omr/CHANGELOG.md', 'same-origin');
    const ico = await env.doFetch('https://zelho.github.io/kuarahy-omr/icon-192.png', 'same-origin');
    ok('ciclo5: CHANGELOG rede-primeiro (não fica velho) e ícone cache-primeiro',
       chg.body.startsWith('NET:') && ico.body === 'ICONE-CACHE', JSON.stringify([chg, ico]));
  }
  // Install guarda os essenciais; SKIP_WAITING só por mensagem
  {
    const env = mkSw({ online: true });
    await env.fire('install');
    const stored = [...(env.stores.get(cacheName) || new Map()).keys()];
    env.listeners.message({ data: { type: 'OUTRA' } });
    const notSkipped = env.self._skipped !== true;
    env.listeners.message({ data: { type: 'SKIP_WAITING' } });
    ok('ciclo5: install guarda essenciais e skipWaiting só com mensagem SKIP_WAITING',
       coreAssets.every(a => stored.some(u => u.endsWith('/' + a))) && notSkipped && env.self._skipped === true,
       stored.join(','));
  }
  ok('ciclo5: indicador offline, botão Depois e checagem de atualização ao voltar ao app',
     index.includes('id="offlinePill" role="status" hidden') &&
     index.includes("window.addEventListener('offline', syncOfflinePill)") &&
     index.includes("window.addEventListener('online', syncOfflinePill)") &&
     index.includes('id="btnPwaLater"') && index.includes("$('btnPwaLater')") &&
     index.includes("updateViaCache: 'none'") &&
     index.includes('reg.update().catch') &&
     index.includes("document.addEventListener('visibilitychange'"));
}

// ---------- ciclo 6: núcleo sintético (orientação/escala/rotação/ruído) ----------
{
  const ctx6 = vm.createContext({ console, performance });
  vm.runInContext([extract(index, 'createRingContrastTools'), extract(index, 'decideCore'), extract(index, 'createOMREngineCore')].join('\n'), ctx6);
  const core6 = vm.runInContext('createOMREngineCore()', ctx6);
  const warp = (sheet, fn) => { // fn(x,y)->[sx,sy] na folha original, bilinear
    const out = new Uint8ClampedArray(sheet.W * sheet.H * 4);
    for (let y = 0; y < sheet.H; y++) for (let x = 0; x < sheet.W; x++) {
      const [sx, sy] = fn(x, y), i = (y * sheet.W + x) * 4;
      if (sx < 0 || sy < 0 || sx >= sheet.W - 1 || sy >= sheet.H - 1) { out[i] = out[i + 1] = out[i + 2] = out[i + 3] = 255; continue; }
      const x0 = Math.floor(sx), y0 = Math.floor(sy), fx = sx - x0, fy = sy - y0;
      for (let c = 0; c < 3; c++) { const p = (xx, yy) => sheet.rgba[(yy * sheet.W + xx) * 4 + c];
        out[i + c] = p(x0, y0) * (1 - fx) * (1 - fy) + p(x0 + 1, y0) * fx * (1 - fy) + p(x0, y0 + 1) * (1 - fx) * fy + p(x0 + 1, y0 + 1) * fx * fy; }
      out[i + 3] = 255;
    }
    return { ...sheet, rgba: out };
  };
  const read6 = (sheet, corners = CORNERS) => {
    const out = core6.handle({ cmd: 'loadAndRun', rgbaBuffer: sheet.rgba.buffer.slice(0), imgW: sheet.W, imgH: sheet.H,
      corners: corners.map(c => ({ ...c })), cornerLocks: [false, false, false, false], qCount: 90, dayOffset: 0,
      key: 'A'.repeat(180), calib: 0, masterCapture: false, skipSnap: false, needSnap: true, liveFast: false,
      enhanceContrastOn: false, manual: {}, wantNorm: false }, () => {});
    const marks = (out.results || []).slice(0, 90).map(r => r.marked);
    return marks.filter((m, i) => m === sheet.truth[i]).length;
  };
  const base6 = syntheticSheet();
  // Folha invertida 180° (cabeçalho embaixo): tinta do cabeçalho denuncia e corrige
  ok('ciclo6: folha invertida 180° é relida na orientação certa',
     read6(warp(base6, (x, y) => [base6.W - 1 - x, base6.H - 1 - y])) >= 88);
  // Folha menor no quadro, em pé: margem branca embaixo não vira a folha
  for (const f of [0.85, 0.7]) {
    const small = warp(base6, (x, y) => [500 + (x - 500) / f, 700 + (y - 700) / f]);
    ok(`ciclo6: folha em pé ocupando ${f} do quadro não é virada`,
       read6(small, CORNERS.map(c => ({ x: 0.5 + (c.x - 0.5) * f, y: 0.5 + (c.y - 0.5) * f }))) >= 88);
  }
  // Grade no topo da foto (espaço branco sobrando embaixo), em pé
  ok('ciclo6: folha em pé com espaço sobrando embaixo não é virada',
     read6(warp(base6, (x, y) => [x, y + 120]), CORNERS.map(c => ({ x: c.x, y: c.y - 120 / 1400 }))) >= 88);
  // Robustez: rotação 3° e ruído forte continuam lendo
  const ang = 3 * Math.PI / 180, cos = Math.cos(ang), sin = Math.sin(ang);
  ok('ciclo6: rotação de 3° continua lendo',
     read6(warp(base6, (x, y) => { const dx = x - 500, dy = y - 700; return [500 + dx * cos + dy * sin, 700 - dx * sin + dy * cos]; })) >= 88);
  let sd6 = 99; const rnd6 = () => (sd6 = (sd6 * 1664525 + 1013904223) >>> 0) / 4294967296;
  const noisy = { ...base6, rgba: new Uint8ClampedArray(base6.rgba) };
  for (let i = 0; i < noisy.rgba.length; i += 4) { const v = noisy.rgba[i] + (rnd6() * 2 - 1) * 40; noisy.rgba[i] = noisy.rgba[i + 1] = noisy.rgba[i + 2] = v; }
  ok('ciclo6: ruído forte (±40) continua lendo', read6(noisy) >= 88);
}

// ---------- ciclo 7 (2027-01-01): dados locais / persistência ----------
{
  const exA = n => (index.includes('async function ' + n + '(') ? 'async ' : '') + extract(index, n);
  const mkRec7 = (id, name, grade) => ({ id, name, grade, total: 45, ofTotal: 90,
    answers: 'A'.repeat(180), key: 'A'.repeat(180), days: [null, null] });
  const makeCtx7 = ({ lsData = {}, lsQuota = Infinity, idbState = null, idbStudents = [], idbFail = false } = {}) => {
    const store = new Map(Object.entries(lsData));
    const localStorage = {
      getItem: k => store.has(k) ? store.get(k) : null,
      setItem: (k, v) => { v = String(v); let total = v.length;
        for (const [kk, vv] of store) if (kk !== k) total += vv.length;
        if (total > lsQuota) { const e = new Error('quota'); e.name = 'QuotaExceededError'; throw e; }
        store.set(k, v); },
      removeItem: k => store.delete(k),
    };
    const ctx = vm.createContext({ console, localStorage, queueMicrotask, setTimeout, clearTimeout });
    ctx.__store = store;
    vm.runInContext(`
      const DAY_SIZE = 90, TOTAL_QUESTIONS = 180;
      const clamp = (v,a,b) => v<a?a:v>b?b:v;
      let currentDay = 1;
      const dayOffset = () => (currentDay-1)*DAY_SIZE;
      const DEFAULT_CORNERS = [{x:.215,y:.085,label:'1-A'},{x:.785,y:.085,label:'46-E'},{x:.785,y:.915,label:'90-E'},{x:.215,y:.915,label:'45-A'}];
      const S = { v:8, corners: DEFAULT_CORNERS.map(c=>({...c})), key:'A'.repeat(180), keyDefined:[false,false],
        qCount:90, maxGrade:10, dayCounts:[90,90], dayMaxGrades:[10,10], dayCorners:[null,null], areas:'', skills:'',
        orderB:['',''], keyVersion:['A','A'], keyOther:['',''], className:'', roster:[], classes:[], activeClassId:'',
        examName:'', calib:0, autoSnap:false, sound:true, records:[] };
      const LS_KEY = 'omr_zp_state_v8';
      const LS_LEGACY = ['omr_zp_state_v7','omr_zp_state_v6','omr_zp_state_v5','omr_zp_state_v4'];
      const PENDING_STUDENTS_KEY = 'omr_zp_pending_students_v1';
      const dirtyStudentRecords = new Map();
      let persistTimer = 0, lastAutoSnapshotAt = Date.now();
      const statusLog = [], toastLog = [];
      const setSaveStatus = t => statusLog.push(t);
      const toast = m => toastLog.push(String(m));
      const shouldAutoSnapshot = () => false;
      const saveSnapshot = () => {};
      const notifyOtherTabs = () => {};
      const flushPersist = () => doFlushPersist();
      let __idbState = ${JSON.stringify(idbState)}, __idbStudents = ${JSON.stringify(idbStudents)};
      const __idbFail = ${idbFail};
      const idbGet = async () => { if (__idbFail) throw new Error('idb quebrado'); return __idbState; };
      const idbGetStudents = async () => { if (__idbFail) throw new Error('idb quebrado'); return __idbStudents; };
      const idbSet = async v => { if (__idbFail) throw new Error('idb quebrado'); __idbState = v; };
      const idbPutStudent = async rec => { if (__idbFail) throw new Error('idb quebrado');
        if (!rec || typeof rec !== 'object' || !rec.id) throw new Error('sem id (DataError)');
        const i = __idbStudents.findIndex(r=>r.id===rec.id); if (i>=0) __idbStudents[i]=rec; else __idbStudents.push(rec); };
      const idbDeleteStudent = async id => { if (__idbFail) throw new Error('idb quebrado'); __idbStudents = __idbStudents.filter(r=>r.id!==id); };
      ${extract(index, 'isValidQuad')}
      ${extract(index, 'sanitizeStudents')}
      ${extract(index, 'sanitizeClasses')}
      ${extract(index, 'ensureClassesFromLegacy')}
      ${extract(index, 'cornerLabelsForDay')}
      ${extract(index, 'applyState')}
      ${exA('loadState')}
      ${extract(index, 'writePendingStudents')}
      ${extract(index, 'applyPendingStudents')}
      ${extract(index, 'removeLegacyLS')}
      ${extract(index, 'writeLS')}
      ${exA('doFlushPersist')}
      globalThis.__x = { S, dirtyStudentRecords, applyState, loadState, applyPendingStudents, writeLS,
        doFlushPersist, statusLog, toastLog, idb: () => ({ state: __idbState, students: __idbStudents }) };
    `, ctx);
    return ctx;
  };
  // Cópia leve sozinha (IDB quebrado + cota) não vira "Salvo ✓": avisa p/ exportar
  {
    const ctx = makeCtx7({ idbFail: true, lsQuota: 4000 });
    ctx.__x.S.records = Array.from({ length: 30 }, (_, i) => mkRec7('r' + i, 'Aluno Sintético ' + i, 7));
    await ctx.__x.doFlushPersist();
    ok('ciclo7: salvamento só da cópia leve avisa em vez de "Salvo" (alunos não guardados)',
       ctx.__x.statusLog.some(s => s.includes('Não consegui salvar')) &&
       !ctx.__x.statusLog.some(s => s.startsWith('Salvo')) && ctx.__x.toastLog.length === 1,
       JSON.stringify(ctx.__x.statusLog));
  }
  // Fila pendente corrompida não quebra a carga, não vira aluno lixo nem envenena o salvamento
  {
    let junkOk = true;
    for (const payload of ['[null]', '["abc"]', '[["y",42]]', '{"a":1}']) {
      const ctx = makeCtx7({ lsData: { omr_zp_pending_students_v1: payload } });
      try { ctx.__x.applyPendingStudents(); } catch (e) { junkOk = false; }
      await new Promise(r => setTimeout(r, 5));
      if (ctx.__x.S.records.length || ctx.__x.dirtyStudentRecords.size) junkOk = false;
    }
    const ctx = makeCtx7({ lsData: { omr_zp_pending_students_v1: '[["x",{"name":"SemId","grade":5}]]' } });
    ctx.__x.applyPendingStudents();
    await new Promise(r => setTimeout(r, 5));
    ok('ciclo7: fila pendente corrompida é ignorada e registro sem id ganha id e salva',
       junkOk && ctx.__x.S.records.length === 1 && ctx.__x.S.records[0].id === 'x' &&
       ctx.__x.idb().students.length === 1 && ctx.__x.statusLog.includes('Salvo ✓'),
       JSON.stringify([junkOk, ctx.__x.S.records, ctx.__x.statusLog]));
  }
  // Chave atual corrompida cai p/ legada válida; alunos órfãos do IDB não somem
  {
    const legacy = JSON.stringify({ _ts: 100, className: 'Turma Legada', records: [mkRec7('l1', 'Legado', 8)] });
    const c1 = makeCtx7({ idbFail: true, lsData: { omr_zp_state_v8: '{corrompido', omr_zp_state_v7: legacy } });
    await c1.__x.loadState();
    const c2 = makeCtx7({ idbState: null, idbStudents: [mkRec7('s1', 'Órfão', 9), mkRec7('s2', 'Órfã', 6)] });
    await c2.__x.loadState();
    ok('ciclo7: estado corrompido usa a cópia legada e aluno órfão do IndexedDB carrega',
       c1.__x.S.className === 'Turma Legada' && c1.__x.S.records.length === 1 && c2.__x.S.records.length === 2,
       JSON.stringify([c1.__x.S.className, c1.__x.S.records.length, c2.__x.S.records.length]));
  }
  // Cópia completa do localStorage mais nova ressincroniza o IDB (velho não volta por cima)
  {
    const lsFull = JSON.stringify({ _ts: 2000, records: [mkRec7('n1', 'Novo', 9)] });
    const ctx = makeCtx7({ lsData: { omr_zp_state_v8: lsFull },
      idbState: { _ts: 1000, records: [], _recordsStore: true },
      idbStudents: [mkRec7('velho', 'Velho', 5)] });
    await ctx.__x.loadState();
    await new Promise(r => setTimeout(r, 5));
    const students = ctx.__x.idb().students;
    ok('ciclo7: cópia completa mais nova ressincroniza o IndexedDB (apaga velho, grava novo)',
       ctx.__x.S.records.map(r => r.id).join() === 'n1' && students.length === 1 && students[0].id === 'n1',
       JSON.stringify([ctx.__x.S.records.map(r => r.id), students.map(r => r.id)]));
  }
  // Cópias legadas liberam a cota p/ cópia completa; sem permissão p/ leve, completa antiga fica
  {
    const probe = makeCtx7({});
    probe.__x.S.records = [mkRec7('a', 'Ana', 8)];
    const fullLen = JSON.stringify(probe.__x.S).length;
    const ctx = makeCtx7({ lsQuota: fullLen + 200, lsData: { omr_zp_state_v7: 'x'.repeat(5000) } });
    ctx.__x.S.records = [mkRec7('a', 'Ana', 8)];
    const wrote = ctx.__x.writeLS();
    const oldFull = JSON.stringify({ _ts: 1, records: [mkRec7('a', 'Ana', 8)] });
    const c2 = makeCtx7({ lsQuota: 4000, lsData: { omr_zp_state_v8: oldFull } });
    c2.__x.S.records = Array.from({ length: 30 }, (_, i) => mkRec7('r' + i, 'Aluno Sintético ' + i, 7));
    const wrote2 = c2.__x.writeLS(false);
    ok('ciclo7: legado sai p/ caber a cópia completa e cópia completa antiga não rebaixa p/ leve',
       wrote === 'full' && !ctx.__store.has('omr_zp_state_v7') &&
       wrote2 === false && c2.__store.get('omr_zp_state_v8') === oldFull,
       JSON.stringify([wrote, wrote2]));
  }
  // Cópia de segurança: poda antes de gravar (cota cheia de cópias velhas não bloqueia a nova)
  {
    const seg = index.slice(index.indexOf('async function doSaveSnapshot'), index.indexOf('let snapshotRenderSeq'));
    ok('ciclo7: cópia de segurança poda as antigas antes de gravar a nova (5 no total)',
       seg.indexOf('pruneSnapshots(await idbListSnapshots(), 4)') >= 0 &&
       seg.indexOf('pruneSnapshots(await idbListSnapshots(), 4)') < seg.indexOf('idbPutSnapshot(snap)'));
  }
}

// ---------- ciclo 8 (2027-01-01): lote / desempenho ----------
{
  const makeCtx8 = () => {
    const ctx = vm.createContext({ console, setTimeout, Date });
    vm.runInContext(`
      let S = { qCount: 5, records: [], sound: true };
      let hasImage = true, geo = {}, results = [], histDirty = false, autoSnapCooldown = 0;
      let LIVE = { strict: true };
      let pendingQrStudent = null;
      let dirtyStudentRecords = new Map();
      const toasts = [], beeps = [], vib = [];
      const clone = o => JSON.parse(JSON.stringify(o));
      const $ = id => ({ value: '' });
      const persist = () => {}, renderHistory = () => {}, updateDashboard = () => {}, updateBatchUI = () => {};
      const toast = m => toasts.push(String(m));
      const photoWarning = () => '';
      const playBeep = f => beeps.push(f);
      const navigator = { vibrate: p => vib.push(p) };
      const ACTIONS = {};
      let saveMode = 'ok', seq = 0;
      function saveStudent() {
        if (saveMode === 'fail') return undefined;
        const rec = { id: 'r' + (++seq), name: 'x', grade: 8 };
        S.records.push(rec); return rec;
      }
      const BATCH = { on: true, total: 0, processed: 0, review: [], last: null,
        students: ['Ana', 'Bia', 'Caio'], index: 0, grades: [], lastSig: '', lastAt: 0, sawSheetLeave: true };
      ${extract(index, 'batchSheetSignature')}
      ${extract(index, 'batchFeedback')}
      ${extract(index, 'undoLastBatch')}
      ${'async ' + extract(index, 'processBatchPhoto')}
      globalThis.__x = { S, BATCH, toasts, beeps, vib, processBatchPhoto, undoLastBatch,
        setResults: r => results = r, setSave: m => saveMode = m };
    `, ctx);
    return ctx.__x;
  };
  const mk8 = low => ['A','B','C','D','E'].map(m => ({ marked: m, isActive: true, lowConfidence: !!low }));
  // Folha p/ revisão apita grave + vibra longo; desfazer tira da revisão e do registro
  {
    const x = makeCtx8();
    x.setResults(mk8(true));
    await x.processBatchPhoto(true);
    const revOk = x.BATCH.review.length === 1 && x.BATCH.processed === 0 &&
      x.beeps.includes(440) && JSON.stringify(x.vib[0]) === '[90,60,90]';
    x.undoLastBatch();
    ok('ciclo8: lote — revisão apita grave/vibra longo e desfazer tira da lista de revisão',
       revOk && x.BATCH.review.length === 0 && x.S.records.length === 0 && x.BATCH.index === 0,
       JSON.stringify([x.BATCH.review.length, x.S.records.length, x.BATCH.index, x.beeps, x.vib]));
  }
  // Folha ok apita agudo + vibra curto e conta
  {
    const x = makeCtx8();
    x.setResults(mk8(false));
    await x.processBatchPhoto(true);
    ok('ciclo8: lote — folha ok apita agudo/vibra curto e conta no contador',
       x.BATCH.processed === 1 && x.beeps.includes(1320) && x.vib[0] === 30 && x.BATCH.grades.length === 1,
       JSON.stringify([x.BATCH.processed, x.beeps, x.vib]));
  }
  // Falha ao salvar não conta, não pula o nome da lista e avisa que NÃO registrou
  {
    const x = makeCtx8();
    x.setSave('fail');
    x.setResults(mk8(false));
    await x.processBatchPhoto(true);
    x.setResults(mk8(true));
    await x.processBatchPhoto(true);
    ok('ciclo8: lote — falha ao salvar não conta, não pula nome nem vira revisão fantasma',
       x.BATCH.processed === 0 && x.BATCH.index === 0 && x.BATCH.review.length === 0 &&
       x.toasts.every(t => t.includes('NÃO registrada')),
       JSON.stringify([x.BATCH.processed, x.BATCH.index, x.BATCH.review.length, x.toasts]));
  }
  // No lote, saveStudent não apita sucesso genérico nem recalcula Notas a cada folha
  ok('ciclo8: lote — sem apito genérico e sem render pesado de Notas por folha',
     index.includes('if (!silentBatch) playBeep(1120') &&
     index.includes('if (silentBatch) { histDirty = true; updateDashboard(); }'));
}


// ---------- rodada 2 ciclo 1: QR dia/cancelar/homônimo + Notas sem duplicar ----------
{
  const ctx = vm.createContext({ console });
  vm.runInContext([extract(index, 'parseSheetQr'), extract(index, 'sheetQrMismatch')].join('\n') +
    '\nglobalThis.__m = { parseSheetQr, sheetQrMismatch };', ctx);
  const { parseSheetQr, sheetQrMismatch } = ctx.__m;
  const dia2 = parseSheetQr('KUARAHY1|9A|Prova 1|2|45|Ana Souza|123');
  ok('rodada2: folha Dia 2 no Dia 1 diverge (não mistura em silêncio)',
     sheetQrMismatch(dia2, { className: '9A', examName: 'Prova 1', day: 1 }).join(' ').includes('Dia 2'));
  ok('rodada2: QR igual ao contexto não diverge; turma/prova divergem nomeadas',
     sheetQrMismatch(dia2, { className: '9A', examName: 'Prova 1', day: 2 }).length === 0 &&
     sheetQrMismatch(dia2, { className: '9B', examName: 'Outra', day: 2 }).length === 2 &&
     sheetQrMismatch(null, { day: 1 }).length === 0);
  ok('rodada2: cancelar QR divergente NÃO lê a folha (sem throw engolido)',
     index.includes("toast('Folha não lida: QR divergente") && !index.includes("throw new Error('qr-divergente')") &&
     index.includes('currentDay = qrDay;'));
  ok('rodada2: matrícula do QR separa homônimos e manda no lote',
     index.includes("String(r.code || '').trim() === qrCode") && index.includes('if (qrCode) rec.code = qrCode;') &&
     index.includes('(pendingQrStudent && pendingQrStudent.name) || BATCH.students[BATCH.index]'));
  ok('rodada2: tabela de Notas limpa sempre e render antigo não intercala',
     index.includes("if (filtered.length <= 80) { $('historyTableBody').innerHTML = renderRecBatch(filtered); return; }") &&
     index.includes('if (myGen !== historyRenderGen) return;'));
}

// ---------- rodada 2 ciclo 2: QR impresso (UTF-8, teto, falha avisada, 26mm) ----------
{
  const ctx = vm.createContext({ console, TextEncoder });
  vm.runInContext([extract(index, 'qrUtf8'), extract(index, 'sheetQrPayload'), extract(index, 'parseSheetQr'), extract(index, 'sheetQrMismatch')].join('\n') +
    '\nglobalThis.__q = { qrUtf8, sheetQrPayload, parseSheetQr, sheetQrMismatch };', ctx);
  const { qrUtf8, sheetQrPayload, parseSheetQr, sheetQrMismatch } = ctx.__q;
  const nome = 'José Araújo Conceição';
  const bytes = qrUtf8(nome);
  ok('rodada2: QR grava acento em UTF-8 (volta exata, ASCII intacto)',
     new TextDecoder().decode(Uint8Array.from(bytes, c => c.charCodeAt(0))) === nome &&
     qrUtf8('KUARAHY1|9A|1') === 'KUARAHY1|9A|1' && bytes.length > nome.length);
  const longo = sheetQrPayload({ className: 'T'.repeat(200), examName: 'P'.repeat(200), day: 2, qCount: 90, studentName: 'N'.repeat(90), studentCode: 'C'.repeat(90), model: 'K2' });
  ok('rodada2: payload do QR tem teto total (turma/prova cortadas, folha impressa não)',
     longo.length <= 200 && parseSheetQr(longo).className.length === 40);
  ok('rodada2: turma longa cortada no QR não diverge falso do contexto',
     sheetQrMismatch(parseSheetQr(longo), { className: 'T'.repeat(200), examName: 'P'.repeat(200), day: 2 }).length === 0);
  ok('rodada2: folha sem QR nunca imprime em silêncio + QR maior (26mm)',
     index.includes('confirmPrintWithoutQr(qrs.filter') && index.includes("cv.style.width = '26mm'") &&
     index.includes('qrMm: 26') && !index.includes("'20mm'") &&
     (index.match(/addData\(qrUtf8\(/g) || []).length === 3);
  ok('rodada2: textos pt-BR claros (fotografar folha, salvar e corrigir, sem jargão)',
     index.includes('📷 Fotografar folha') && !index.includes('Fotografar Gabarito') &&
     index.includes('💾 Salvar e corrigir') && index.includes('sem passar pela aba Gabarito') &&
     !index.includes('450 Pontos') && !index.includes('Ver Scanner') && !index.includes('Auto-Alinhar') &&
     (index.match(/Abrir Câmera ao Vivo/g) || []).length >= 3 && !index.includes('Iniciar Câmera ao Vivo'));
}

console.log(`\n${pass} passaram, ${fail} falharam`);
process.exit(fail ? 1 : 0);
