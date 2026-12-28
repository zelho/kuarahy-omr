# Kuarahy OMR — Robótica & Tecnologia

Leitor e corretor de gabaritos OMR (180 questões, 2 dias), 100% local no navegador:
câmera ao vivo, modo lote, backup/importação, análise psicométrica e PWA offline.
Versão atual: **v6.21.0** (veja o [CHANGELOG](CHANGELOG.md)).

## Como usar

Abra `index.html` no navegador. Câmera exige HTTPS ou localhost — no GitHub Pages
funciona; aberto como arquivo (`file://`), a leitura usa o motor embutido (fallback)
e a câmera pode não abrir, mas foto da galeria funciona.

Publique a pasta inteira, não só o `index.html`:

- `index.html` — app completo (interface + motor OMR embutido/fallback)
- `omr-worker.js` — Web Worker gerado do mesmo motor (leitura em paralelo)
- `sw.js` + `manifest.json` + `icon-192.png`/`icon-512.png` — PWA/offline

## Desenvolvimento

- O motor OMR tem fonte única no `index.html`
  (`createRingContrastTools`, `decideCore`, `createOMREngineCore`).
  Depois de mexer nele ou na versão, regenere o worker:
  `python3 tools/build_worker.py`
- Confira consistência de versão e paridade index × worker:
  `python3 tools/check.py`
- Autoteste no navegador: abra com `#selftest` (worker + paridade com fallback),
  `#selftest-fallback` ou `#lab` (folhas sintéticas com defeitos).
- Ao publicar uma versão nova, suba a versão em todos os lugares:
  `APP_VERSION` e título do `index.html`, `manifest.json`, `CACHE_NAME` do
  `sw.js`, worker regenerado e uma entrada no `CHANGELOG.md`.
  O `tools/check.py` acusa qualquer desencontro.
