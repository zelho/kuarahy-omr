# Changelog — Kuarahy OMR

## v4.9
- Contorno da realidade aumentada muda de cor com transição suave (azul → âmbar → verde).
- Anel de contagem regressiva em volta do botão 📸 enquanto a leitura estabiliza (captura automática).
- **PWA:** instalável na tela inicial (manifest, ícones e service worker com rede primeiro e reserva offline).

## v4.8
- Desenho da AR separado da leitura, com previsão de movimento entre leituras.
- Malha de bolhas em canvas auxiliar (pintada uma vez por leitura).
- Profundidade: sombra sob a folha e bolhas marcadas "levantadas".
- Vídeo reduzido (420 px) e efeitos leves automáticos em aparelho lento.

## v4.7
### Novo
- **Seletor 📷 Foto / ⚡ Ao vivo** na câmera, salvo por aparelho. Foto continua o padrão e não executa código do modo ao vivo.
- **Modo ⚡ Ao vivo:** leitura contínua no worker com vídeo reduzido (560 px). A nota salva vem sempre da leitura completa da foto final.
- **Captura automática** quando a leitura se repete 3 vezes, com a folha alinhada (respeita o botão Auto).
- **Proteções:** aviso e opção de trocar para Foto abaixo de 2 leituras/s; ritmo reduzido com bateria < 20%; leitura ~1/s quando não há folha no quadro.
- **Realidade aumentada renovada:** contorno com cantos em L (pulso ao estabilizar), feixe de varredura com rótulo "Qn", bolhas com brilho verde/vermelho/âmbar, gabarito em ciano pontilhado, placar ao vivo, dica de enquadramento.
- **Efeitos leves automáticos** em aparelho lento ou com pouca bateria (sem brilho).
- **Permissão de câmera:** orientação passo a passo por plataforma (iPhone/Android/computador) e reabertura automática ao liberar.

### Inalterado
- Motor de leitura, correção e psicometria. Autoteste: 90/90.
