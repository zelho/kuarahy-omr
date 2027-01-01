/* Kuarahy OMR v6.40.0 — Web Worker dedicado
   GERADO por tools/build_worker.py a partir do index.html. Não edite à mão:
   mude o motor no index.html e rode o script de novo. */
'use strict';
const APP_VERSION = '6.40.0';

function createRingContrastTools() {
  const ringCache = new Map();
  let lastRingR = -1, lastRingW = -1, lastRingK = null;

  function getRingKernel(r, w) {
    if (r === lastRingR && w === lastRingW && lastRingK) return lastRingK;
    const key = r.toFixed(4) + '|' + w;
    let k = ringCache.get(key);
    if (!k) {
      const rIn2 = (r * 1.05) ** 2, rA = r * 1.25, rB = r * 1.6, rA2 = rA * rA, rB2 = rB * rB;
      const R = Math.ceil(rB), st = r > 10 ? 2 : 1, inn = [], out = [];
      for (let dy = -R; dy <= R; dy += st) for (let dx = -R; dx <= R; dx += st) {
        const d2 = dx * dx + dy * dy, o = dy * w + dx;
        if (d2 <= rIn2) inn.push(o); else if (d2 >= rA2 && d2 <= rB2) out.push(o);
      }
      k = { R, st, rIn2, rA2, rB2, inn: Int32Array.from(inn), out: Int32Array.from(out), ni: inn.length, no: out.length };
      if (ringCache.size > 24) ringCache.clear();
      ringCache.set(key, k);
    }
    lastRingR = r; lastRingW = w; lastRingK = k;
    return k;
  }

  function ringContrast(buf, w, h, cx, cy, r, normalizeLum) {
    const K = getRingKernel(r, w), R = K.R, x0 = Math.round(cx), y0 = Math.round(cy);
    let cs = 0, cn = 0, bs = 0, bn = 0;
    if (x0 - R >= 1 && x0 + R <= w - 2 && y0 - R >= 1 && y0 + R <= h - 2) {
      const base = y0 * w + x0, inn = K.inn, out = K.out;
      for (let i = 0, n = K.ni; i < n; i++) cs += buf[base + inn[i]];
      for (let i = 0, n = K.no; i < n; i++) bs += buf[base + out[i]];
      cn = K.ni; bn = K.no;
    } else {
      const st = K.st, rIn2 = K.rIn2, rA2 = K.rA2, rB2 = K.rB2;
      for (let dy = -R; dy <= R; dy += st) {
        const py = y0 + dy; if (py < 1 || py >= h - 1) continue;
        const ro = py * w;
        for (let dx = -R; dx <= R; dx += st) {
          const px = x0 + dx; if (px < 1 || px >= w - 1) continue;
          const d2 = dx * dx + dy * dy, v = buf[ro + px];
          if (d2 <= rIn2) { cs += v; cn++; } else if (d2 >= rA2 && d2 <= rB2) { bs += v; bn++; }
        }
      }
    }
    if (!cn || !bn) return -999;
    const bg = bs / bn, diff = bg - cs / cn;
    return normalizeLum ? diff * (220 / Math.max(55, bg)) : diff;
  }

  function clearCache() {
    ringCache.clear();
    lastRingR = -1; lastRingW = -1; lastRingK = null;
  }

  return { ringContrast, clearCache };
}

function decideCore(scores, concn, rowZ, p, otsuFn) {
  const OPTS = ['A', 'B', 'C', 'D', 'E'], DAY_SIZE = p.daySize;
  const clamp = (v, lo, hi) => v < lo ? lo : v > hi ? hi : v;
  const nQ = p.qCount, offset = p.dayOffset, key = p.key, manualMap = p.manualMap || {}, masterCapture = !!p.masterCapture;

  const globalOtsu = otsuFn(scores.subarray(0, nQ * 5));
  const col1End = Math.min(45, nQ) * 5;
  const otsuCol1 = col1End >= 25 ? otsuFn(scores.subarray(0, col1End)) : globalOtsu;
  const col2Len = nQ * 5 - col1End;
  const otsuCol2 = col2Len >= 25 ? otsuFn(scores.subarray(col1End, nQ * 5)) : otsuCol1;

  // Estima o piso de ruído das bolhas em branco (percentil 75 das 4 alternativas mais claras)
  const noiseSample = new Float32Array(Math.max(1, nQ * 4));
  let nsLen = 0;
  for (let q = 0; q < nQ; q++) {
    const b = q * 5;
    let i1 = 0;
    for (let o = 1; o < 5; o++) if (scores[b + o] > scores[b + i1]) i1 = o;
    for (let o = 0; o < 5; o++) if (o !== i1) noiseSample[nsLen++] = scores[b + o];
  }
  let noiseFloor = 12;
  if (nsLen > 0) {
    const sortedNoise = noiseSample.subarray(0, nsLen).sort();
    noiseFloor = sortedNoise[Math.floor(nsLen * 0.75)];
  }

  const out = [];
  let sumAutoThr = 0;

  for (let q = 0; q < DAY_SIZE; q++) {
    const isActive = q < nQ, globalQ = offset + q + 1, b = q * 5;
    const expected = key[offset + q] || 'A';

    const colOtsu = q < 45 ? otsuCol1 : otsuCol2;
    const blendedOtsu = globalOtsu * 0.65 + colOtsu * 0.35;
    const rawAutoThr = blendedOtsu >= 18 ? Math.max(blendedOtsu * 0.68, noiseFloor + 11) : Math.max(26, noiseFloor + 12);
    const localAutoThr = clamp(rawAutoThr, 22, 64);
    const localCurThr = clamp(localAutoThr + p.calib, 12, 92);
    if (isActive) sumAutoThr += localAutoThr;

    // top-3 sem alocar/ordenar arrays
    let i1 = 0;
    for (let o = 1; o < 5; o++) if (scores[b + o] > scores[b + i1]) i1 = o;
    let i2 = i1 === 0 ? 1 : 0;
    for (let o = 0; o < 5; o++) if (o !== i1 && scores[b + o] > scores[b + i2]) i2 = o;
    let i3 = -1;
    for (let o = 0; o < 5; o++) if (o !== i1 && o !== i2 && (i3 < 0 || scores[b + o] > scores[b + i3])) i3 = o;
    const s1 = scores[b + i1], s2 = scores[b + i2], s3 = scores[b + i3];

    // média/desvio da própria linha (sem a alternativa mais escura) → z-score da marca
    let sumO = 0, sqO = 0;
    for (let o = 0; o < 5; o++) if (o !== i1) { const v = scores[b + o]; sumO += v; sqO += v * v; }
    const mO = sumO / 4, sdO = Math.sqrt(Math.max(0, sqO / 4 - mO * mO));
    const z1 = (s1 - mO) / Math.max(6, sdO);
    rowZ[q] = z1;

    const adaptiveThr = Math.max(localCurThr, s3 + 15);
    const gap13 = s1 - s3, gap12 = s1 - s2;
    const minScore = Math.max(12, localCurThr * 0.65);
    let marked = '-', low = false;
    if (s1 < adaptiveThr || gap13 < 10) {
      marked = '-';
      low = s1 >= minScore && (s1 >= adaptiveThr * 0.7 || gap13 >= 6);
      // Evidência relativa à própria linha: uma alternativa claramente mais escura que as outras, mesmo abaixo do limiar
      // global (lápis fraco, sombra), pode ser marca real → pede conferência em vez de assumir "em branco" em silêncio.
      if (!low && z1 >= 2.2 && s1 - mO >= 7) low = true;
    } else if (s2 >= Math.max(adaptiveThr * 0.92, s1 * 0.70) && gap12 < s1 * 0.30 && (scores[b + i2] - mO) > 10) {
      marked = 'DUPLA';
      low = true;
    } else {
      marked = OPTS[i1];
      const relGap = gap12 / Math.max(1, s1);
      low = s1 < adaptiveThr + 10 || relGap < 0.18 || concn[b + i1] > 0.58 || s2 >= adaptiveThr * 0.85 || z1 < 2.6;
    }

    let isManual = false;
    if (manualMap[globalQ] !== undefined) { marked = manualMap[globalQ]; low = false; isManual = true; }

    out.push({
      qNum: globalQ, qIndex: q, col: q < 45 ? 1 : 2, marked, expected: masterCapture ? (OPTS.includes(marked) ? marked : '?') : expected, isActive,
      lowConfidence: low && isActive, isManual,
      isCorrect: isActive && (masterCapture ? OPTS.includes(marked) : (expected === '*' || marked === expected))
    });
  }

  // Verificações da folha inteira (só pedem conferência; nunca mudam a leitura):
  // 1) quase tudo em branco → marcas invisíveis (lápis muito fraco, luz ruim): todas as brancas viram dúvida;
  // 2) marca bem mais fraca que a típica da folha (mediana) → dúvida.
  const topS = [];
  let blanks = 0;
  for (let q = 0; q < nQ; q++) {
    const r = out[q]; if (r.isManual) continue;
    if (r.marked === '-') blanks++;
    else if (OPTS.includes(r.marked)) { const b = q * 5; let m = 0; for (let o = 0; o < 5; o++) if (scores[b + o] > m) m = scores[b + o]; topS.push(m); }
  }
  const blankRatio = nQ > 0 ? blanks / nQ : 0;
  if (nQ >= 10 && blankRatio >= 0.5) for (let q = 0; q < nQ; q++) if (!out[q].isManual && out[q].marked === '-') out[q].lowConfidence = true;
  if (topS.length >= 8) {
    const srt = Float32Array.from(topS).sort(), med = srt[srt.length >> 1];
    for (let q = 0; q < nQ; q++) {
      const r = out[q]; if (r.isManual || r.lowConfidence || !OPTS.includes(r.marked)) continue;
      const b = q * 5; let m = 0; for (let o = 0; o < 5; o++) if (scores[b + o] > m) m = scores[b + o];
      if (m < med * 0.55) r.lowConfidence = true;
    }
  }

  const autoThr = nQ > 0 ? sumAutoThr / nQ : 26;
  const curThr = clamp(autoThr + p.calib, 12, 92);
  return { results: out, autoThr, curThr, blankRatio };
}

function createOMREngineCore() {
  const OPTS = ['A', 'B', 'C', 'D', 'E'];
  const DAY_SIZE = 90;
  const TOTAL_QUESTIONS = 180;
  const GRID = {
    rows: 45,
    uCol1: [0.0000, 0.0875, 0.1750, 0.2625, 0.3516],
    uCol2: [0.6484, 0.7359, 0.8234, 0.9109, 1.0000],
    radU: 0.0235,
    radRow: 0.42
  };
  const MU = 0.032, MV = 0.03;
  const BLOCKS = [
    { col: 0, rows: [0, 1, 2, 3] },
    { col: 1, rows: [0, 1, 2, 3] },
    { col: 1, rows: [41, 42, 43, 44] },
    { col: 0, rows: [41, 42, 43, 44] }
  ];

  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const median = a => {
    if (!a.length) return 0;
    const s = Array.from(a).sort((x, y) => x - y), m = s.length >> 1;
    return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
  };

  const POOL = Object.create(null);
  function pool(name, size, Type) {
    let b = POOL[name];
    if (!b || b.length < size) { b = new Type(size); POOL[name] = b; }
    return b;
  }

  let imgW = 0, imgH = 0, rawBaseGray = null, srcGray = null;
  let corners = null, cornerLocks = [false, false, false, false];
  let qCount = 90, dayOffset = 0, key = 'A'.repeat(TOTAL_QUESTIONS), calib = 0, masterCapture = false;
  let geo = null, edgeRatio = 0, curThr = 0, autoThr = 0;
  let lastHomography = null, lastCornersKey = '', PX = 0, PY = 0;

  const rcent = new Float32Array(900), scores = new Float32Array(450);
  const centers = new Float32Array(900), concn = new Float32Array(450), rowZ = new Float32Array(90);
  const CS = { ok: false, dx: [0, 0, 0, 0], dy: [0, 0, 0, 0] };

  function isValidQuad(c) {
    if (!Array.isArray(c) || c.length !== 4) return false;
    for (let i = 0; i < 4; i++) {
      const p0 = c[i], p1 = c[(i + 1) % 4], p2 = c[(i + 2) % 4];
      const cross = (p1.x - p0.x) * (p2.y - p1.y) - (p1.y - p0.y) * (p2.x - p1.x);
      if (cross <= 1e-4) return false;
    }
    return true;
  }
  function invalidateHomography() { lastHomography = null; lastCornersKey = ''; }
  function computeHomography(c) {
    const x0 = c[0].x, y0 = c[0].y, x1 = c[1].x, y1 = c[1].y, x2 = c[2].x, y2 = c[2].y, x3 = c[3].x, y3 = c[3].y;
    const dx1 = x1 - x2, dx2 = x3 - x2, sx = x0 - x1 + x2 - x3;
    const dy1 = y1 - y2, dy2 = y3 - y2, sy = y0 - y1 + y2 - y3;
    const den = dx1 * dy2 - dx2 * dy1;
    if (Math.abs(den) < 1e-9) return { bil: true, c };
    const g = (sx * dy2 - sy * dx2) / den, h = (dx1 * sy - dy1 * sx) / den;
    return { bil: false, a: x1 - x0 + g * x1, b: x3 - x0 + h * x3, c: x0, d: y1 - y0 + g * y1, e: y3 - y0 + h * y3, f: y0, g, h };
  }
  function getHomography() {
    const C = corners;
    const k = `${C[0].x},${C[0].y},${C[1].x},${C[1].y},${C[2].x},${C[2].y},${C[3].x},${C[3].y}`;
    if (!lastHomography || k !== lastCornersKey) { lastHomography = computeHomography(C); lastCornersKey = k; }
    return lastHomography;
  }
  function projInto(H, u, v) {
    if (H.bil) {
      const c = H.c, a = (1 - u) * (1 - v), b = u * (1 - v), d = u * v, e = (1 - u) * v;
      PX = a * c[0].x + b * c[1].x + d * c[2].x + e * c[3].x;
      PY = a * c[0].y + b * c[1].y + d * c[2].y + e * c[3].y;
    } else {
      const w = H.g * u + H.h * v + 1;
      PX = (H.a * u + H.b * v + H.c) / w;
      PY = (H.d * u + H.e * v + H.f) / w;
    }
  }
  function gridSizePx() {
    const c = corners, d = (a, b) => Math.hypot((c[b].x - c[a].x) * imgW, (c[b].y - c[a].y) * imgH);
    return { gW: (d(0, 1) + d(3, 2)) / 2, gH: (d(0, 3) + d(1, 2)) / 2 };
  }
  function bubbleRadiusSrc() {
    const { gW, gH } = gridSizePx();
    return Math.max(3, Math.min(GRID.radU * gW, GRID.radRow * gH / (GRID.rows - 1)));
  }

  function cacheBaseGray(rgba, w, h) {
    const n = w * h;
    rawBaseGray = pool('rawBaseGray', n, Uint8Array);
    for (let i = 0, p = 0; i < n; i++, p += 4) {
      rawBaseGray[i] = (77 * rgba[p] + 150 * rgba[p + 1] + 29 * rgba[p + 2]) >> 8;
    }
  }

  function buildFastLiveGray(rgba, w, h) {
    const n = w * h;
    const out = pool('srcGray', n, Uint8Array);
    const base = pool('rawBaseGray', n, Uint8Array);
    for (let i = 0, p = 0; i < n; i++, p += 4) {
      const g = (77 * rgba[p] + 150 * rgba[p + 1] + 29 * rgba[p + 2]) >> 8;
      out[i] = g;
      base[i] = g;
    }
    rawBaseGray = base;
    srcGray = out;
  }

  function buildSmoothedFromBase(w, h, stretch) {
    const n = w * h;
    const raw = pool('rawGray', n, Uint8Array);
    const out = pool('srcGray', n, Uint8Array);
    raw.set(rawBaseGray.subarray(0, n));

    if (stretch) {
      const hist = pool('stretchHist', 256, Uint32Array);
      hist.fill(0, 0, 256);
      for (let i = 0; i < n; i++) hist[raw[i]]++;
      let acc = 0, lo = 0, hi = 255;
      const cutLo = n * 0.01, cutHi = n * 0.99;
      for (let b = 0; b < 256; b++) { acc += hist[b]; if (acc >= cutLo) { lo = b; break; } }
      acc = 0;
      for (let b = 0; b < 256; b++) { acc += hist[b]; if (acc >= cutHi) { hi = b; break; } }
      if (hi - lo > 25) {
        const lut = pool('stretchLut', 256, Uint8Array), scale = 255 / (hi - lo);
        for (let b = 0; b < 256; b++) lut[b] = clamp(Math.round((b - lo) * scale), 0, 255);
        for (let i = 0; i < n; i++) raw[i] = lut[raw[i]];
      }
    }

    for (let y = 1; y < h - 1; y++) {
      const r0 = (y - 1) * w, r1 = y * w, r2 = (y + 1) * w;
      for (let x = 1; x < w - 1; x++) {
        out[r1 + x] = (
          raw[r0 + x - 1] + (raw[r0 + x] << 1) + raw[r0 + x + 1] +
          (raw[r1 + x - 1] << 1) + (raw[r1 + x] << 2) + (raw[r1 + x + 1] << 1) +
          raw[r2 + x - 1] + (raw[r2 + x] << 1) + raw[r2 + x + 1]
        ) >> 4;
      }
    }
    for (let x = 0; x < w; x++) { out[x] = raw[x]; out[(h - 1) * w + x] = raw[(h - 1) * w + x]; }
    for (let y = 0; y < h; y++) { out[y * w] = raw[y * w]; out[y * w + w - 1] = raw[y * w + w - 1]; }
    srcGray = out;
  }

  const ringTools = createRingContrastTools();
  const ringContrast = ringTools.ringContrast;

  function buildSnapGray(k) {
    const w2 = Math.floor(imgW / k), h2 = Math.floor(imgH / k), kk = k * k;
    const out = pool('snapGray', w2 * h2, Uint8Array);
    for (let y = 0; y < h2; y++) {
      const y0 = y * k;
      for (let x = 0; x < w2; x++) {
        const x0 = x * k; let sum = 0;
        for (let j = 0; j < k; j++) {
          const ro = (y0 + j) * imgW + x0;
          for (let i = 0; i < k; i++) sum += srcGray[ro + i];
        }
        out[y * w2 + x] = (sum / kk) | 0;
      }
    }
    return { buf: out, w: w2, h: h2 };
  }

  function detectGridCorners() {
    if (!srcGray) return false;
    const k = Math.max(1, Math.round(Math.max(imgW, imgH) / 480));
    const D = buildSnapGray(k), w = D.w, h = D.h, g = D.buf;
    if (w < 60 || h < 60) return false;
    const iw = w + 1, I = pool('detInt', iw * (h + 1), Int32Array);
    I.fill(0, 0, iw);
    for (let y = 0; y < h; y++) {
      let rs = 0; const o1 = (y + 1) * iw, o0 = y * iw, ro = y * w;
      I[o1] = 0;
      for (let x = 0; x < w; x++) { rs += g[ro + x]; I[o1 + x + 1] = I[o0 + x + 1] + rs; }
    }
    const boxMean = (x, y, hh) => {
      const x1 = x - hh < 0 ? 0 : x - hh, y1 = y - hh < 0 ? 0 : y - hh;
      const x2 = x + hh + 1 > w ? w : x + hh + 1, y2 = y + hh + 1 > h ? h : y + hh + 1;
      return (I[y2 * iw + x2] - I[y1 * iw + x2] - I[y2 * iw + x1] + I[y1 * iw + x1]) / ((x2 - x1) * (y2 - y1));
    };

    const R = pool('detR', w * h, Uint8Array), hist = pool('detHist', 256, Uint32Array);
    hist.fill(0);
    const invA = [1 / 169, 1 / 361, 1 / 625], invB = [1 / 25, 1 / 49, 1 / 81];
    for (let y = 0; y < h; y++) {
      const inY = y >= 12 && y < h - 12, ro = y * w;
      for (let x = 0; x < w; x++) {
        let best = 0;
        if (inY && x >= 12 && x < w - 12) {
          for (let si = 0; si < 3; si++) {
            const s = si + 2, s3 = 3 * s;
            const ya1 = (y - s3) * iw, ya2 = (y + s3 + 1) * iw, xa1 = x - s3, xa2 = x + s3 + 1;
            const yb1 = (y - s) * iw, yb2 = (y + s + 1) * iw, xb1 = x - s, xb2 = x + s + 1;
            const mA = (I[ya2 + xa2] - I[ya1 + xa2] - I[ya2 + xa1] + I[ya1 + xa1]) * invA[si];
            const mB = (I[yb2 + xb2] - I[yb1 + xb2] - I[yb2 + xb1] + I[yb1 + xb1]) * invB[si];
            const v = mA - mB;
            if (v > best) best = v;
          }
        } else {
          for (let s = 2; s <= 4; s++) { const v = boxMean(x, y, 3 * s) - boxMean(x, y, s); if (v > best) best = v; }
        }
        const b = best > 255 ? 255 : best | 0;
        R[ro + x] = b; hist[b]++;
      }
    }

    let acc = 0, thr = 6;
    for (let b = 0; b < 256; b++) { acc += hist[b]; if (acc >= w * h * 0.95) { thr = Math.max(6, b); break; } }

    const px = [], py = [];
    for (let y = 2; y < h - 2 && px.length < 2600; y++) for (let x = 2; x < w - 2; x++) {
      const v = R[y * w + x];
      if (v < thr) continue;
      let ok = true;
      for (let j = -2; j <= 2 && ok; j++) for (let i = -2; i <= 2; i++) {
        const u = R[(y + j) * w + x + i];
        if (u > v || (u === v && (j < 0 || (j === 0 && i < 0)))) { ok = false; break; }
      }
      if (ok) { px.push(x); py.push(y); }
    }
    const n = px.length;
    if (n < 80) return false;

    const L = 28, HS = 2 * L + 1, Hv = pool('detHv', HS * HS, Float32Array);
    Hv.fill(0);
    for (let i = 0; i < n; i++) {
      const xi = px[i], yi = py[i];
      for (let j = i + 1; j < n; j++) {
        const dy = py[j] - yi;
        if (dy > L) break;
        const dx = px[j] - xi;
        if (dx > L || dx < -L || dx * dx + dy * dy < 19) continue;
        Hv[(dy + L) * HS + dx + L]++;
        Hv[(L - dy) * HS + L - dx]++;
      }
    }

    const Sm = pool('detSm', HS * HS, Float32Array);
    Sm.fill(0);
    let mx = 0;
    for (let y = 1; y < HS - 1; y++) for (let x = 1; x < HS - 1; x++) {
      let t = 0;
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) t += Hv[(y + j) * HS + x + i];
      Sm[y * HS + x] = t; if (t > mx) mx = t;
    }
    const cand = [];
    for (let y = 2; y < HS - 2; y++) for (let x = 2; x < HS - 2; x++) {
      const t = Sm[y * HS + x];
      if (t < mx * 0.3) continue;
      let ok = true;
      for (let j = -2; j <= 2 && ok; j++) for (let i = -2; i <= 2; i++) if (Sm[(y + j) * HS + x + i] > t) { ok = false; break; }
      if (!ok) continue;
      let sw = 0, sx = 0, sy = 0;
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
        const q = Hv[(y + j) * HS + x + i]; sw += q; sx += q * (x + i - L); sy += q * (y + j - L);
      }
      const vx = sx / sw, vy = sy / sw;
      if (vy > 0 || (vy === 0 && vx > 0)) cand.push({ x: vx, y: vy, len: Math.hypot(vx, vy), c: t });
    }
    cand.sort((p, q) => p.len - q.len);
    const v1 = cand[0];
    if (!v1) return false;
    let v2 = null;
    const inRange = cand.filter(c => { const q = c.len / v1.len; return Math.abs(v1.x * c.y - v1.y * c.x) / (v1.len * c.len) > 0.6 && q >= 1.15 && q <= 2.4; });
    const topC = inRange.reduce((m, c) => Math.max(m, c.c), 0);
    for (const c of inRange) if (c.c >= topC * 0.55) { v2 = c; break; }
    if (!v2) return false;
    let a = v1.len >= v2.len ? { x: v1.x, y: v1.y } : { x: v2.x, y: v2.y };
    let b = v1.len >= v2.len ? { x: v2.x, y: v2.y } : { x: v1.x, y: v1.y };
    const la = Math.hypot(a.x, a.y), lb = Math.hypot(b.x, b.y);
    if (la / lb < 1.05 || la / lb > 2.4) return false;

    const refineVec = v => {
      const len = Math.hypot(v.x, v.y);
      let sw = 0, sx = 0, sy = 0;
      for (let m = 1; m * len <= L - 3; m++) {
        const cx = Math.round(m * v.x) + L, cy = Math.round(m * v.y) + L;
        let bi = 0, bj = 0, bq = -1;
        for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) {
          const q = Sm[(cy + j) * HS + cx + i]; if (q > bq) { bq = q; bi = i; bj = j; }
        }
        let w3 = 0, x3 = 0, y3 = 0;
        for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
          const q = Hv[(cy + bj + j) * HS + cx + bi + i]; w3 += q; x3 += q * (cx + bi + i - L); y3 += q * (cy + bj + j - L);
        }
        if (w3 > 0) { const wm = w3 / m; sw += wm; sx += wm * (x3 / w3) / m; sy += wm * (y3 / w3) / m; }
      }
      return sw > 0 ? { x: sx / sw, y: sy / sw } : v;
    };
    a = refineVec(a); b = refineVec(b);
    if (a.x * b.y - a.y * b.x < 0) b = { x: -b.x, y: -b.y };

    const pitch = GRID.uCol1[1] - GRID.uCol1[0];
    const ts = GRID.uCol1.concat(GRID.uCol2).map(u => u / pitch);
    const mdx = [], mdy = [], mw = [], mtc = [], mr = [];
    for (let r = -1; r <= 45; r++) for (let c = 0; c < 10; c++) {
      mtc.push(ts[c]); mr.push(r); mw.push((r < 0 || r > 44) ? -1.2 : 1); mdx.push(0); mdy.push(0);
    }
    const NP = mw.length, mdxI = pool('refineMdx', NP, Int32Array), mdyI = pool('refineMdy', NP, Int32Array);
    let minDx = 0, maxDx = 0, minDy = 0, maxDy = 0;
    const setScale = (sa, sb) => {
      minDx = Infinity; maxDx = -Infinity; minDy = Infinity; maxDy = -Infinity;
      for (let i = 0; i < NP; i++) {
        const vx = Math.round(mtc[i] * a.x * sa + mr[i] * b.x * sb);
        const vy = Math.round(mtc[i] * a.y * sa + mr[i] * b.y * sb);
        mdxI[i] = vx; mdyI[i] = vy;
        if (vx < minDx) minDx = vx; if (vx > maxDx) maxDx = vx;
        if (vy < minDy) minDy = vy; if (vy > maxDy) maxDy = vy;
      }
    };
    setScale(1, 1);

    const Mh = pool('detMh', w * h, Uint8Array), M3 = pool('detM3', w * h, Uint8Array);
    for (let y = 0; y < h; y++) {
      const ro = y * w;
      Mh[ro] = Math.max(R[ro], R[ro + 1]);
      for (let x = 1; x < w - 1; x++) {
        const v0 = R[ro + x - 1], v1 = R[ro + x], v2 = R[ro + x + 1];
        Mh[ro + x] = v0 > v1 ? (v0 > v2 ? v0 : v2) : (v1 > v2 ? v1 : v2);
      }
      Mh[ro + w - 1] = Math.max(R[ro + w - 2], R[ro + w - 1]);
    }
    for (let y = 0; y < h; y++) {
      const y0 = y > 0 ? y - 1 : 0, y2 = y < h - 1 ? y + 1 : h - 1;
      const r0 = y0 * w, r1 = y * w, r2 = y2 * w;
      for (let x = 0; x < w; x++) {
        const v0 = Mh[r0 + x], v1 = Mh[r1 + x], v2 = Mh[r2 + x];
        M3[r1 + x] = v0 > v1 ? (v0 > v2 ? v0 : v2) : (v1 > v2 ? v1 : v2);
      }
    }

    const evalAt = (ox, oy) => {
      const iox = Math.round(ox), ioy = Math.round(oy);
      let t = 0;
      if (iox + minDx >= 0 && iox + maxDx < w && ioy + minDy >= 0 && ioy + maxDy < h) {
        const base = ioy * w + iox;
        for (let i = 0; i < NP; i++) t += mw[i] * M3[base + mdyI[i] * w + mdxI[i]];
        return t;
      }
      for (let i = 0; i < NP; i++) {
        const x = iox + mdxI[i], y = ioy + mdyI[i];
        if (x >= 0 && y >= 0 && x < w && y < h) t += mw[i] * M3[y * w + x];
      }
      return t;
    };

    let best = -Infinity, bx = 0, by = 0;
    const mg = Math.round(0.1 * Math.max(w, h));
    for (let oy = -mg; oy < h + mg; oy += 2) for (let ox = -mg; ox < w + mg; ox += 2) {
      const sc = evalAt(ox, oy);
      if (sc > best) { best = sc; bx = ox; by = oy; }
    }
    if (best <= 0) return false;

    let sa = 1, sb = 1;
    for (const [dp, ds] of [[1, 0.012], [0.5, 0.006], [0.5, 0.003]]) {
      for (let it = 0; it < 5; it++) {
        let moved = false;
        for (const [dx, dy, da, db] of [[dp, 0, 0, 0], [-dp, 0, 0, 0], [0, dp, 0, 0], [0, -dp, 0, 0], [0, 0, ds, 0], [0, 0, -ds, 0], [0, 0, 0, ds], [0, 0, 0, -ds]]) {
          setScale(sa + da, sb + db);
          const sc = evalAt(bx + dx, by + dy);
          if (sc > best) { best = sc; bx += dx; by += dy; sa += da; sb += db; moved = true; }
        }
        if (!moved) break;
      }
    }
    a = { x: a.x * sa, y: a.y * sa }; b = { x: b.x * sb, y: b.y * sb };

    const edgeAt = (x, y) => {
      x = Math.round(x); y = Math.round(y);
      if (x < 1 || y < 1 || x >= w - 1 || y >= h - 1) return -1;
      return Math.abs(g[y * w + x + 1] - g[y * w + x - 1]) + Math.abs(g[(y + 1) * w + x] - g[(y - 1) * w + x]);
    };
    const brightAt = (x, y) => { x = Math.round(x); y = Math.round(y); return (x < 0 || y < 0 || x >= w || y >= h) ? -1 : g[y * w + x]; };
    const ref = [];
    for (let r = 4; r <= 40; r += 6) for (let u = 0; u <= 11.4; u += 0.7) { const v = brightAt(bx + u * a.x + r * b.x, by + u * a.y + r * b.y); if (v >= 0) ref.push(v); }
    ref.sort((p, q) => p - q);
    const paperV = ref.length ? ref[Math.floor(ref.length * 0.85)] : 200;
    const paperRun = dir => {
      let run = 0, trunc = false;
      for (let r = 1; r <= 70; r++) {
        const rr = dir < 0 ? -r : 44 + r, vals = [];
        for (let u = 0; u <= 11.4; u += 1.4) { const v = brightAt(bx + u * a.x + rr * b.x, by + u * a.y + rr * b.y); if (v >= 0) vals.push(v); }
        if (vals.length < 5) { trunc = true; break; }
        vals.sort((p, q) => p - q);
        if (vals[Math.floor(vals.length * 0.75)] < paperV * 0.88) break;
        run = r;
      }
      return { run, trunc };
    };
    const prTop = paperRun(-1), prBot = paperRun(1);
    const runTop = prTop.run, runBot = prBot.run;
    const edgeBand = (r0, r1) => { let t = 0, c = 0; for (let r = r0; r <= r1; r++) for (let u = 0; u <= 11.4; u += 0.7) { const e = edgeAt(bx + u * a.x + r * b.x, by + u * a.y + r * b.y); if (e >= 0) { t += e; c++; } } return c > 40 ? t / c : -1; };
    let flip = false;
    if (Math.abs(runTop - runBot) >= 6) flip = runBot > runTop;
    else { const eT = edgeBand(-24, -3), eB = edgeBand(47, 68); flip = eT >= 0 && eB >= 0 && eB > eT * 1.25; }
    // Margem de cima cortada pela borda da foto não prova folha invertida:
    // sem ver o cabeçalho, mantém a orientação dos cantos recebidos.
    if (flip && prTop.trunc && runTop <= 2) flip = false;

    const W = 11.43, Hh = 44, old = corners;
    const quadFor = fl => {
      let O = { x: bx, y: by }, A = a, B = b;
      if (fl) { O = { x: bx + W * a.x + Hh * b.x, y: by + W * a.y + Hh * b.y }; A = { x: -a.x, y: -a.y }; B = { x: -b.x, y: -b.y }; }
      return old.map((c, i) => {
        if (cornerLocks[i]) return c;
        const t = i === 1 || i === 2 ? W : 0, r = i >= 2 ? Hh : 0;
        return { ...c, x: clamp((O.x + t * A.x + r * B.x) * k / imgW, 0.005, 0.995), y: clamp((O.y + t * A.y + r * B.y) * k / imgH, 0.005, 0.995) };
      });
    };
    const gridScore = () => {
      const H = getHomography(); let t = 0, c = 0;
      for (let r = 0; r <= 44; r += 3) for (let o = 0; o < 10; o++) {
        projInto(H, o < 5 ? GRID.uCol1[o] : GRID.uCol2[o - 5], r / 44);
        const x = Math.round(PX * imgW / k), y = Math.round(PY * imgH / k);
        if (x >= 0 && y >= 0 && x < w && y < h) t += M3[y * w + x];
        c++;
      }
      return t / c;
    };
    const s0 = gridScore();
    let nc = null, s1 = -1;
    const distOld = q => q.reduce((t, c, i) => t + Math.hypot(c.x - old[i].x, c.y - old[i].y), 0);
    const strongFlip = Math.abs(runTop - runBot) >= 6;
    const firstFl = strongFlip ? flip : distOld(quadFor(false)) <= distOld(quadFor(true)) ? false : true;
    for (const fl of [firstFl, !firstFl]) {
      const q = quadFor(fl);
      if (!isValidQuad(q)) continue;
      corners = q; invalidateHomography();
      const sc = gridScore();
      if (sc > s1 * 1.15) { s1 = sc; nc = q; }
    }
    if (!nc) { corners = old; invalidateHomography(); return false; }
    const MIN_GRID_SCORE = 12;
    corners = nc; invalidateHomography();
    if (s1 >= MIN_GRID_SCORE && s1 >= s0 * 1.08) return true;
    if (s0 >= MIN_GRID_SCORE && s0 >= s1 * 0.85) { corners = old; invalidateHomography(); return true; }
    corners = old; invalidateHomography();
    return false;
  }

  function phaseAlign() {
    if (!srcGray || !isValidQuad(corners)) return;
    const r = bubbleRadiusSrc(), H = getHomography(), xs = [], ys = [];
    for (let rr = 0; rr <= 44; rr += 4) for (let o = 0; o < 10; o++) {
      projInto(H, o < 5 ? GRID.uCol1[o] : GRID.uCol2[o - 5], rr / 44);
      xs.push(PX * imgW); ys.push(PY * imgH);
    }
    const pitch = Math.hypot(xs[10] - xs[0], ys[10] - ys[0]) / 4, n = xs.length;
    if (!(pitch > 3)) return;
    const score = (dx, dy) => { let t = 0; for (let i = 0; i < n; i++) t += ringContrast(srcGray, imgW, imgH, xs[i] + dx, ys[i] + dy, r, true); return t; };
    const range = Math.round(pitch * 0.45), step = Math.max(2, Math.round(r / 3));
    let best = -Infinity, bx = 0, by = 0;
    for (let dy = -range; dy <= range; dy += step) for (let dx = -range; dx <= range; dx += step) {
      const sc = score(dx, dy); if (sc > best) { best = sc; bx = dx; by = dy; }
    }
    const cx = bx, cy = by;
    for (let dy = cy - step; dy <= cy + step; dy++) for (let dx = cx - step; dx <= cx + step; dx++) {
      const sc = score(dx, dy); if (sc > best) { best = sc; bx = dx; by = dy; }
    }
    if (!bx && !by) return;
    const nc = corners.map((c, i) => cornerLocks[i] ? c : { ...c, x: clamp(c.x + bx / imgW, 0.005, 0.995), y: clamp(c.y + by / imgH, 0.005, 0.995) });
    if (isValidQuad(nc)) { corners = nc; invalidateHomography(); }
  }

  function blockCenters(H, blk, coarse) {
    const uc = blk.col === 0 ? GRID.uCol1 : GRID.uCol2;
    const from = coarse ? 1 : 0, to = coarse ? 2 : 3, xs = [], ys = [];
    for (let k = from; k <= to; k++) {
      const v = blk.rows[k] / (GRID.rows - 1);
      for (let o = 0; o < 5; o++) { projInto(H, uc[o], v); xs.push(PX); ys.push(PY); }
    }
    return { xs, ys, n: xs.length };
  }
  function evalBlock(buf, w, h, C, dx, dy, r) {
    let t = 0;
    for (let i = 0; i < C.n; i++) t += ringContrast(buf, w, h, C.xs[i] * w + dx, C.ys[i] * h + dy, r, true);
    return t;
  }
  function magnetCorner(ci) {
    if (!srcGray || cornerLocks[ci] || !isValidQuad(corners)) return false;
    const r = bubbleRadiusSrc(), C = blockCenters(getHomography(), BLOCKS[ci], false);
    const cs = corners;
    const rowP = Math.hypot((cs[3].x - cs[0].x) * imgW, (cs[3].y - cs[0].y) * imgH) / 44;
    const colP = Math.hypot((cs[1].x - cs[0].x) * imgW, (cs[1].y - cs[0].y) * imgH) / 11.43;
    const range = Math.max(3, Math.round(0.5 * Math.min(rowP, colP))), step = Math.max(1, Math.round(range / 5));
    const pen = (dx, dy) => 0.3 * C.n * 0.02 * 10 * (Math.abs(dx) + Math.abs(dy)) / Math.max(1, range);
    const ev = (dx, dy) => evalBlock(srcGray, imgW, imgH, C, dx, dy, r) - pen(dx, dy);
    const s0 = ev(0, 0);
    let best = -Infinity, bx = 0, by = 0;
    for (let dy = -range; dy <= range; dy += step) for (let dx = -range; dx <= range; dx += step) {
      const sc = ev(dx, dy); if (sc > best) { best = sc; bx = dx; by = dy; }
    }
    const cx = bx, cy = by;
    for (let dy = cy - step; dy <= cy + step; dy++) for (let dx = cx - step; dx <= cx + step; dx++) {
      const sc = ev(dx, dy); if (sc > best) { best = sc; bx = dx; by = dy; }
    }
    if ((!bx && !by) || best < s0 * 1.3 + 6) return false;
    const nc = corners.map(c => ({ ...c }));
    nc[ci].x = clamp(nc[ci].x + bx / imgW, 0.005, 0.995);
    nc[ci].y = clamp(nc[ci].y + by / imgH, 0.005, 0.995);
    if (!isValidQuad(nc)) return false;
    corners = nc; invalidateHomography();
    return true;
  }
  function snapPass(buf, w, h, r, range, step, coarse) {
    const H = getHomography(), nc = corners.map(c => ({ ...c }));
    BLOCKS.forEach((blk, ci) => {
      if (cornerLocks[ci]) return;
      const C = blockCenters(H, blk, coarse);
      let best = -Infinity, bx = 0, by = 0;
      for (let dy = -range; dy <= range; dy += step) for (let dx = -range; dx <= range; dx += step) {
        const sc = evalBlock(buf, w, h, C, dx, dy, r); if (sc > best) { best = sc; bx = dx; by = dy; }
      }
      if (step > 1) {
        const cx = bx, cy = by;
        for (let dy = cy - step; dy <= cy + step; dy++) for (let dx = cx - step; dx <= cx + step; dx++) {
          const sc = evalBlock(buf, w, h, C, dx, dy, r); if (sc > best) { best = sc; bx = dx; by = dy; }
        }
      }
      nc[ci].x = clamp(corners[ci].x + bx / w, 0.005, 0.995);
      nc[ci].y = clamp(corners[ci].y + by / h, 0.005, 0.995);
    });
    if (isValidQuad(nc)) { corners = nc; invalidateHomography(); }
  }
  function snapPassSubpixel(r) {
    const H = getHomography(), nc = corners.map(c => ({ ...c }));
    BLOCKS.forEach((blk, ci) => {
      if (cornerLocks[ci]) return;
      const C = blockCenters(H, blk, false);
      let best = -Infinity, bx = 0, by = 0;
      for (let dy = -1.5; dy <= 1.5; dy += 0.5) for (let dx = -1.5; dx <= 1.5; dx += 0.5) {
        const sc = evalBlock(srcGray, imgW, imgH, C, dx, dy, r); if (sc > best) { best = sc; bx = dx; by = dy; }
      }
      nc[ci].x = clamp(corners[ci].x + bx / imgW, 0.005, 0.995);
      nc[ci].y = clamp(corners[ci].y + by / imgH, 0.005, 0.995);
    });
    if (isValidQuad(nc)) { corners = nc; invalidateHomography(); }
  }
  function runSnapFallback() {
    const r = bubbleRadiusSrc(), k = clamp(Math.floor(r / 4.5), 1, 4);
    if (k > 1) {
      const sm = buildSnapGray(k), r2 = r / k;
      snapPass(sm.buf, sm.w, sm.h, r2, Math.max(10, Math.round(r2 * 8)), Math.max(2, Math.round(r2 / 2)), true);
      snapPass(sm.buf, sm.w, sm.h, r2, Math.max(4, Math.round(r2 * 3)), Math.max(1, Math.round(r2 / 4)), false);
      snapPass(sm.buf, sm.w, sm.h, r2, Math.max(2, Math.round(r2 * 1.2)), 1, false);
      snapPass(srcGray, imgW, imgH, r, k + 1, 1, false);
    } else {
      snapPass(srcGray, imgW, imgH, r, Math.max(42, Math.round(r * 8)), Math.max(4, Math.round(r / 2)), true);
      snapPass(srcGray, imgW, imgH, r, Math.max(14, Math.round(r * 3)), Math.max(2, Math.round(r / 4)), false);
      snapPass(srcGray, imgW, imgH, r, Math.max(5, Math.round(r * 1.4)), 1, false);
    }
    snapPassSubpixel(r);
  }

  function diagnosePhoto(raw, norm, RW, RH, paper) {
    const gh = pool('diagG', 256, Uint32Array), bh = pool('diagB', 256, Uint32Array);
    gh.fill(0, 0, 256); bh.fill(0, 0, 256);
    let gn = 0, bn = 0, sat = 0;
    for (let y = 2; y < RH - 2; y += 3) {
      const ro = y * RW;
      for (let x = 2; x < RW - 2; x += 3) {
        const i = ro + x, g = Math.abs(norm[i + 2] - norm[i - 2]) + Math.abs(norm[i + 2 * RW] - norm[i - 2 * RW]);
        gh[g > 255 ? 255 : g]++; gn++;
        const v = raw[i]; bh[v]++; bn++;
        if (v >= 250) sat++;
      }
    }
    const pct = (h, n, p) => { let a = 0; for (let b = 0; b < 256; b++) { a += h[b]; if (a >= n * p) return b; } return 255; };
    return { sharp: pct(gh, gn, 0.99) / Math.max(60, paper), bright: pct(bh, bn, 0.7), glare: bn ? sat / bn : 0 };
  }

  // Normalização de iluminação multi-escala (elimina sombras diagonais sem rebaixar aglomerados de marcações)
  function rectify(withDiag = true, fastLive = false) {
    if (!isValidQuad(corners)) return null;
    const { gW, gH } = gridSizePx();
    if (gW < 60 || gH < 60) return null;
    const targetW = fastLive ? 560 : 820;
    const maxArea = fastLive ? 9.2e5 : 2.2e6;
    let s = clamp(targetW / gW, 1, fastLive ? 2.4 : 3.2);
    const area = gW * (1 + 2 * MU) * gH * (1 + 2 * MV) * s * s;
    if (area > maxArea) s *= Math.sqrt(maxArea / area);
    const gWr = gW * s, gHr = gH * s;
    const RW = Math.max(64, Math.round(gWr * (1 + 2 * MU))), RH = Math.max(64, Math.round(gHr * (1 + 2 * MV)));
    const r = Math.max(3.5, Math.min(GRID.radU * gWr, GRID.radRow * gHr / (GRID.rows - 1)));
    const H = getHomography(), N = RW * RH;

    const raw = pool('rectRaw', N, Uint8Array), norm = pool('rectNorm', N, Uint8Array);
    const maxX = imgW - 1, maxY = imgH - 1, sg = srcGray, iW = imgW;
    const dU = (1 + 2 * MU) / RW, dV = (1 + 2 * MV) / RH, bil = !!H.bil;
    for (let y = 0; y < RH; y++) {
      const v = (y + 0.5) * dV - MV, ro = y * RW, u0 = 0.5 * dU - MU;
      let nx = 0, ny = 0, nw = 1, ix = 0, iy = 0, iw2 = 0;
      if (!bil) {
        nx = (H.a * u0 + H.b * v + H.c) * imgW; ny = (H.d * u0 + H.e * v + H.f) * imgH; nw = H.g * u0 + H.h * v + 1;
        ix = H.a * dU * imgW; iy = H.d * dU * imgH; iw2 = H.g * dU;
      }
      for (let x = 0; x < RW; x++) {
        let sx, sy;
        if (bil) { projInto(H, (x + 0.5) * dU - MU, v); sx = PX * imgW - 0.5; sy = PY * imgH - 0.5; }
        else { sx = nx / nw - 0.5; sy = ny / nw - 0.5; nx += ix; ny += iy; nw += iw2; }
        if (sx < 0 || sy < 0 || sx >= maxX || sy >= maxY) { raw[ro + x] = 255; continue; }
        const x0 = sx | 0, y0 = sy | 0, fx = sx - x0, fy = sy - y0, i = y0 * iW + x0;
        const a = sg[i], b = sg[i + 1], c = sg[i + iW], d = sg[i + iW + 1];
        const top = a + (b - a) * fx;
        raw[ro + x] = (top + (c + (d - c) * fx - top) * fy + 0.5) | 0;
      }
    }

    const iw = RW + 1, integ = pool('rectIntegI', iw * (RH + 1), Int32Array);
    integ.fill(0, 0, iw);
    for (let y = 0; y < RH; y++) {
      let rs = 0;
      const o1 = (y + 1) * iw, o0 = y * iw, ro = y * RW;
      integ[o1] = 0;
      for (let x = 0; x < RW; x++) { rs += raw[ro + x]; integ[o1 + x + 1] = integ[o0 + x + 1] + rs; }
    }

    const half1 = Math.max(8, Math.round(r * 3.2));
    for (let y = 0; y < RH; y++) {
      const y1a = y - half1 < 0 ? 0 : y - half1, y2a = y + half1 + 1 > RH ? RH : y + half1 + 1;
      const r1a = y1a * iw, r2a = y2a * iw, hha = y2a - y1a;
      const ro = y * RW;
      for (let x = 0; x < RW; x++) {
        const x1a = x - half1 < 0 ? 0 : x - half1, x2a = x + half1 + 1 > RW ? RW : x + half1 + 1;
        const m1 = (integ[r2a + x2a] - integ[r1a + x2a] - integ[r2a + x1a] + integ[r1a + x1a]) / ((x2a - x1a) * hha);
        const bgEst = Math.max(m1, 30);
        const val = (raw[ro + x] * 232) / bgEst;
        norm[ro + x] = val > 255 ? 255 : val;
      }
    }

    const hist = pool('rectHist', 256, Uint32Array);
    hist.fill(0, 0, 256);
    let tot = 0;
    for (let i = 0; i < N; i += 3) { hist[norm[i]]++; tot++; }
    let acc = 0, paper = 232;
    for (let b = 0; b < 256; b++) { acc += hist[b]; if (acc >= tot * 0.7) { paper = Math.max(120, b); break; } }
    return { RW, RH, norm, paper, r, s, H, gWr, gHr, diag: withDiag ? diagnosePhoto(raw, norm, RW, RH, paper) : null };
  }

  function robustLine(vals) {
    const n = vals.length, w = new Float64Array(n).fill(1), res = new Float64Array(n);
    let a = 0, b = 0;
    for (let it = 0; it < 3; it++) {
      let sw = 0, sx = 0, sy = 0, sxx = 0, sxy = 0;
      for (let i = 0; i < n; i++) {
        const wi = w[i]; sw += wi; sx += wi * i; sy += wi * vals[i]; sxx += wi * i * i; sxy += wi * i * vals[i];
      }
      const den = sw * sxx - sx * sx;
      if (Math.abs(den) < 1e-9) { a = sy / (sw || 1); b = 0; }
      else { b = (sw * sxy - sx * sy) / den; a = (sy - b * sx) / sw; }
      for (let i = 0; i < n; i++) res[i] = Math.abs(vals[i] - (a + b * i));
      const lim = Math.max(1, 2.5 * median(res));
      for (let i = 0; i < n; i++) w[i] = res[i] <= lim ? 1 : 0.05;
    }
    return { a, b };
  }

  let cachedKernelR = -1, cachedKernel = null;
  function getKernel(r) {
    const rk = Math.round(r * 10) / 10;
    if (cachedKernel && cachedKernelR === rk) return cachedKernel;
    const R = Math.max(2, Math.ceil(rk * 1.4)), size = 2 * R + 1;
    const rIn = rk * 0.85, rOut1 = rk * 1.08, rOut2 = rk * 1.4;
    const inDx = [], inDy = [], inW = [], outDx = [], outDy = [], outW = [];
    let wInSum = 0, wOutSum = 0;
    for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
      const d = Math.hypot(dx, dy);
      if (d <= rIn) { const w = 1 - 0.35 * (d / Math.max(1, rIn)); inDx.push(dx); inDy.push(dy); inW.push(w); wInSum += w; }
      else if (d >= rOut1 && d <= rOut2) { outDx.push(dx); outDy.push(dy); outW.push(1); wOutSum += 1; }
    }
    const inWf = Float32Array.from(inW, w => (wInSum > 0 ? w / wInSum : 0));
    const outWf = Float32Array.from(outW, w => (wOutSum > 0 ? w / wOutSum : 0));
    cachedKernelR = rk;
    cachedKernel = {
      R, size,
      inDx: Int8Array.from(inDx), inDy: Int8Array.from(inDy), inW: inWf, nIn: inDx.length,
      outDx: Int8Array.from(outDx), outDy: Int8Array.from(outDy), outW: outWf, nOut: outDx.length
    };
    return cachedKernel;
  }

  let SC = 0, SO = 0;
  // Pontuação de bolha com isolamento de borda impressa + tolerância a marcação parcial/em "X"
  function scoreBubble(cx, cy) {
    const { norm: buf, RW: w, RH: h, r, paper } = geo;
    const K = getKernel(r), R = K.R, x0 = Math.round(cx), y0 = Math.round(cy);
    const inDx = K.inDx, inDy = K.inDy, inW = K.inW, nIn = K.nIn;
    const outDx = K.outDx, outDy = K.outDy, outW = K.outW, nOut = K.nOut;
    let innerW = 0, coreW = 0, coreWSum = 0, outerW = 0, innerCount = 0, outerCount = 0, innerWSum = 0, outerWSum = 0;
    let minVal = 255, darkCount = 0, mass = 0, mx = 0, my = 0;
    const inkFloor = paper * 0.12, darkThr = paper * 0.62, coreR2 = (r * 0.62) * (r * 0.62);
    const inside = x0 - R >= 0 && x0 + R < w && y0 - R >= 0 && y0 + R < h;

    if (inside) {
      const base = y0 * w + x0;
      for (let i = 0; i < nIn; i++) {
        const dx = inDx[i], dy = inDy[i], v = buf[base + dy * w + dx], wt = inW[i];
        innerW += v * wt; innerWSum += wt;
        if (dx * dx + dy * dy <= coreR2) { coreW += v * wt; coreWSum += wt; }
        if (v < minVal) minVal = v;
        if (v < darkThr) darkCount++;
        const ink = paper - v;
        if (ink > inkFloor) { mass += ink; mx += ink * dx; my += ink * dy; }
      }
      for (let i = 0; i < nOut; i++) { outerW += buf[base + outDy[i] * w + outDx[i]] * outW[i]; outerWSum += outW[i]; }
      innerCount = nIn; outerCount = nOut;
    } else {
      for (let i = 0; i < nIn; i++) {
        const dx = inDx[i], dy = inDy[i], px = x0 + dx, py = y0 + dy;
        if (px < 0 || px >= w || py < 0 || py >= h) continue;
        const v = buf[py * w + px], wt = inW[i];
        innerW += v * wt; innerWSum += wt; innerCount++;
        if (dx * dx + dy * dy <= coreR2) { coreW += v * wt; coreWSum += wt; }
        if (v < minVal) minVal = v;
        if (v < darkThr) darkCount++;
        const ink = paper - v;
        if (ink > inkFloor) { mass += ink; mx += ink * dx; my += ink * dy; }
      }
      for (let i = 0; i < nOut; i++) {
        const px = x0 + outDx[i], py = y0 + outDy[i];
        if (px < 0 || px >= w || py < 0 || py >= h) continue;
        outerW += buf[py * w + px] * outW[i]; outerWSum += outW[i]; outerCount++;
      }
    }
    if (innerCount === 0) { SC = 0; SO = 0; return; }
    // Renormaliza pelos pesos efetivamente lidos: pixel fora da imagem não vira "escuro".
    if (innerWSum > 0) innerW /= innerWSum;
    if (outerWSum > 0) outerW /= outerWSum;
    const bgVal = outerCount > 0 ? outerW : paper;
    const localPaper = Math.max(bgVal, paper * 0.8);
    const coreAvg = coreWSum > 0 ? coreW / coreWSum : innerW;
    const relDarkness = Math.max(0, (localPaper - innerW) / localPaper);
    const coreDarkness = Math.max(0, (localPaper - coreAvg) / localPaper);
    const fillRatio = darkCount / innerCount;
    const contrast = Math.max(0, (bgVal - innerW) / localPaper);
    const relMin = Math.max(0, (localPaper - minVal) / localPaper);
    const centerDominance = clamp((coreDarkness - contrast * 0.12) * 1.25, 0, 1);

    let sc = 100 * (
      0.28 * clamp(relDarkness * 1.3, 0, 1) +
      0.14 * clamp(coreDarkness * 1.25, 0, 1) +
      0.26 * fillRatio +
      0.18 * clamp(contrast * 1.6, 0, 1) +
      0.14 * clamp(relMin * 0.9, 0, 1)
    );
    SO = mass > 0 ? Math.hypot(mx / mass, my / mass) / r : 0;
    if (SO > 0.52) sc *= (1 - Math.min(0.38, (SO - 0.52) * 0.68));
    if (fillRatio < 0.12 && relDarkness > 0.2625) sc *= 0.88;
    SC = clamp(sc * (0.94 + 0.06 * centerDominance), 0, 100);
  }

  const MG = {
    dx: OPTS.map(() => new Float64Array(45)),
    dy: OPTS.map(() => new Float64Array(45)),
    dyMed: new Float64Array(45),
    nomX: new Float64Array(225),
    nomY: new Float64Array(225),
    tmp5: new Float64Array(5),
    win7: new Float32Array(7)
  };
  function medianWindow7(arr, a, b) {
    const len = b - a, w = MG.win7;
    for (let i = 0; i < len; i++) {
      const v = arr[a + i];
      let j = i - 1;
      while (j >= 0 && w[j] > v) { w[j + 1] = w[j]; j--; }
      w[j + 1] = v;
    }
    return w[len >> 1];
  }

  // Fase vertical global da grade: procura o deslocamento em y (até ±1,5 linhas) que melhor casa os círculos
  // e penaliza círculos fora da grade (linhas -1 e nR devem estar vazias). Corrige grade deslocada de 1 linha.
  function gridPhase(g, nR, part) {
    // part: 0 = todas as linhas, 1 = terço superior (borda -1), 2 = terço inferior (borda nR)
    const pitch = g.RH / (1 + 2 * MV) / (GRID.rows - 1), step = Math.max(2, g.r * 0.5);
    if (nR < 8 || pitch < g.r * 1.6) return 0;
    const t = Math.max(3, Math.floor(nR / 3)), rowsS = [];
    const a = part === 2 ? nR - t : 0, b = part === 1 ? t : nR;
    for (let row = a; row < b; row += (part ? 2 : 4)) rowsS.push(row);
    rowsS.push(b - 1);
    const xs = [0, 1, 2, 3, 4].map(o => (GRID.uCol1[o] + MU) / (1 + 2 * MU) * g.RW);
    const cy0 = row => (row / (GRID.rows - 1) + MV) / (1 + 2 * MV) * g.RH;
    const rm = (row, off) => { let m = 0; const cy = cy0(row) + off; for (let o = 0; o < 5; o++) { const c = ringContrast(g.norm, g.RW, g.RH, xs[o], cy, g.r, false); m += c > -900 ? c : 0; } return m / 5; };
    let best = -1e9, bo = 0, base = 0;
    const lim = pitch * (part ? 0.8 : 1.5);
    for (let off = -lim; off <= lim + 0.01; off += step) {
      let sum = 0;
      for (let i = 0; i < rowsS.length; i++) sum += rm(rowsS[i], off);
      sum /= rowsS.length;
      // Folha física tem sempre 45 linhas: abaixo das questões ativas há bolha impressa, não penalizar.
      const out = part === 1 ? rm(-1, off) : part === 2 ? (nR >= GRID.rows ? rm(nR, off) : 0) : (rm(-1, off) + (nR >= GRID.rows ? rm(nR, off) : 0)) / (nR >= GRID.rows ? 2 : 1);
      const pen = sum - 0.8 * Math.max(0, out) - 0.004 * Math.abs(off);
      if (Math.abs(off) < step / 2) base = pen;
      if (pen > best) { best = pen; bo = off; }
    }
    return best > base + (part ? 12 : 6) ? bo : 0;
  }

  function measureGeometry() {
    const g = geo, r = g.r, nQ = qCount;
    const shiftMax = Math.max(2, Math.round(r * 0.55)), step = shiftMax > 3 ? 2 : 1, fine = 1;
    const rowsC = [Math.min(45, nQ), Math.max(0, nQ - 45)];
    let edge = 0, tot = 0;
    scores.fill(0); concn.fill(0);
    CS.ok = false; CS.dx.fill(0); CS.dy.fill(0);
    let pT = 0, pB = 0;
    { const p0 = gridPhase(g, rowsC[0], 0); pT = p0; pB = p0;
      if (rowsC[0] >= 20) { const t1 = gridPhase(g, rowsC[0], 1), t2 = gridPhase(g, rowsC[0], 2);
        if (p0 === 0 && (t1 !== 0 || t2 !== 0)) {
          const nR0 = rowsC[0], objF = (a, b) => { let sm = 0, n = 0;
            for (let row = 0; row < nR0; row += 3) { let m = 0; const cy = (row / (GRID.rows - 1) + MV) / (1 + 2 * MV) * g.RH + a + (b - a) * row / (nR0 - 1);
              for (let o = 0; o < 5; o++) { const c = ringContrast(g.norm, g.RW, g.RH, (GRID.uCol1[o] + MU) / (1 + 2 * MU) * g.RW, cy, g.r, false); m += c > -900 ? c : 0; } sm += m / 5; n++; }
            return sm / n; };
          const gain = objF(t1, t2) - objF(0, 0);
          if (gain > 5) { pT = t1; pB = t2; } }
      } }
    const phaseAt = row => pT + (pB - pT) * (rowsC[0] > 1 ? Math.min(1, row / (rowsC[0] - 1)) : 0);

    for (let col = 0; col < 2; col++) {
      const nR = rowsC[col];
      if (!nR) continue;
      const uc = col === 0 ? GRID.uCol1 : GRID.uCol2;
      for (let row = 0; row < nR; row++) {
        const v = row / (GRID.rows - 1);
        for (let o = 0; o < 5; o++) {
          const cx = (uc[o] + MU) / (1 + 2 * MU) * g.RW, cy = (v + MV) / (1 + 2 * MV) * g.RH + phaseAt(row);
          MG.nomX[row * 5 + o] = cx; MG.nomY[row * 5 + o] = cy;
          const sc0 = ringContrast(g.norm, g.RW, g.RH, cx, cy, r, false);
          let best = sc0, bx = 0, by = 0;
          for (let rad = step; rad <= shiftMax; rad += step) {
            const prevBest = best;
            const penRad = 0.02 * rad;
            for (let d = -rad; d <= rad; d += step) {
              const pen = penRad + 0.02 * Math.abs(d);
              let sc = ringContrast(g.norm, g.RW, g.RH, cx + d, cy - rad, r, false) - pen;
              if (sc > best) { best = sc; bx = d; by = -rad; }
              sc = ringContrast(g.norm, g.RW, g.RH, cx + d, cy + rad, r, false) - pen;
              if (sc > best) { best = sc; bx = d; by = rad; }
              if (d > -rad && d < rad) {
                sc = ringContrast(g.norm, g.RW, g.RH, cx - rad, cy + d, r, false) - pen;
                if (sc > best) { best = sc; bx = -rad; by = d; }
                sc = ringContrast(g.norm, g.RW, g.RH, cx + rad, cy + d, r, false) - pen;
                if (sc > best) { best = sc; bx = rad; by = d; }
              }
            }
            if (rad === step && sc0 > 38 && best <= sc0 * 1.12) break;
            if (rad > step && best <= prevBest) break;
          }
          if (step > 1 && best > 8) {
            const cbx = bx, cby = by;
            for (let dy = cby - fine; dy <= cby + fine; dy++) for (let dx = cbx - fine; dx <= cbx + fine; dx++) {
              if ((dx === cbx && dy === cby) || Math.abs(dx) > shiftMax || Math.abs(dy) > shiftMax) continue;
              const sc = ringContrast(g.norm, g.RW, g.RH, cx + dx, cy + dy, r, false) - 0.02 * (Math.abs(dx) + Math.abs(dy));
              if (sc > best) { best = sc; bx = dx; by = dy; }
            }
          }
          MG.dx[o][row] = bx; MG.dy[o][row] = by; tot++;
          if (Math.abs(bx) >= shiftMax - 0.5 || Math.abs(by) >= shiftMax - 0.5) edge++;
        }
      }
      for (let row = 0; row < nR; row++) {
        for (let o = 0; o < 5; o++) MG.tmp5[o] = MG.dy[o][row];
        MG.tmp5.sort(); MG.dyMed[row] = MG.tmp5[2];
      }
      const dyView = MG.dyMed.subarray(0, nR);
      const fy = nR >= 4 ? robustLine(dyView) : { a: median(dyView), b: 0 };
      const fx = OPTS.map((_, o) => {
        const view = MG.dx[o].subarray(0, nR);
        return nR >= 4 ? robustLine(view) : { a: median(view), b: 0 };
      });
      if (nR >= 20) {
        const ev = (f, row) => clamp(f.a + f.b * row, -shiftMax, shiftMax), o = col === 0 ? 0 : 4, i0 = col === 0 ? 0 : 1, i1 = col === 0 ? 3 : 2;
        CS.dx[i0] = ev(fx[o], 0); CS.dy[i0] = ev(fy, 0) + pT;
        CS.dx[i1] = ev(fx[o], 44); CS.dy[i1] = ev(fy, 44) + pB;
        CS.ok = true;
      }
      const resX = pool('measureResX', nR, Float32Array), resY = pool('measureResY', nR, Float32Array), sX = pool('measureSX', nR, Float32Array), sY = pool('measureSY', nR, Float32Array);
      for (let row = 0; row < nR; row++) {
        for (let o = 0; o < 5; o++) MG.tmp5[o] = MG.dx[o][row] - (fx[o].a + fx[o].b * row);
        MG.tmp5.sort(); resX[row] = MG.tmp5[2];
        resY[row] = MG.dyMed[row] - (fy.a + fy.b * row);
      }
      if (nR >= 7) {
        const cap = r * 0.15;
        for (let row = 0; row < nR; row++) {
          const a = Math.max(0, row - 3), b = Math.min(nR, row + 4);
          sX[row] = clamp(medianWindow7(resX, a, b), -cap, cap);
          sY[row] = clamp(medianWindow7(resY, a, b), -cap, cap);
        }
      }
      for (let row = 0; row < nR; row++) {
        const q = col * 45 + row;
        for (let o = 0; o < 5; o++) {
          const cx = MG.nomX[row * 5 + o] + clamp(fx[o].a + fx[o].b * row + sX[row], -shiftMax, shiftMax);
          const cy = MG.nomY[row * 5 + o] + clamp(fy.a + fy.b * row + sY[row], -shiftMax, shiftMax);
          scoreBubble(cx, cy);
          scores[q * 5 + o] = SC; concn[q * 5 + o] = SO;
          const u = cx / g.RW * (1 + 2 * MU) - MU, vv = cy / g.RH * (1 + 2 * MV) - MV;
          projInto(g.H, u, vv);
          rcent[(q * 5 + o) * 2] = cx; rcent[(q * 5 + o) * 2 + 1] = cy;
          centers[(q * 5 + o) * 2] = PX * imgW; centers[(q * 5 + o) * 2 + 1] = PY * imgH;
        }
      }
    }
    edgeRatio = tot ? edge / tot : 0;
  }

  const otsuHist = new Float64Array(101);
  function otsu(vals) {
    otsuHist.fill(0);
    for (let i = 0; i < vals.length; i++) otsuHist[Math.round(clamp(vals[i], 0, 100))]++;
    const total = vals.length;
    let sumAll = 0;
    for (let i = 0; i < 101; i++) sumAll += i * otsuHist[i];
    let wB = 0, sumB = 0, max = -1, t = 0;
    for (let i = 0; i < 101; i++) {
      wB += otsuHist[i]; if (!wB) continue;
      const wF = total - wB; if (!wF) break;
      sumB += i * otsuHist[i];
      const between = wB * wF * (sumB / wB - (sumAll - sumB) / wF) ** 2;
      if (between > max) { max = between; t = i; }
    }
    return t;
  }

  // Folha invertida 180°: a grade é simétrica e lê espelhado em silêncio.
  // O cabeçalho/QR fica acima da grade e embaixo só há uma linha de rodapé,
  // então tinta forte na faixa de baixo e pouca na de cima = folha de cabeça
  // para baixo em relação aos cantos. Amostra nas coordenadas dos cantos
  // (independe dos eixos da rede do snap, que às vezes vêm trocados).
  function headerInkInverted() {
    if (!srcGray || !isValidQuad(corners) || cornerLocks.some(Boolean)) return false;
    const H = getHomography(), bands = [[], []], cover = [0, 0];
    for (let side = 0; side < 2; side++) {
      let inside = 0, total = 0;
      for (let r = 0; r < 13; r++) {
        const v = (side === 0 ? -7 + r * 0.5 : 45 + r * 0.5) / 44;
        for (let iu = 0; iu <= 32; iu++) {
          projInto(H, iu / 32, v);
          total++;
          const x = Math.round(PX * imgW), y = Math.round(PY * imgH);
          if (x < 0 || y < 0 || x >= imgW || y >= imgH) continue;
          inside++; bands[side].push(srcGray[y * imgW + x]);
        }
      }
      cover[side] = total ? inside / total : 0;
    }
    if (cover[0] < 0.3 || cover[1] < 0.3 || !bands[0].length || !bands[1].length) return false;
    const all = bands[0].concat(bands[1]).sort((p, q) => p - q);
    const paperV = all[Math.floor(all.length * 0.85)] || 200;
    const ink = b => b.filter(v => v < paperV * 0.62).length / b.length;
    const inkTop = ink(bands[0]), inkBot = ink(bands[1]);
    // Teto: faixa de baixo quase toda escura é sombra/mesa, não cabeçalho.
    return inkBot >= 0.03 && inkBot <= 0.55 && inkBot >= inkTop * 2 && inkBot - inkTop >= 0.025;
  }

  function decideResults(manualMap = {}) {
    const r = decideCore(scores, concn, rowZ, { daySize: DAY_SIZE, qCount, dayOffset, key, calib, masterCapture, manualMap }, otsu);
    autoThr = r.autoThr; curThr = r.curThr;
    return r.results;
  }

  function refineCornersFromGeometry() {
    if (!geo || !CS.ok) return false;
    const us = [0, 1, 1, 0], vs = [0, 0, 1, 1], nc = corners.map(c => ({ ...c }));
    let mxs = 0;
    for (let i = 0; i < 4; i++) {
      if (cornerLocks[i]) continue;
      const dx = CS.dx[i], dy = CS.dy[i];
      mxs = Math.max(mxs, Math.abs(dx), Math.abs(dy));
      const cx = (us[i] + MU) / (1 + 2 * MU) * geo.RW + dx, cy = (vs[i] + MV) / (1 + 2 * MV) * geo.RH + dy;
      projInto(geo.H, cx / geo.RW * (1 + 2 * MU) - MU, cy / geo.RH * (1 + 2 * MV) - MV);
      nc[i].x = clamp(PX, 0.005, 0.995); nc[i].y = clamp(PY, 0.005, 0.995);
    }
    if (mxs < 1.0 || !isValidQuad(nc)) return false;
    corners = nc; invalidateHomography();
    return true;
  }

  function runRefineLoop(onStep, fastLive = false) {
    let changed = false;
    for (let it = 0; it < 3; it++) {
      if (!refineCornersFromGeometry()) break;
      if (onStep) onStep('Refinando alinhamento...');
      const g = rectify(false, fastLive);
      if (!g) break;
      geo = g; measureGeometry(); changed = true;
    }
    return changed;
  }

  // diagnóstico da foto só uma vez, sobre a última retificação (o buffer 'rectRaw' ainda é dela)
  function ensureDiag() {
    if (geo && !geo.diag && POOL.rectRaw) geo.diag = diagnosePhoto(POOL.rectRaw, geo.norm, geo.RW, geo.RH, geo.paper);
  }

  function packOutput(results, elapsedMs, timings, wantNorm) {
    ensureDiag();
    if (!geo) return { ok: false, error: 'Cantos inválidos: ajuste os 4 pontos para formar um retângulo válido.', elapsedMs, timings };
    // A folha retificada (até ~2 MB) só viaja quando o Scanner/download precisa dela.
    const normCopy = wantNorm ? new Uint8Array(geo.norm.subarray(0, geo.RW * geo.RH)) : null;
    const rcentCopy = new Float32Array(rcent);
    const scoresCopy = new Float32Array(scores);
    const centersCopy = new Float32Array(centers);
    const concnCopy = new Float32Array(concn);
    const rowZCopy = new Float32Array(rowZ);
    return {
      ok: true,
      corners,
      geoMeta: { RW: geo.RW, RH: geo.RH, paper: geo.paper, r: geo.r, s: geo.s, H: geo.H, gWr: geo.gWr, gHr: geo.gHr, diag: geo.diag },
      normBuffer: normCopy ? normCopy.buffer : null,
      rcentBuffer: rcentCopy.buffer,
      scoresBuffer: scoresCopy.buffer,
      centersBuffer: centersCopy.buffer,
      concnBuffer: concnCopy.buffer,
      rowZBuffer: rowZCopy.buffer,
      results, edgeRatio, curThr, autoThr, elapsedMs, timings
    };
  }

  return {
    handle(msg, onStep) {
      const t0 = performance.now(), timings = Object.create(null);
      const stage = (name, fn) => {
        const started = performance.now();
        try { return fn(); }
        finally { timings[name] = (timings[name] || 0) + performance.now() - started; }
      };
      const finish = results => packOutput(results, performance.now() - t0, timings, !!msg.wantNorm);

      if (msg.cmd === 'clear') {
        rawBaseGray = null; srcGray = null; geo = null; corners = null;
        imgW = 0; imgH = 0; edgeRatio = 0; curThr = 0; autoThr = 0;
        cornerLocks = [false, false, false, false];
        for (const name of Object.keys(POOL)) delete POOL[name];
        ringTools.clearCache();
        cachedKernelR = -1; cachedKernel = null;
        invalidateHomography();
        rcent.fill(0); scores.fill(0); centers.fill(0); concn.fill(0); rowZ.fill(0);
        return { ok: true };
      }
      if (msg.corners) { corners = msg.corners.map(c => ({ ...c })); invalidateHomography(); }
      if (msg.cornerLocks) cornerLocks = msg.cornerLocks.slice(0, 4);
      if (typeof msg.qCount === 'number') qCount = msg.qCount;
      if (typeof msg.dayOffset === 'number') dayOffset = msg.dayOffset;
      if (typeof msg.key === 'string') key = msg.key;
      if (typeof msg.calib === 'number') calib = msg.calib;
      if (typeof msg.masterCapture === 'boolean') masterCapture = msg.masterCapture;

      if (msg.cmd === 'loadAndRun') {
        imgW = msg.imgW; imgH = msg.imgH;
        if (!msg.rgbaBuffer || msg.rgbaBuffer.byteLength < imgW * imgH * 4) {
          throw new Error('Buffer RGBA inválido ou incompleto.');
        }
        const rgba = new Uint8ClampedArray(msg.rgbaBuffer);
        const fastLive = !!msg.liveFast;
        if (onStep) onStep('Convertendo e suavizando...');
        stage('gray', () => {
          if (fastLive && !msg.enhanceContrastOn) {
            buildFastLiveGray(rgba, imgW, imgH);
          } else {
            cacheBaseGray(rgba, imgW, imgH);
            buildSmoothedFromBase(imgW, imgH, !!msg.enhanceContrastOn);
          }
        });

        let aligned = !!msg.needSnap;
        if (msg.needSnap) {
          if (onStep) onStep('Localizando folha...');
          stage('alignment', () => { if (detectGridCorners()) phaseAlign(); else runSnapFallback(); });
        }
        if (onStep) onStep('Retificando folha...');
        geo = stage('rectification', () => rectify(false, fastLive));
        if (!geo) return finish([]);
        if (onStep) onStep('Localizando bolhas...');
        stage('geometry', () => measureGeometry());
        if (headerInkInverted()) {
          // Cabeçalho embaixo: gira os cantos 180° e relê na orientação certa.
          corners = [corners[2], corners[3], corners[0], corners[1]];
          invalidateHomography();
          geo = stage('rectification', () => rectify(false, fastLive));
          if (!geo) return finish([]);
          stage('geometry', () => measureGeometry());
        }

        if (!msg.needSnap && !msg.skipSnap && edgeRatio > 0.24) {
          if (onStep) onStep('Realinhando grade...');
          stage('alignment', () => { if (detectGridCorners()) phaseAlign(); else runSnapFallback(); });
          geo = stage('rectification', () => rectify(false, fastLive));
          if (!geo) return finish([]);
          stage('geometry', () => measureGeometry());
          aligned = true;
        }
        if (aligned) stage('refinement', () => runRefineLoop(onStep, fastLive));
        if (onStep) onStep('Decidindo respostas...');
        const results = stage('decision', () => decideResults(msg.manual || {}));
        return finish(results);
      }

      if (msg.cmd === 'getNorm') {
        if (!geo || !geo.norm) return { ok: false, code: 'NO_GEO', error: 'Folha ainda não retificada.' };
        const n = new Uint8Array(geo.norm.subarray(0, geo.RW * geo.RH));
        return { ok: true, RW: geo.RW, RH: geo.RH, normBuffer: n.buffer };
      }

      if (msg.cmd === 'loadImage') {
        // Só carrega a imagem (reidratação após falha do worker), sem rodar o pipeline.
        imgW = msg.imgW; imgH = msg.imgH;
        if (!msg.rgbaBuffer || msg.rgbaBuffer.byteLength < imgW * imgH * 4) {
          throw new Error('Buffer RGBA inválido na reidratação.');
        }
        cacheBaseGray(new Uint8ClampedArray(msg.rgbaBuffer), imgW, imgH);
        buildSmoothedFromBase(imgW, imgH, !!msg.enhanceContrastOn);
        invalidateHomography();
        return { ok: true };
      }

      if (msg.cmd === 'toggleContrast') {
        if (!rawBaseGray) return { ok: false, code: 'NO_IMAGE', error: 'Sem imagem carregada.' };
        if (onStep) onStep('Ajustando contraste...');
        stage('gray', () => buildSmoothedFromBase(imgW, imgH, !!msg.enhanceContrastOn));
        geo = stage('rectification', () => rectify(false));
        if (!geo) return finish([]);
        stage('geometry', () => measureGeometry());
        return finish(stage('decision', () => decideResults(msg.manual || {})));
      }

      if (msg.cmd === 'autoAlign') {
        if (!srcGray) return { ok: false, code: 'NO_IMAGE', error: 'Sem imagem carregada.' };
        if (onStep) onStep('Localizando folha...');
        stage('alignment', () => { if (detectGridCorners()) phaseAlign(); else runSnapFallback(); });
        if (onStep) onStep('Retificando folha...');
        geo = stage('rectification', () => rectify(false));
        if (!geo) return finish([]);
        stage('geometry', () => measureGeometry());
        stage('refinement', () => runRefineLoop(onStep));
        return finish(stage('decision', () => decideResults(msg.manual || {})));
      }

      if (msg.cmd === 'runPipeline') {
        if (!srcGray) return { ok: false, code: 'NO_IMAGE', error: 'Sem imagem carregada.' };
        if (typeof msg.magnetCornerIdx === 'number') stage('alignment', () => magnetCorner(msg.magnetCornerIdx));
        if (onStep) onStep('Retificando folha...');
        geo = stage('rectification', () => rectify(false));
        if (!geo) return finish([]);
        if (onStep) onStep('Localizando bolhas...');
        stage('geometry', () => measureGeometry());
        if (msg.withRefine) stage('refinement', () => runRefineLoop(onStep));
        return finish(stage('decision', () => decideResults(msg.manual || {})));
      }
      return { ok: false, code: 'BAD_CMD', error: `Comando desconhecido: ${msg.cmd}` };
    }
  };
}

const core = createOMREngineCore();
let sharedOC = null, sharedOCCtx = null;
self.postMessage({ type: 'ready', version: APP_VERSION });

self.onmessage = e => {
  const msg = e.data;
  let work = msg;
  try {
    if (msg.imageBitmap) {
      try {
        if (typeof OffscreenCanvas === 'undefined') {
          throw new Error('OffscreenCanvas indisponivel neste worker.');
        }
        if (!sharedOC) {
          sharedOC = new OffscreenCanvas(msg.imgW, msg.imgH);
          sharedOCCtx = sharedOC.getContext('2d', { willReadFrequently: true });
        } else if (sharedOC.width !== msg.imgW || sharedOC.height !== msg.imgH) {
          sharedOC.width = msg.imgW;
          sharedOC.height = msg.imgH;
        }
        sharedOCCtx.drawImage(msg.imageBitmap, 0, 0, msg.imgW, msg.imgH);
        const image = sharedOCCtx.getImageData(0, 0, msg.imgW, msg.imgH);
        work = { ...msg, rgbaBuffer: image.data.buffer };
        delete work.imageBitmap;
      } finally {
        try { msg.imageBitmap.close(); } catch (_) {}
      }
    }
    if (work && work.cmd === 'clear' && sharedOC) {
      try { sharedOC.width = 0; sharedOC.height = 0; } catch (_) {}
      sharedOC = null; sharedOCCtx = null;
    }
    const out = core.handle(work, text => self.postMessage({ type: 'progress', seq: msg.seq, text }));
    const transfers = out && out.ok
      ? [out.normBuffer, out.rcentBuffer, out.scoresBuffer, out.centersBuffer, out.concnBuffer, out.rowZBuffer].filter(Boolean)
      : [];
    self.postMessage({ type: 'done', seq: msg.seq, out }, transfers);
  } catch (err) {
    if (msg && (msg.cmd === 'loadAndRun' || msg.cmd === 'loadImage')) {
      try { core.handle({ cmd: 'clear' }); } catch (_) {}
    }
    self.postMessage({ type: 'error', seq: msg.seq, message: err && err.message ? err.message : String(err) });
  }
};
