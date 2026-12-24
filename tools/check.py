#!/usr/bin/env python3
"""Verificação de consistência do Kuarahy OMR (sem dependências).

Confere: versão única (título, APP_VERSION, manifest, cache do SW, worker,
CHANGELOG), paridade do motor index × omr-worker.js, sintaxe JS (node --check
quando houver node) e constantes impossíveis do modo ao vivo.
Uso: python3 tools/check.py   (exit 0 = tudo certo)
"""
import json, pathlib, re, shutil, subprocess, sys, tempfile
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from build_worker import extract

ROOT = pathlib.Path(__file__).resolve().parent.parent
fails = []


def check(name, ok, detail=''):
    print(('OK   ' if ok else 'FALHA') + f' {name}' + (f' — {detail}' if detail and not ok else ''))
    if not ok:
        fails.append(name)


index = (ROOT / 'index.html').read_text()
worker = (ROOT / 'omr-worker.js').read_text()
sw = (ROOT / 'sw.js').read_text()
manifest = json.loads((ROOT / 'manifest.json').read_text())
changelog = (ROOT / 'CHANGELOG.md').read_text()

version = re.search(r"const APP_VERSION = '([\d.]+)'", index).group(1)
check('título com a versão', f'Kuarahy OMR v{version}' in index)
check('manifest com a versão', manifest.get('version') == version, str(manifest.get('version')))
check('cache do SW com a versão', f"kuarahy-omr-v{version}" in sw)
check('worker com a versão', f"APP_VERSION = '{version}'" in worker)
check('CHANGELOG com a versão no topo', changelog.splitlines()[2].startswith(f'## v{version}'),
      changelog.splitlines()[2] if len(changelog.splitlines()) > 2 else '')
check('backup usa APP_VERSION', 'appVersion: APP_VERSION' in index)
check('handshake de versão no bridge', 'workerVersion !== APP_VERSION' in index)

for fn in ('createRingContrastTools', 'decideCore', 'createOMREngineCore'):
    check(f'paridade {fn}', extract(index, fn) == extract(worker, fn),
          'rode python3 tools/build_worker.py')

for bad in ('liveAlignScore >= 296', 'liveAlignScore >= 179', 'LIVE_LOCK_CAPTURE = 3',
            'lockFrac >= 3', 'id="qrClose"'):
    check(f'sem constante morta {bad!r}', bad not in index)

node = shutil.which('node')
if node:
    for f in ('omr-worker.js', 'sw.js'):
        r = subprocess.run([node, '--check', str(ROOT / f)], capture_output=True, text=True)
        check(f'node --check {f}', r.returncode == 0, r.stderr.strip()[:200])
    scripts = re.findall(r'<script>(.*?)</script>', index, re.S)
    with tempfile.NamedTemporaryFile('w', suffix='.js', delete=False) as t:
        t.write('\n'.join(scripts))
        tmp = t.name
    r = subprocess.run([node, '--check', tmp], capture_output=True, text=True)
    check('node --check script do index.html', r.returncode == 0, r.stderr.strip()[:300])
else:
    print('AVISO node não encontrado; sintaxe JS não conferida')

print(f'\n{"TUDO CERTO" if not fails else "FALHAS: " + ", ".join(fails)} (v{version})')
sys.exit(1 if fails else 0)
