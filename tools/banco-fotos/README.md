# Banco de fotos de regressão
Guarde fotos reais de folhas aqui com um `manifest.json`:
[{"arquivo":"folha1.rgba","largura":1000,"altura":1400,"qCount":90,"respostas":"ABCDE..."}]
O arquivo .rgba é RGBA cru (largura*altura*4 bytes), gerável de um PNG com qualquer editor/script.
Rode: node tools/regression.mjs — lê cada folha com o motor do index e compara com as respostas esperadas.

ATENÇÃO PRIVACIDADE: foto tem nome/resposta de aluno. Nunca suba fotos nem manifest.json para o repositório público — o .gitignore já bloqueia; banco é local.
