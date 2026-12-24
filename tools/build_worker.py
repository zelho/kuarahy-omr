#!/usr/bin/env python3
"""Gera omr-worker.js a partir das MESMAS funções do index.html.

Fonte única do motor: createRingContrastTools, decideCore e
createOMREngineCore vivem no index.html (fallback + worker blob).
Este script extrai as três e monta o worker externo, para o caminho
HTTPS nunca ler com um motor diferente do fallback.

Uso: python3 tools/build_worker.py   (rode a cada mudança no motor/versão)
"""
import pathlib, re, sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
INDEX = ROOT / 'index.html'
WORKER = ROOT / 'omr-worker.js'


def extract(src: str, name: str) -> str:
    start = src.index(f'function {name}(')
    i = src.index('{', start)
    depth = 0
    in_str = None
    esc = False
    line_comment = block_comment = False
    j = i
    while j < len(src):
        c = src[j]
        nxt = src[j + 1] if j + 1 < len(src) else ''
        if line_comment:
            if c == '\n':
                line_comment = False
        elif block_comment:
            if c == '*' and nxt == '/':
                block_comment = False
                j += 1
        elif in_str:
            if esc:
                esc = False
            elif c == '\\':
                esc = True
            elif c == in_str:
                in_str = None
        elif c == '/' and nxt == '/':
            line_comment = True
            j += 1
        elif c == '/' and nxt == '*':
            block_comment = True
            j += 1
        elif c in '"\'`':
            in_str = c
        elif c == '{':
            depth += 1
        elif c == '}':
            depth -= 1
            if depth == 0:
                return src[start:j + 1]
        j += 1
    raise SystemExit(f'função {name} não fechou')


def main() -> None:
    src = INDEX.read_text()
    m = re.search(r"const APP_VERSION = '([\d.]+)'", src)
    if not m:
        raise SystemExit('APP_VERSION não encontrado no index.html')
    version = m.group(1)
    ring = extract(src, 'createRingContrastTools')
    decide = extract(src, 'decideCore')
    engine = extract(src, 'createOMREngineCore')
    worker = f"""/* Kuarahy OMR v{version} — Web Worker dedicado
   GERADO por tools/build_worker.py a partir do index.html. Não edite à mão:
   mude o motor no index.html e rode o script de novo. */
'use strict';
const APP_VERSION = '{version}';

{ring}

{decide}

{engine}

const core = createOMREngineCore();
let sharedOC = null, sharedOCCtx = null;
self.postMessage({{ type: 'ready', version: APP_VERSION }});

self.onmessage = e => {{
  const msg = e.data;
  let work = msg;
  try {{
    if (msg.imageBitmap) {{
      try {{
        if (typeof OffscreenCanvas === 'undefined') {{
          throw new Error('OffscreenCanvas indisponivel neste worker.');
        }}
        if (!sharedOC) {{
          sharedOC = new OffscreenCanvas(msg.imgW, msg.imgH);
          sharedOCCtx = sharedOC.getContext('2d', {{ willReadFrequently: true }});
        }} else if (sharedOC.width !== msg.imgW || sharedOC.height !== msg.imgH) {{
          sharedOC.width = msg.imgW;
          sharedOC.height = msg.imgH;
        }}
        sharedOCCtx.drawImage(msg.imageBitmap, 0, 0, msg.imgW, msg.imgH);
        const image = sharedOCCtx.getImageData(0, 0, msg.imgW, msg.imgH);
        work = {{ ...msg, rgbaBuffer: image.data.buffer }};
        delete work.imageBitmap;
      }} finally {{
        try {{ msg.imageBitmap.close(); }} catch (_) {{}}
      }}
    }}
    if (work && work.cmd === 'clear' && sharedOC) {{
      try {{ sharedOC.width = 0; sharedOC.height = 0; }} catch (_) {{}}
      sharedOC = null; sharedOCCtx = null;
    }}
    const out = core.handle(work, text => self.postMessage({{ type: 'progress', seq: msg.seq, text }}));
    const transfers = out && out.ok
      ? [out.normBuffer, out.rcentBuffer, out.scoresBuffer, out.centersBuffer, out.concnBuffer, out.rowZBuffer].filter(Boolean)
      : [];
    self.postMessage({{ type: 'done', seq: msg.seq, out }}, transfers);
  }} catch (err) {{
    if (msg && (msg.cmd === 'loadAndRun' || msg.cmd === 'loadImage')) {{
      try {{ core.handle({{ cmd: 'clear' }}); }} catch (_) {{}}
    }}
    self.postMessage({{ type: 'error', seq: msg.seq, message: err && err.message ? err.message : String(err) }});
  }}
}};
"""
    WORKER.write_text(worker)
    print(f'omr-worker.js gerado: v{version}, {len(worker)} bytes')


if __name__ == '__main__':
    main()
