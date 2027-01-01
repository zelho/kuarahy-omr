# CHANGELOG

## v6.43.0 - 2027-01-01

- **Rodada 2, ciclo 3 (textos em pt-BR claro)**: botão de foto do aluno dizia "Fotografar Gabarito" — agora **"Fotografar folha"** (inclusive nas mensagens de erro). Câmera com um nome só (**"Abrir Câmera ao Vivo"**). "Salvar Gabarito" virou **"Salvar e corrigir"** (ele já pula para a aba Corrigir). Prova rápida: "sem passar pela **aba** Gabarito". Ajustes da foto sem jargão: **Alinhar folha**, **Ver pontos de leitura** (era "450 Pontos"), **Ver folha tratada** (era "Scanner"), **Recentralizar miras** (era "Resetar"), **Mais contraste**.

## v6.42.0 - 2027-01-01

- **Rodada 2, ciclo 2 (QR da folha impressa)**: nome com **acento** (José, Conceição) saía no QR em byte único inválido e voltava **corrompido** ao fotografar — agora o QR grava em **UTF-8** (folha, gabarito e turma; códigos ASCII não mudam). Folhas já impressas com acento continuam lendo turma/prova/dia/matrícula; só o nome pode vir trocado nelas.
- **QR maior e com teto**: turma/prova muito longas não têm mais tamanho livre no QR (cortam em 40 no código, o texto impresso continua inteiro) e o QR da folha cresceu de **20mm para 26mm** — módulos maiores, leitura mais fácil na foto. Turma longa não gera mais aviso falso de divergência.
- Se algum QR **não couber gerar**, a impressão **avisa quantas folhas sairiam sem QR** e pergunta antes — nunca imprime sem QR em silêncio. Núcleo de leitura intocado; testes sintéticos de laboratório.

## v6.41.0 - 2027-01-01

- **Rodada 2, ciclo 1 (QR da folha + tabela de Notas)**: folha do **Dia 2** lida com o app no Dia 1 era aplicada **em silêncio no dia errado** (misturava as notas) — agora o QR confere turma, prova **e dia**: divergiu, pergunta nomeando a divergência; **cancelar não lê a folha** (antes o cancelamento era engolido e a folha era lida mesmo assim); aceitar troca para o dia do QR antes de ler.
- **Matrícula do QR** agora vale: separa **homônimos** ao salvar (registro guarda a matrícula) e, no **lote**, a identidade da folha manda — folha fora da ordem da lista não cai mais no nome errado.
- **Tabela de Notas duplicava as linhas** a cada atualização (com até 80 alunos ela nunca era limpa antes de redesenhar; busca rápida intercalava renders). Agora limpa sempre e render antigo não intercala no novo. Núcleo de leitura intocado; testes sintéticos de laboratório.

## v6.40.0 - 2027-01-01

- **Ciclo 8 de teste/análise (modo lote)**: se o salvamento de uma folha do lote **falhava** (ex.: gabarito-mestre ativo), o app contava a folha como corrigida, dizia **"salvo"** e **pulava o nome** da lista — a folha se perdia em silêncio. Agora falha ao salvar **não conta, não pula o nome** e avisa "folha NÃO registrada — tire e passe de novo"; folha de revisão sem salvamento também não vira item fantasma na lista de revisão.
- **Apito e vibração do lote**: folha ok apita **agudo e curto** (vibração curta); folha para **revisão** apita **dois tons graves** (vibração longa) — dá para saber o resultado olhando para as folhas, sem olhar a tela. Antes toda folha salva apitava o mesmo som de sucesso, inclusive a que ia para revisão. Respeita o botão de som.
- **Desfazer última** agora tira a folha também da **lista de revisão** do lote (antes o contador e o resumo final continuavam mostrando a folha desfeita). No lote, a aba Notas não recalcula mais a cada folha (recalcula ao abrir a aba ou encerrar o lote), deixando a passagem de folhas mais leve. Núcleo de leitura intocado; testes sintéticos de laboratório.

## v6.39.0 - 2027-01-01

- **Ciclo 7 de teste/análise (dados locais/persistência)**: se o IndexedDB falhava e o localStorage só tinha espaço para a **cópia leve** (sem os alunos), o app mostrava **"Salvo ✓"** mesmo sem guardar aluno nenhum — ao reabrir, as notas tinham sumido. Agora cópia leve sozinha **avisa** ("Não consegui salvar… Exporte um backup (.json) agora"); cópia completa no localStorage salva de verdade e, ao reabrir, **ressincroniza o IndexedDB** (aluno velho não volta por cima, excluído não ressuscita). Fechar a aba com o IndexedDB quebrado não rebaixa mais a última cópia completa para leve.
- **Fila de alunos pendentes corrompida** não quebra mais a abertura do app nem vira aluno lixo que envenena todo salvamento; registro pendente sem id ganha o id da fila e salva. Estado atual corrompido no localStorage cai para a **cópia legada válida** (antes ela era ignorada), e alunos guardados no IndexedDB **carregam mesmo se o estado sumiu**.
- Cópias de **versões antigas** no localStorage são removidas quando a atual está guardada (liberam a cota para a cópia completa), e a **cópia de segurança** poda as antigas antes de gravar a nova — cota cheia de cópias velhas não impede a nova de entrar (continuam 5 no total). Núcleo de leitura intocado; testes sintéticos de laboratório (IndexedDB/localStorage simulados).

## v6.38.0 - 2027-01-01

- **Ciclo 6 de teste/análise (núcleo de leitura: escala/rotação/ruído/orientação)**: a folha **invertida 180°** era lida **espelhada em silêncio** (12/90 no sintético, sem aviso — a grade é simétrica e o alinhamento parecia ótimo), e folha **em pé menor no quadro** ou com **espaço branco sobrando embaixo** era **virada 180° pelo alinhamento automático** e também lida espelhada. Agora, ao carregar a foto, o motor confere a **tinta do cabeçalho** (cabeçalho/QR acima da grade, só rodapé embaixo): cabeçalho embaixo gira os cantos e relê na orientação certa; faixa de baixo quase toda escura (sombra/mesa) não conta como cabeçalho, e margem de cima cortada pela borda da foto não prova inversão. Cantos travados pelo professor continuam respeitados. Robustez conferida no sintético: escala 0,4–2×, rotação até 5°, ruído forte, desfoque, sombra, caneta colorida e marca até cinza 140 leem 90/90; marca muito fraca (cinza 170+, pontinho) segue sinalizada como dúvida — realce de contraste resolve a de 170. Testes sintéticos de laboratório, sem folha/câmera reais.

## v6.37.0 - 2027-01-01

- **Ciclo 5 de teste/análise (PWA/offline)**: ao ativar, o service worker apagava **todos os caches da origem** — no GitHub Pages isso inclui caches de outros projetos do mesmo usuário; agora apaga só os caches `kuarahy-omr-*` antigos. Pedido para **outro site** não é mais interceptado (antes um `index.html` de outro domínio sem internet recebia o HTML do app, e qualquer arquivo externo recebia um 503 inventado). Sem internet, se o worker ou o manifest não estiverem no cache, a resposta é **503 honesto** em vez do HTML do app disfarçado de código (só a navegação cai para o index guardado); o `CHANGELOG.md` passou a ser buscado na rede primeiro, para não ficar velho dentro da mesma versão.
- **Indicador offline**: sem internet aparece um aviso curto — "pode continuar: o app funciona offline e as notas ficam neste aparelho" — e some quando a conexão volta. A faixa de **nova versão** ganhou o botão **Depois** (esconde só nesta abertura; nada atualiza sem o toque em atualizar), o app instalado **procura versão nova ao voltar para ele** (no máximo a cada 30 min) e a checagem não usa mais o cache HTTP do navegador. Núcleo de leitura intocado; testes sintéticos de laboratório (service worker simulado, sem PWA instalado real).

## v6.36.0 - 2027-01-01

- **Ciclo 4 de teste/análise (acessibilidade/teclado)**: os atalhos de teclado não roubam mais o teclado — **Ctrl+A/C/E** voltam a ser do navegador (antes, com uma folha aberta e questão selecionada, viravam resposta manual), **Espaço com foco num botão/aba ativa o botão** (antes capturava a folha com a câmera ao vivo), setas num `<select>` e atalhos atrás de um diálogo aberto também não são mais sequestrados.
- **Diálogos** (QR de gabarito/turma, importar backup, restaurar cópia e projetor do cronômetro): **Esc fecha**, o **Tab fica preso dentro** da janela e o **foco volta para o botão que abriu**; o QR virou diálogo rotulado para leitor de tela e os campos de colar código ganharam rótulo. Esc saindo da tela cheia fecha o projetor junto.
- **Estado ligado/selecionado** agora é anunciado (`aria-pressed`): filtros, modo Foto/Ao vivo, cantos, letra marcada na edição rápida e na revisão, Auto/Luz/Som/Contraste da câmera e questão selecionada. Avisos (toast) vão para uma região fixa que o leitor de tela anuncia; trocar de aba não perde mais o foco.
- Linha do aluno em Notas: nome virou botão de detalhes (sem botão dentro de botão) e o excluir diz **de quem** é a nota. Alvos de toque pequenos subiram para **40px** e o azul primário escureceu um tom para o texto branco passar no contraste. Núcleo de leitura intocado; testes sintéticos de laboratório.

## v6.35.0 - 2027-01-01

- **Ciclo 3 de teste/análise (gabarito/prova B/anulação)**: editar ou **anular questão no gabarito A agora acompanha a prova B** — antes o gabarito B guardado ficava velho e a anulação sumia ao corrigir folhas B (e o contrário editando em B). Anular/editando em qualquer versão também oferece recalcular as folhas já salvas, sempre na numeração original.
- **Gabarito por QR/código**: exportar corrigindo a prova B leva o gabarito **A** (antes levava o B como se fosse A); o código agora informa quais dias têm gabarito definido, então dia não definido na origem não vira "definido" no outro aparelho; importar volta para a prova A e limpa o cache B antigo (a ordem da prova B fica guardada). Código antigo, sem as flags, continua importando. Nº de questões fracionário no código é recusado.
- **Folha-mestre**: gabarito lido e salvo agora conta como **definido** (antes o aviso de "gabarito não definido, usando padrão só de A" continuava mesmo após salvar pela folha-mestre).
- Letra fora de A–E no campo do gabarito **bloqueia o salvamento com aviso** (antes ela sumia em silêncio e deslocava as respostas seguintes); nota máxima limitada a 1000, como no resto do app. Núcleo de leitura intocado; testes sintéticos de laboratório.

## v6.34.0 - 2027-01-01

- **Ciclo 2 de teste/análise (backup/importação/exportação)**: folha **sem nota não vira mais 0,00** no CSV de notas nem na tela (antes `fmt` transformava nota ausente em zero) e as estatísticas do CSV (média/mediana/desvio/maior/menor) contam **só quem tem nota** — antes duas folhas sem nota faziam a média de 8 e 6 sair como 21,50. Resumo do Excel sem nenhuma nota fica vazio, não zero.
- Importar backup **mesclando** não zera mais registro sem detalhe por dia (nota/total guardados são preservados); **substituir** agora normaliza os registros igual à mescla. Backup com nota de dia absurda/negativa, acertos acima das questões ou nota booleana é recusado com mensagem clara; arquivo com BOM (editor do Windows) importa normal.
- Excel: nome com caractere de controle não corrompe mais o .xlsx e fórmula com espaços antes do `=` é neutralizada no CSV/Excel. Núcleo de leitura intocado; testes sintéticos de laboratório.

## v6.33.0 - 2027-01-01

- **Ciclo 1 de teste/análise (bordas de Notas)**: ranking não conta mais folha sem nota como zero (antes entrava no ranking e derrubava a média da turma); duplicata do mesmo aluno+turma+prova vale só a folha mais recente no ranking e na lista de lançamento (antes o lançamento levava duas notas do mesmo aluno para o diário).
- Nota de corte em escala maior que 10 agora vale também em recuperação, acertos que faltam e relatório para a coordenação (antes essas três prendiam o corte em 10 mesmo com nota máxima configurada maior).
- Barra da evolução proporcional à escala em uso (antes média 35 e 70 enchiam a barra igual fora do 0–10). Núcleo de leitura intocado; testes sintéticos de laboratório.

## v6.32.0 - 2026-12-29

- **⚖️ Equilíbrio do gabarito** em Notas: conferência do **gabarito atual salvo neste aparelho**, por dia definido e questões ativas daquele dia — quantas respostas caem em cada letra **A–E** (contagem e %), quantas questões estão **anuladas** (fora da conta das letras), quais letras **nunca aparecem** e **sequências de 4 ou mais respostas iguais** seguidas, com a questão onde cada sequência começa. Mostra também a **prova ativa (A ou B)** de cada dia. Não depende de folhas salvas nem do filtro de turma e é só leitura: **nada é alterado** no gabarito, nas folhas nem nas notas.
- Veredito com limiares ditos na tela: gabarito equilibrado fica perto de **20% por letra**; **desequilibrado** é letra acima de **35%** com 10 ou mais questões válidas, letra ausente com 15 ou mais válidas ou sequência de **5+**; **atenção** é letra acima de 30%, letra ausente ou sequência de 4. Prova curta (menos de 10 válidas) mostra só a contagem, sem julgar. Dia **sem gabarito definido nunca entra** na conta (o padrão guardado não vira gabarito). Enviar/copiar gera o texto para WhatsApp com **só o gabarito em números, sem nome de aluno**. Núcleo de leitura intocado; nenhum dado novo é guardado.

## v6.31.0 - 2026-12-29

- **🧭 Discriminação das questões — índice D** em Notas: resumo direto de quais questões separam quem sabe de quem não sabe. Para cada questão ativa, o **D** compara o % de acerto dos **27% de maiores notas** com o dos **27% de menores notas**, com grupos formados por dia e por **turma+prova** (sem misturar gabaritos). Mostra quantas questões discriminam **bem (D de 0,30 ou mais)**, quantas são **fracas (entre 0 e 0,30)** e quantas são **negativas (D abaixo de 0)** — estas pedem **conferir o gabarito ou a questão** — e lista as **10 piores primeiro**, com dia, gabarito, habilidade/tema (se cadastrado), % de acerto geral e o D. Respeita o **filtro de turma** e é só leitura: **nada é alterado** nas folhas, nas notas nem no gabarito.
- Precisa de pelo menos **6 folhas válidas no dia** (grupos de pelo menos 2): abaixo disso o app avisa **amostra insuficiente** e não inventa índice; com menos de 20 folhas válidas avisa **amostra pequena**. Empate de nota no corte não expande o grupo — entre notas iguais vale a ordem das folhas salvas, sempre do mesmo jeito. Questão **anulada fica fora**, branco e dupla contam como não acerto, folha **sem nota nunca vira zero** (fica fora dos grupos e é avisada) e folha aguardando revisão é sinalizada. Enviar/copiar gera o texto para WhatsApp com **só questões e números, sem nome de aluno**. Núcleo de leitura intocado; nenhum dado novo é guardado.

## v6.30.0 - 2026-12-29

- **🗓️ Dia 1 × Dia 2 — comparação entre os dias** em Notas: compara o **% de acerto** de cada dia (acertos ÷ questões ativas), justo mesmo se os dias tiverem quantidades ou notas máximas diferentes, com média de cada dia em barra. Quem tem os dois dias entra na comparação aluno a aluno — **subiu/caiu** é variar 5 pontos percentuais ou mais, no meio é **estável** — com as maiores altas e quedas. Respeita o **filtro de turma** e é só leitura: **nada é alterado** nas folhas nem nas notas.
- Dia **não corrigido nunca vira zero**: fica fora da média daquele dia e é contado à parte (só Dia 1 / só Dia 2 / sem detalhe), e folha aguardando revisão é sinalizada. Enviar/copiar gera o texto para WhatsApp com as maiores altas/quedas com nome — **confira o destinatário**. Núcleo de leitura intocado; nenhum dado novo é guardado.

## v6.29.0 - 2026-12-28

- **📊 Faixas de nota — distribuição da turma** em Notas: quantas notas caem em cada faixa da escala (abaixo de 40%, 40–60%, 60–80%, 80–90% e 90% ou mais), com barra por faixa, média, mediana, quartis Q1/Q3, menor/maior nota, faixa mais cheia e quantos estão acima/abaixo da **nota de corte da recuperação**. Respeita o **filtro de turma** e é só leitura: **nada é alterado** nas folhas nem nas notas.
- Folha **sem nota nunca vira zero** — fica fora da distribuição e é avisada; folha aguardando revisão é sinalizada. A escala acompanha a nota máxima configurada (não fica presa em 10) e nota acima da escala cai na faixa de cima. Enviar/copiar gera o texto para WhatsApp com **só os números da turma, sem nome de aluno**. Núcleo de leitura intocado; nenhum dado novo é guardado.

## v6.28.0 - 2026-12-28

- **⚪ Brancos e duplas por aluno** em Notas: comportamento de prova de cada folha salva — quantas questões ficaram **em branco** e quantas tiveram **dupla marcação** nas questões ativas dos dias corrigidos, com resumo da turma (% de brancos e de duplas), ordenado de quem mais deixou branco/dupla para quem menos deixou. Respeita o **filtro de turma** e é só leitura: **nada é alterado** nas folhas nem nas notas.
- Sinaliza **muitos brancos** (3 ou mais e pelo menos 20% das questões — pode ser tempo, chute evitado ou conteúdo) e **muitas duplas** (3 ou mais — rasura ou troca de resposta). Questão **anulada não entra na conta** (branco nela não custa ponto), folha aguardando revisão é sinalizada e folha sem detalhe por dia fica fora, avisada. Enviar/copiar gera o texto para WhatsApp com as questões em branco/dupla de cada aluno (até 20) — leva os nomes, então **confira o destinatário**. Núcleo de leitura intocado; nenhum dado novo é guardado.

## v6.27.0 - 2026-12-28

- **✅ Conferência final antes de lançar** em Notas (logo antes de Exportar e imprimir): diagnóstico das folhas salvas antes de lançar notas ou exportar, com veredito no topo — **pronto para lançar** ou quantos **pontos para conferir**. Respeita o **filtro de turma** e é só leitura: **nada é alterado** nas folhas nem nas notas.
- Pontos conferidos, cada um com contagem e nomes (até 10 + "e mais N"): folhas **aguardando revisão**; **possíveis duplicatas** (mesmo aluno, turma e prova corrigido mais de uma vez — mostra quantas e qual vale, a **mais recente**, com nota e data; lançar/exportar leva todas, então apague as antigas se foi recorreção); folhas **sem nota** (nota ausente nunca vira zero); e, havendo **lista da turma ativa**, quem está na lista **sem folha** na prova atual e folha com **nome fora da lista** (possível erro de digitação, comparado sem acento/caixa). Sem lista aplicável (ou filtro em outra turma), essa parte é omitida e o app avisa.
- Botões de enviar/copiar geram o texto da conferência para WhatsApp — leva os nomes, então **confira o destinatário**. Correção de colisão: o botão **Copiar quem falta** (lista da turma) e o **Copiar lista** (acertos que faltam) dividiam a mesma ação interna e um sobrescrevia o outro; agora cada um copia a sua lista. Núcleo de leitura intocado; nenhum dado novo é guardado.

## v6.26.0 - 2026-12-28

- **Estabilização** (pedido do professor: testar recursos, folhas impressas e funções antes de continuar a maratona). Auditoria estrutural nova nos testes: todo botão `data-act` tem ação ligada, sem ID duplicado e toda referência de elemento existe.
- **Folha imprimível e folhas com nome agora usam a geometria exata do modelo próprio**: a grade antiga de bolhas coladas não seguia as posições que o leitor espera e tendia a alinhar/ler mal, principalmente em prova curta; o QR também sai no tamanho certo (20mm) em vez de empurrar a grade. Botões e QR continuam os mesmos.
- **Plano de retomada separa por turma+prova**: antes misturava provas com gabaritos diferentes na mesma % de erro e exibia o gabarito da primeira folha. Agora cada prova tem seu bloco, da mais recente para a mais antiga, na tela e no texto.
- **Nota ausente não vira zero**: evolução e importação de backup ignoram registro sem nota em vez de contar 0 na média.
- **Simulação de anulação recalcula os dois dias** a partir das respostas+gabarito da folha, sem misturar nota gravada de critério antigo.
- **Nota de corte acompanha a escala**: se a nota máxima da prova não é 10, o corte pode ir até a escala em uso em recuperação/evolução/simulação/acertos.
- Cabeçalho da folha própria trunca nome/turma/prova longos com reticências em vez de invadir as letras A–E. Núcleo de leitura intocado.

## v6.25.0 - 2026-12-28

- **🎯 Quantos acertos faltam para o corte** em Notas: para cada aluno abaixo da **nota de corte da recuperação**, quantos **acertos a mais** (erro/branco/dupla virando acerto nos dias já corrigidos) seriam necessários para atingir o corte — do mais perto para o mais longe, com resumo de quantos estão a 1, 2 ou 3 acertos e a nota que resultaria. Respeita o **filtro de turma**.
- A conta usa a **mesma fórmula do app** por dia (nota do dia = acertos/questões ativas × nota máxima; final = média dos dias, ou ponderada pelas questões quando as escalas diferem), incluindo a **melhor distribuição entre Dia 1 e Dia 2** quando os dois já foram corrigidos. Quem nem acertando tudo o que errou atinge o corte aparece sinalizado; folha sem detalhe por dia não é estimada. É só referência: **nada é alterado** nas folhas nem nas notas. Enviar/copiar leva nome e nota (confira o destinatário). Núcleo de leitura intocado; nenhum dado novo é guardado.

## v6.24.0 - 2026-12-28

- **🧪 Simular anulação de questão** em Notas: escolha **Dia 1 ou 2** e o **número da questão no dia** e toque em **Simular** para ver a prévia do que aconteceria se ela fosse anulada — **sem alterar gabarito, folhas nem notas salvas**. Respeita o **filtro de turma** e usa a **nota de corte da recuperação**.
- A simulação usa a **mesma fórmula do app**: questão anulada (`*`) dá **ponto para todos** e o total de questões do dia não muda — quem já acertou fica igual; quem errou, deixou em branco ou marcou dupla ganha 1 acerto (nota do dia e nota final recalculadas como no app, inclusive com os dois dias). Mostra folhas na simulação, **média atual → média simulada**, quantos sobem/ficam iguais/descem, maior ganho/perda, quantos **cruzam o corte** para cima/baixo, gabarito atual e **habilidade/tema** da questão.
- Avisos claros sem simular: questão **já anulada**, fora das questões ativas do dia, **gabarito do dia não definido** ou nenhuma folha com aquele dia; folha em revisão é sinalizada. Para anular de verdade, troque a letra por `*` na aba **🔑 Gabarito** e salve (o app pergunta se recalcula as folhas). Enviar/copiar leva **só os números, sem nome de aluno**. Núcleo de leitura intocado; nenhum dado novo é guardado.

## v6.23.0 - 2026-12-28

- **🧭 Plano de retomada** em Notas: as **10 questões que mais merecem retomada em aula**, da maior para a menor **% de erro entre quem marcou uma alternativa (A–E)**, respeitando o filtro de turma. Cada linha mostra questão, dia, % de erro (erradas/marcadas), gabarito, a **alternativa errada mais marcada** (a confusão mais comum da turma), brancos/duplas quando houver e a **habilidade/tema** cadastrada para a questão.
- Critério explicado na tela: **branco e dupla não contam como erro de conteúdo** (aparecem à parte), **questão anulada fica fora**, e só entra questão com pelo menos **3 respostas marcadas** (ou todas as folhas em que estava ativa, se forem menos de 3) e com algum erro. Empate na %: mais erros primeiro, depois a questão menor. Com menos de 5 folhas, o aviso de **amostra pequena** aparece.
- Botões de enviar/copiar geram texto pronto para WhatsApp com **só questões e temas, sem nome de aluno**; sem folha salva ou sem questão errada, o app avisa e não envia nada. Núcleo de leitura intocado; nenhum dado novo é guardado.

## v6.22.0 - 2026-12-28

- **📈 Evolução da turma entre provas** em Notas: compara as médias de cada prova da mesma turma na ordem em que foram corrigidas (barra, média, variação ▲/▼ vs prova anterior, % acima da nota de corte da recuperação) e mostra a tabela aluno × prova com a tendência de cada um (▲ subiu, ● estável, ▼ caiu; limiar de 0,5 entre a primeira e a última prova).
- Recorreção da mesma prova para o mesmo aluno conta uma vez só, valendo a mais recente — nem a média nem a tendência dobram. Aluno com uma prova só aparece sem tendência, sem inventar comparação.
- Botões de enviar/copiar levam **só os números da turma, sem nome de aluno** (mesmo cuidado do relatório para a coordenação). Núcleo de leitura intocado; nenhum dado novo é guardado.

## v6.21.0 - 2026-12-28

- **Modelo próprio de folha do Kuarahy** (pedido do professor: gerar modelos próprios como alternativa ao modelo pré-estabelecido, pensando em eficiência, economia de espaço e melhor correção) em Início → 🖨️ Folha para imprimir. O modelo atual continua funcionando igual; o próprio é só mais uma opção.
- As bolhas são desenhadas **na geometria exata que o leitor espera** (mesmas posições relativas e 45 linhas do modelo atual), com letras **A–E no topo de cada bloco**, números ao lado de cada linha, cabeçalho compacto com QR, pouca tinta (só o contorno das bolhas) e o **vão do meio aproveitado como rascunho**. Questões fora da prova saem clarinhas, só para manter a mira da leitura.
- Dois formatos: **Conforto** (1 folha por página, bolha maior) e **Econômico frente e verso** (Dia 1 na frente, Dia 2 no verso — metade do papel numa prova de 2 dias). Os dois têm versão **com nome da turma** (uma folha por aluno, QR próprio). Um formato 2 folhas estreitas por página foi testado e descartado: a leitura sintética ficou instável nessa proporção.
- QR do modelo próprio leva um marcador no fim (`K2`) sem deslocar os campos antigos: app antigo lê turma/prova/dia/questões/aluno do mesmo jeito, e folha antiga continua lida no app novo. Núcleo de leitura intocado.

## v6.20.0 - 2026-12-28

- **Folhas com nome da turma** em Início → 🖨️ Folha para imprimir: o botão **👥 Folhas com nome da turma** imprime **uma folha por aluno** da lista da turma ativa (ordem da lista, uma página cada), já com **nome e matrícula** (quando cadastrada) e um **QR próprio por aluno**.
- Ao fotografar a folha, o QR preenche **turma, prova, nº de questões e o nome do aluno** — sem digitar nome folha a folha. O formato novo só acrescenta campos no fim do QR: folha nova em versão antiga do app continua identificando turma/prova, e folha antiga continua sendo lida normalmente. Sem lista salva, o app avisa e não imprime nada. Núcleo de leitura intocado.

## v6.19.0 - 2026-12-28

- **Organização das abas e da primeira tela** (pedido do professor: a primeira aba estava poluída): agora são **4 abas** — **🏠 Início, 📷 Corrigir, 🔑 Gabarito, 📊 Notas** — logo abaixo de um cabeçalho compacto, sem precisar rolar para achar a navegação.
- **Início limpo**: "O que você quer fazer?", ordem de uso (1 turma/prova → 2 gabarito → 3 corrigir), turma/prova, atalhos grandes para Corrigir/Gabarito/Notas e o resumo da turma. Prova rápida, turmas/lista de alunos, folha para imprimir, cronômetro e aparência/acessibilidade viraram **seções recolhidas** (toque para abrir) — nada foi removido.
- **Corrigir** mostra só o essencial (Dia 1/Dia 2 + câmera); ajustes da foto e sensibilidade ficam recolhidos em "🛠️ Ajustes da foto". O seletor Dia 1/Dia 2 só aparece em Corrigir e Gabarito, onde ele é usado.
- **Gabarito**: o gabarito do dia continua aberto; áreas, habilidades e prova B (opcionais) ficam recolhidos.
- **Notas**: notas da turma primeiro (resumo, filtro, tabela e fila de revisão); exportar/imprimir, backup, ranking, recuperação, chamada, coordenação e análises ficam recolhidos em seções nomeadas. "Apagar tudo" saiu da fila de exportações e foi para Backup e segurança, com aviso. Núcleo de leitura intocado; nenhum dado muda de lugar no aparelho.

## v6.18.0 - 2026-12-28

- **Espelhos da turma em lote (PDF)** em Notas & Análise: o botão **🖨️ Espelhos da turma (PDF)** imprime o espelho de respostas de todos os alunos de uma vez, **um por página**, em ordem alfabética e respeitando o filtro de turma — pronto para salvar como PDF e entregar/recortar para a turma sem abrir aluno por aluno.
- Cada espelho traz nome, turma/prova, nota, acertos, Dia 1/Dia 2 (dia não corrigido continua "não corrigido", nunca zero) e a grade compacta marcada/gabarito com ✅ acerto, ❌ erro, ⚪ branco, ⚠️ dupla e anulada. Folha aguardando revisão entra sinalizada e o app avisa quantas são antes de imprimir. Núcleo de leitura intocado.

## v6.17.0 - 2026-12-28

- **Revisão guiada da folha salva** em Notas & Análise: toque em **🔎 Revisar folha** (folha pendente) ou **Revisar/corrigir respostas** para abrir o painel com o motivo da pendência, os pontos de atenção (duplas e brancos em laranja, dupla primeiro) e a grade de questões do dia.
- Toque numa questão e diga o que está marcado na folha de papel (**A–E, Branco ou Dupla**): a resposta é corrigida, a **nota recalcula na hora**, a questão ganha ✏️ de edição manual (histórico guardado na folha) e o próximo ponto de atenção abre sozinho. **✓ Concluir revisão** pede confirmação com a nota e o que ainda restar, tira o ⚠️ e já abre a **próxima folha pendente** da fila.
- A folha salva não guarda a foto, então a conferência é na folha de papel — o painel mostra a resposta lida e o gabarito de cada questão. Núcleo de leitura intocado.

## v6.16.0 - 2026-12-28

- **Relatório para a coordenação — resumo por turma** em Notas & Análise: todas as turmas e provas salvas de uma vez (sem usar o filtro), com alunos, média, mediana, maior/menor nota, quantos ficaram acima do corte (usa a nota de corte da recuperação), revisão pendente e folhas sem nota — ordenado da maior média para a menor, com o geral no fim.
- **Enviar/Copiar relatório** gera texto pronto para WhatsApp/e-mail e **Coordenação (.csv)** baixa uma linha por turma/prova com proteção contra fórmula. Os dois levam **só os números da turma, sem nome de aluno**. Folha sem nota nunca vira zero. Núcleo de leitura intocado.

## v6.15.0 - 2026-12-28

- **Modo prova rápida** no topo do app: nome da prova (opcional), nº de questões (prontos 5/10/15/20/30 ou livre de 1 a 90), nota máxima (padrão 10) e **gabarito colado** em qualquer formato (`ABCDE`, `A B C`, `1-A 2-B`...; `*` = anulada). O contador ao vivo mostra "X de N respostas" e avisa se faltar, sobrar ou houver letra inválida (F–Z nunca some em silêncio).
- **Começar prova rápida** pede confirmação resumindo nome/questões/nota/gabarito e só então aplica no **Dia 1** (nome, questões, nota máxima e gabarito), indo direto para a aba Corrigir. Folhas salvas não são apagadas — recalcular notas antigas segue a pergunta de sempre; Dia 2 e a ordem da prova B não mudam (com a prova B do Dia 1 ativa, o modo rápido pede para voltar à prova A antes). Núcleo de leitura intocado.

## v6.14.0 - 2026-12-28

- **Chamada pela folha — presença e falta** em Notas & Análise: quem já tem folha corrigida nesta turma e prova entra como **presente**; quem está na lista da turma ativa e ainda não tem folha entra como **falta** (toque no nome para corrigir a folha dele). Nome é comparado sem acento/caixa, e folha com nome **fora da lista** aparece separada para conferir a digitação — nunca some. É a chamada pela entrega da folha, não substitui a chamada oficial.
- **Enviar/Copiar chamada** gera texto pronto para WhatsApp/coordenação (faltas numeradas, fora-da-lista e revisão sinalizados) e **Chamada (.csv)** baixa Aluno;Matrícula;Situação com proteção contra fórmula. Núcleo de leitura intocado.

## v6.13.0 - 2026-12-28

- **Cronômetro de prova com modo projetor**: tempos prontos (10 min a 2 h) ou tempo livre em minutos, **Iniciar/Pausar/Continuar**, **＋ 5 min** sem parar a contagem, **Zerar** e **Projetor (tela cheia)** com relógio gigante, nome da prova/turma e barra de progresso para mostrar na sala. Avisa aos **5 minutos** restantes e apita (com o som ligado) e vibra no fim; nos últimos 5 min fica amarelo e no último minuto, vermelho.
- O cronômetro fica salvo neste aparelho: se a página recarregar no meio da prova, ele retoma de onde estava (ou mostra "tempo esgotado" se o prazo passou com a página fechada). Núcleo de leitura intocado.

## v6.12.0 - 2026-12-28

- **Acessibilidade no topo do app**: botão **A Fonte** alterna fonte normal → grande → maior → normal (escala a tela toda) e botão **◐ Contraste** liga/desliga o **alto contraste** (texto, bordas e foco mais fortes, nos temas claro e escuro). A escolha fica salva neste aparelho e volta ao reabrir; preferência inválida volta ao padrão sem quebrar a tela.
- Núcleo de leitura intocado.

## v6.11.0 - 2026-12-28

- **Diagnóstico da foto completo e acionável** (robustez de leitura, equipe): quando a foto está ruim, o aviso lista **todos** os problemas de uma vez — desfocada, escura e/ou muito reflexo — e diz o que fazer em cada caso (segurar firme e esperar focar, aumentar a luz/lanterna sem sombra, inclinar o celular p/ tirar o brilho). Antes só o primeiro problema aparecia.
- Mesmos limiares de qualidade de sempre: foto boa continua boa e foto ruim continua pedindo conferência (lote e folha-mestre iguais); só a mensagem melhora. Núcleo de leitura intocado.

## v6.10.0 - 2026-12-28

- **Prova B (questões embaralhadas)** na aba Gabarito: cadastre a ordem da prova B do dia (número da questão original em cada posição da B, ex.: `3, 1, 2`), confira o **gabarito B gerado** a partir do gabarito A, copie se quiser e alterne **Corrigir prova B / Voltar p/ prova A** com confirmação. O HUD da câmera e o título do gabarito mostram a prova ativa.
- Folhas da prova B são guardadas na **numeração original** (com a ordem usada registrada na folha), então análise de itens, habilidades, ranking e recuperação juntam prova A e B na mesma numeração. Folhas já salvas nunca mudam ao alternar A/B, e editar o gabarito B não recalcula folhas salvas.
- Ordem inválida (faltando, repetida ou fora do dia) é recusada com a questão apontada, nunca corrigida em silêncio. Salvo no aparelho e no backup, por dia.
- Núcleo de leitura intocado.

## v6.9.0 - 2026-12-28

- **Habilidades / temas por questão** (opcional, aba Gabarito): cadastre uma por linha no formato `Nome: 1, 3, 5-8` (aceita código BNCC no nome, lista e faixa, numeração global 1–180). Em Notas & Análise, **Desempenho por habilidade/tema** ordena da mais fraca para a mais forte (acerto médio ponderado, questão mais difícil, selo revisar/atenção/ok); a habilidade também aparece no cartão de cada questão da análise.
- A habilidade sai no Excel (coluna na Análise de itens + aba **Habilidades** quando cadastrada) e nos CSV. Questão anulada não entra na média da habilidade; linha inválida é ignorada, nunca inventada. Salvo no aparelho e no backup, como as áreas.
- Núcleo de leitura intocado.

## v6.8.0 - 2026-12-28

- **Alerta de gabarito suspeito** na Análise psicométrica: quando os melhores alunos (27% superiores) marcam outra alternativa mais que o gabarito (pelo menos 40% deles, grupo com 4+ alunos), a questão ganha alerta crítico "Possível gabarito errado — confira antes de lançar as notas" e um aviso no topo da análise lista as questões suspeitas (ou confirma que nenhuma foi encontrada). O alerta também sai no Excel/CSV da análise. Questão anulada nunca é suspeita.
- Núcleo de leitura intocado.

## v6.7.0 - 2026-12-28

- **Recuperação / segunda chamada** em Notas & Análise: lista quem ficou abaixo da nota de corte (ajustável, padrão 7,0), da menor para a maior nota, respeitando o filtro de turma; **Enviar lista**/**Copiar lista** gera texto pronto para WhatsApp/coordenação, com folha em revisão sinalizada. Aluno sem nota nunca entra como zero.
- Núcleo de leitura intocado.

## v6.6.0 - 2026-12-28

- Lista de lançamento de notas em Notas & Análise: **Copiar p/ lançamento** copia aluno, turma e nota (vírgula decimal, 2 casas) em ordem alfabética, pronta para colar em planilha ou no lançamento do sistema da escola; **Lançamento (.csv)** baixa o mesmo em CSV limpo (Aluno;Turma;Nota, com proteção contra fórmula). Respeita o filtro de turma e avisa se alguma folha em revisão entrou na lista.
- Núcleo de leitura intocado.

## v6.5.0 - 2026-12-28

- Cópias de segurança automáticas neste aparelho, em Notas & Análise: ficam as últimas 5 versões dos dados, guardadas só no aparelho (IndexedDB, sem nuvem nem servidor) — automática a cada ~15 min de uso com dados, ou na hora com **Guardar cópia agora**.
- Restaurar com prévia: antes de aplicar, compara a cópia com os dados de agora (alunos, turmas, turma/prova e gabarito) e guarda uma cópia dos dados atuais; dá para mesclar os alunos ou substituir tudo. Cada cópia também pode ser baixada como .json ou excluída.
- Exportar tudo (.json) continua sendo a cópia fora do aparelho. Núcleo de leitura intocado.

## v6.4.0 - 2026-12-28

- Ranking da turma na aba Notas & Análise: ordenado por nota média, empate divide a mesma posição (1º, 1º, 3º), medalha nos três primeiros, respeita o filtro de turma e mostra os 10 primeiros na tela.
- Enviar/copiar ranking completo em texto pronto para WhatsApp (posição, nome, nota, acertos, média da turma; folha em revisão sinalizada).
- Resultado do aluno compartilhável: no detalhe de cada aluno, **Enviar resultado** (compartilhar do aparelho) ou **Copiar resultado** gera texto com nota, acertos, Dia 1/Dia 2 (dia sem correção aparece como "não corrigido", nunca zero), áreas, questões erradas (marcada × gabarito), em branco, dupla marcação e anuladas. Espelho em PDF continua ao lado.
- Copiar com reserva para navegadores sem área de transferência moderna; cancelar o compartilhar não copia por cima.
- Núcleo de leitura intocado.

## v6.3.0 - 2026-12-28

- Exportação Excel (.xlsx) profissional, gerada 100% no aparelho (sem biblioteca nem servidor): abas Notas, Respostas (Q1–Q180), Análise de itens (P, D, r_pbis, distratores, alertas) e Resumo, com números de verdade (ordenáveis/filtráveis), cabeçalho destacado, primeira linha congelada e filtro automático. Botão principal na aba Notas & Análise; CSV continua disponível.
- Núcleo de leitura intocado.

## v6.2.0 - 2026-12-24

- Design e animações: abas fixas com vidro fosco e salto suave ao trocar, painéis e cartões subindo em cascata, botões com toque elástico, toast e modal com entrada animada, cartão de atenção pulsante, chips de alunos surgindo, foco visível e campos com brilho ao focar.
- Organização: cartões com respiro e cantos consistentes, hierarquia visual reforçada; tudo respeita reduzir movimento do aparelho.

## v6.1.1 - 2026-12-24

- Revisão da equipe: cartão da turma mostra progresso de entregas nesta prova e data de atualização; selo Ativa e botão Usar nesta correção.
- QR de turma só é gerado se for legível (código até 1800 caracteres); turma grande vai por código/arquivo, com aviso de privacidade do QR.

## v6.1.0 - 2026-12-24

- **Minhas turmas**: cadastro de turmas salvo no aparelho (cartões com turma ativa, usar/enviar/arquivo/excluir); usar uma turma carrega a lista em quem falta.
- **Importar lista por vários meios**: colar (numerada, WhatsApp, planilha nome;matrícula ou matrícula;nome, com cabeçalho), colar da área de transferência e arquivo .txt/.csv/.json, sempre com prévia e confirmação.
- **Conectar celulares**: enviar turma por QR/código KTURMA1 ou arquivo .json (WhatsApp/e-mail/Drive) e receber fotografando o QR, colando o código ou importando o arquivo. Só a lista vai, sem notas.
- Correção: turma/prova/lista agora são restauradas ao reabrir o app (antes não voltavam do armazenamento).

## v6.0.4 - 2026-12-24

- UX do Caramelo (mapa de calor): legenda cor+símbolo+texto, percentual
  sempre com número de alunos (erros/total), aviso de amostra pequena e
  anuladas fora da conta de dificuldade.

## v6.0.3 - 2026-12-24

- UX do Caramelo (espelho do aluno): dia sem correção aparece como
  "não corrigido" (nunca zero) e rodapé com prova, data e versão.

## v6.0.2 - 2026-12-24

- Salvaguardas do Lobo Vermelho: QR de outra turma/prova pede confirmação
  antes de configurar (nunca troca em silêncio) e banco de fotos de
  regressão é local/privado, com .gitignore bloqueando fotos e manifest
  no repositório público.

## v6.0.1 - 2026-12-24

- UX do Caramelo (alunos por turma): prévia com confirmação ao importar
  lista (contagem e duplicados), progresso entregues/total e botão
  Copiar quem falta. Importar nunca apaga notas corrigidas.

## v6.0.0 - 2026-12-24

- Alunos por turma: cole a lista (um por linha ou CSV), o app mostra quem
  falta corrigir nesta turma/prova e tocar no nome já preenche a folha.
- Folha imprimível com QR (turma/prova/dia/nº de questões): ao fotografar,
  o QR é lido (BarcodeDetector, quando o navegador suporta) e configura
  turma, prova e questões sozinho.
- Modelos de prova: 10/20/30/45/90 questões num toque.
- Espelho do aluno imprimível/PDF e mapa de calor das questões mais erradas.
- Folha invertida 180°: leitura ruim com alinhamento difícil dispara
  virada automática e releitura.
- Banco de fotos de regressão em tools/banco-fotos (+ tools/regression.mjs).
- Prova curta de 10: segue em investigação (70% no lab com ruído; 10/10
  limpa nos testes locais) — sem mexer em limiar sem foto real.

## v5.4.3 - 2026-12-24

- Correção de overflow no celular (relato com captura do aparelho):
  campo Prova, fileira de botões das Notas e rodapé não saem mais da
  tela — min-width:0 nos grids, botões quebram em fileiras e
  overflow-x contido.
- Tela de carregamento animada: logo pulsante, nome do app e barra de
  progresso ao abrir, saindo com fade; respeita reduzir movimento.

## v5.4.2 - 2026-12-24

- Spec de design do Caramelo (quick wins): selo ⚠️ na aba Gabarito
  enquanto algum dia estiver sem gabarito definido, e chip do gabarito
  no HUD da câmera tocável, levando direto à aba Gabarito. Estado nunca
  só por cor: selo e chip carregam ícone + texto.

## v5.4.1 - 2026-12-24

- Revisão do Lobo Vermelho: casamento de aluno ao salvar agora é
  nome + turma + prova; homônimo de outra turma/prova não funde nem
  sobrescreve registro, e registro antigo sem turma não casa com folha
  nova de turma definida.

## v5.4.0 - 2026-12-24

- Design profissional: tema claro/escuro com preferência salva, cores com
  significado (verde acerto, vermelho erro, âmbar atenção, azul informação),
  painel inicial com cartões (alunos, média, revisão pendente, gabarito) e
  estados vazios orientando o próximo passo.
- Turma e prova atuais: campos persistidos, carimbados em cada folha salva,
  filtro por turma nas notas e contexto no painel/relatório.
- Fila de revisão: filtro único das folhas salvas pelo lote com dúvida,
  com contador no painel e na aba Notas.
- Relatório imprimível (PDF pelo navegador): lista ordenada por nome com
  turma, notas por dia, acertos, média e marca de revisão pendente.
- Backup/importação preservam turma/prova do registro (sanitizados).

## v5.3.3 - 2026-12-24

- Segundo resumo do Lobo Vermelho aplicado: girar o aparelho agora atualiza o
  aspecto do viewport/overlay no resize do vídeo (anéis não deslocam), e
  questão travada não é definitiva — 3 leituras confiantes contrárias
  destravam e revotam, em vez de erro sistemático travar errado para sempre.

## v5.3.2 - 2026-12-24

- Revisão do Lobo Vermelho aplicada: anel azul do gabarito agora aparece
  também em questão travada em branco/dupla (antes só em letra errada, contra
  o prometido); voto ponderado mais cauteloso — margem para valer 2 subiu de
  25 para 35, branco só vale 2 bem abaixo do limiar e prova curta (≤10) não
  usa peso 2, para não travar errado rápido demais.

## v5.3.1 - 2026-12-24

- Revisão do Caramelo aplicada: estado explícito "gabarito não definido"
  (chip âmbar no HUD + aviso nas abas Corrigir e Gabarito) até o primeiro
  salvamento — padrão todo "A" não parece mais gabarito legítimo; texto do
  aviso honesto sobre salvar ao sair da aba; mudança só de nº de questões/
  nota máxima também conta como não salvo; chip do HUD âmbar quando há
  gabarito pendente e mais curto; partículas limitadas às mais recentes e
  efeitos desligados em eco/aparelho pequeno e com prefers-reduced-motion;
  legenda "azul = gabarito" no placar do AR.

## v5.3.0 - 2026-12-24

- **Câmera:** pede 2560×1440 (com quedas para 1080p/720p), `resizeMode: none`,
  foco/exposição/balanço de branco contínuos com ponto de interesse no centro,
  toque para focar agora move o ponto de interesse de verdade, refoco
  automático quando a imagem fica borrada por alguns instantes e resolução
  real da câmera no chip do HUD.
- **AR:** grade fantasma com o centro das 450 bolhas, números das questões a
  cada 5 linhas projetados na folha, anel de progresso (%) no canto e
  suavização do deslocamento das bolhas (menos tremida do overlay).

## v5.2.0 - 2026-12-24

- **Gabarito visível e sem armadilha:** chip no HUD da câmera mostra o gabarito
  salvo em uso (ex.: "Gabarito D1: EEEEEEEEEE… (90)") e um aviso na aba de
  leitura aparece quando há gabarito digitado não salvo/incompleto, dizendo
  qual gabarito anterior continua valendo — era assim que um gabarito "E"
  digitado sem salvar parecia ser lido como "A" (padrão antigo).
- **AR do ao vivo:** anel azul pulsante com ✓ na alternativa do gabarito
  quando a marca travada está errada/branca/dupla (mostra onde era a certa),
  letras A–E projetadas acima das duas colunas, partículas e ✓/✗ ao travar,
  linha de varredura enquanto procura a folha. Efeitos desligam sozinhos em
  aparelho lento (drawSlow), como o brilho já fazia.
- **Precisão/velocidade do ao vivo:** voto ponderado por margem (leitura com
  margem larga vale 2 e trava em 2 quadros bons; margem estreita continua
  exigindo repetição), quadro de leitura maior (640/900 px; 520/640 no modo
  reduzido) e intervalos entre leituras menores.

## v5.1.1 - 2026-12-24

- Correção do autoteste/laboratório: removidas as barras de cabeçalho que a
  v5.1.0 desenhou na folha sintética — elas confundiam a detecção automática
  de cantos (autoteste ao vivo no GitHub Pages caiu para 69/90; sem as barras,
  a mesma simulação volta a 90/90). Nenhuma mudança no motor de leitura de
  folha real.

## v5.1.0 - 2026-12-24

Correções da avaliação completa (motor, dados e UX). Nenhum limiar fino de leitura
foi alterado sem validação: as mudanças de motor são paridade, prova curta e borda.

- **Paridade do motor (P0):** `omr-worker.js` regenerado da mesma fonte do
  `index.html` (`tools/build_worker.py`) — em HTTPS lia com motor v5.0.4
  (sem `gridPhase`, MU e limiares diferentes do fallback). Handshake de versão
  no `ready`: worker de outra versão é recusado e o app usa o motor embutido,
  avisando na tela. Versão única v5.1.0 em título, `APP_VERSION`, manifest,
  cache do service worker, backup e changelog (`tools/check.py` confere).
- **Service worker:** código (index/worker/manifest) com rede primeiro, para
  nunca casar index novo com worker velho em cache; `CHANGELOG.md` virou asset
  opcional (falha nele não derruba o offline).
- **Persistência:** aluno salvo/excluído grava no IndexedDB na hora (sem
  debounce), com fila pendente síncrona reaplicada no próximo boot se a aba
  fechar no meio, indicador "Salvando…/Salvo ✓" e aviso claro se falhar.
  Duas abas abertas agora se avisam (BroadcastChannel + evento `storage`).
- **Importação segura:** limite de 20 MB antes de ler, validação estrita
  (gabarito 90/180 A–E/*, ids únicos, `days`/respostas/notas conferidos),
  mesclagem só por id (homônimo vira aluno separado, nunca sobrescreve em
  silêncio), diálogo próprio Mesclar/Substituir/Cancelar, backup automático
  dos dados atuais antes de importar e relatório final
  (importados/homônimos/ignorados).
- **Motor e lote:** `gridPhase` não penaliza mais a linha abaixo das questões
  ativas em prova curta (a folha física tem sempre 45 linhas); lote salva
  folha com dúvida/dupla como registro ⚠️ revisão (sem perder a leitura nem
  reescanear), dupla fora das questões ativas não manda mais para revisão,
  trava "folha já lida" só libera quando a folha sai do enquadramento ou a assinatura muda (nunca por relógio, para não recapturar a mesma folha como próximo aluno) e folha quase em branco captura.
  Constantes impossíveis do ao vivo corrigidas para a escala real
  (alinhamento 72/45 de 100, captura com 92% travadas, delays progressivos).
- **Robustez:** `scoreBubble` renormaliza os pesos na borda da imagem;
  timeout de quadro ao vivo de 5 s (descarta o quadro, não congela a câmera);
  autoteste não destrói mais a folha aberta, pré-aquecimento não contamina a
  sessão, laboratório ganhou prova curta (30/10) e paridade
  worker × fallback no caso base.
- **UX/acessibilidade:** questões e linhas de aluno acessíveis por teclado
  (Enter/Espaço, `role=button`), abas com `tablist`/`aria-selected`, rótulos
  nos campos e botões de ícone, alvos de toque de 44 px, botão "Instalar app"
  quando o navegador oferece, CSV com proteção de fórmula em toda célula de
  texto livre, backup só marcado após disparar o download e IDs duplicados
  do modal QR corrigidos. Ícones otimizados (534 KB → 233 KB, mesmo visual).
- Validação local (2026-12-24): `tools/check.py` verde (versão única, paridade
  index × worker, sintaxe JS) e `tools/test.mjs` 14/14 — motor sintético
  90/90, prova curta 30/30 e 10/10, worker externo simulado com marcas
  idênticas ao fallback, importação (válido/inválidos/homônimo/legado).
  Revisão independente do diff encontrou e foram corrigidos: job pendurado no
  handshake, recaptura da mesma folha no lote, corrida no flush, backup legado
  zerando nota na mescla, folha em branco sem strict, setas nas abas, desfazer
  duplicando id e pré-aquecimento apagando folha aberta.
  Ainda falta validar com folha/câmera reais e em hospedagem HTTPS
  (`#selftest`, `#lab`, offline e atualização do PWA).

## v4.9.1 - 2026-12-01

- PWA: atualização só quando o professor toca em "Atualizar" (removido `skipWaiting()` da instalação; recarga só após o pedido, com confirmação se houver folha aberta).
- Service worker: páginas com rede primeiro (cache só offline); demais arquivos cache primeiro; nome do cache versionado (`kuarahy-omr-v4.9.1`) — mudar a cada versão.
- Arquivos alterados: `sw.js`, bloco de registro do service worker em `index.html`.
- Validação: `node --check` e `#selftest` (worker e fallback) 90/90. Fluxo de atualização não testado em hospedagem real.

## v4.9 - 2026-12-01

- Corrigido o caminho `createImageBitmap` no modo Ao vivo:
  - quadro solicitado já reduzido para `pw × ph` com `resizeQuality: "low"`;
  - fallback para `createImageBitmap(video)` quando o navegador não aceita opções;
  - bitmap fechado com `finally` no worker;
  - bitmap fechado no handler principal quando `run()` falha;
  - `runLocal` converte `imageBitmap` em pixels ou rejeita com `NO_PIXELS`, sem enviar bitmap vazio ao motor.
- Funções alteradas: `liveReadTick`, `OMRWorkerBridge` (`workerSource`, `runLocal`).
- Validação:
  - `node --check`: passou.
  - `#selftest`: 90/90 no modo worker.
  - `#selftest-fallback`: 90/90 no modo fallback.
- Benchmark comparativo do processamento completo (5 folhas, 450 questões):
  - worker: 526,1 ms antes → 515,4 ms depois (-10,7 ms; redução aproximada de 2,0%);
  - fallback: 558,0 ms antes → 528,9 ms depois (-29,1 ms; redução aproximada de 5,2%);
  - estes números não medem câmera real nem `createImageBitmap(video)`; o ganho específico do Ao vivo permanece estimado até teste com aparelho e folha reais.

## v4.9 - 2026-12-01

- Implementado backup e importação completos:
  - botão "Exportar tudo (.json)" com metadados de formato e versão;
  - botão "Importar (.json)" com validação de objeto raiz, versão, gabarito e registros;
  - escolha antes da importação entre substituir todos os dados ou mesclar registros;
  - mesclagem atualiza registro por ID ou nome e preserva registros não encontrados;
  - primeira gravação de aluno solicita persistência durável via `navigator.storage.persist()`;
  - rótulos atualizados na área de notas e análise.
- Funções alteradas: `requestPersistentStorage`, `saveStudent`, `exportJSON`, `validateBackup`, `normalizeBackupRecord`, `mergeBackupRecords`, `importJSON`, `recomputeAllRecordTotals`.
- Validação:
  - `node --check`: passou.
  - `#selftest`: 90/90 no modo worker.
  - `#selftest-fallback`: 90/90 no modo fallback.
- Medição: item não é otimização de velocidade; antes/depois não se aplica.

## v4.9 - 2026-12-01

- Implementado pré-aquecimento sintético 2.9:
  - substitui folha branca por folha sintética de 90 questões;
  - usa inclinação, alinhamento e pontuação do mesmo gerador do `#selftest`;
  - executa somente no primeiro idle após abertura normal;
  - descarrega o resultado sintético e mantém a sessão limpa.
- Função alterada: bloco `warm` no boot.
- Validação:
  - `node --check`: passou.
  - `#selftest`: 90/90 no modo worker.
  - `#selftest-fallback`: 90/90 no modo fallback.
- Medição: ganho estimado no tempo até a primeira leitura real; medir com `performance.now()` em aparelho real.

## v4.9 - 2026-12-01

- Implementado orçamento de quadro 2.10:
  - `drawLiveAR` mede o tempo de desenho em `LIVE.drawMs`;
  - após três desenhos acima de 8 ms, desativa `shadowBlur` e cantos arredondados;
  - após 20 desenhos rápidos, restaura os efeitos;
  - `omrLiveStats()` informa tempo de desenho e estado dos efeitos.
- Funções alteradas: `drawLiveAR`, `window.omrLiveStats`, objeto `LIVE`.
- Validação:
  - `node --check`: passou.
  - `#selftest`: 90/90 no modo worker.
  - `#selftest-fallback`: 90/90 no modo fallback.
- Medição: ganho estimado sem quadro de câmera real.

## v4.9 - 2026-12-01

- Implementada etapa de fluidez 3.1:
  - modo em movimento redesenha a até 60 fps;
  - modo calmo reduz para aproximadamente 30 fps;
  - marcação de conteúdo estático como sujo para futuras pré-renderizações;
  - orçamento de efeitos continua ativando modo reduzido acima de 8 ms.
- Funções alteradas: `liveReadKick`, `liveApply`, objeto `LIVE`.
- Validação:
  - `node --check`: passou.
  - `#selftest`: 90/90 no modo worker.
  - `#selftest-fallback`: 90/90 no modo fallback.
- Medição: ganho estimado sem câmera real; medir via `desenhoLiveMs`.

## v4.9 - 2026-12-01

- Implementada interpolação/fade das bolhas pendentes 3.2:
  - bolhas pendentes iniciam transparentes e atingem opacidade suave em 260 ms;
  - bolhas travadas mantêm pop independente da taxa de leitura;
  - mudança de marcação registra horário em `LIVE.born`.
- Funções alteradas: `drawLiveAR`, `liveApply`.
- Validação:
  - `node --check`: passou.
  - `#selftest`: 90/90 no modo worker.
  - `#selftest-fallback`: 90/90 no modo fallback.
- Medição: ganho visual estimado, não medido em folha/câmera real.

## v4.9 - 2026-12-01

- Implementada resposta imediata ao toque 3.3:
  - `pointerdown` aplica feedback visual imediato;
  - classes são removidas em `pointerup/pointercancel`;
  - ações do clique são adiadas em `requestAnimationFrame` + `setTimeout`;
  - `touch-action: manipulation` aplicado aos controles principais.
- Funções alteradas: listener `pointerdown`, listener `click`, CSS dos controles.
- Validação:
  - `node --check`: passou.
  - `#selftest`: 90/90 no modo worker.
  - `#selftest-fallback`: 90/90 no modo fallback.
- Medição: responder visualmente abaixo de 100 ms depende do aparelho; processamento pesado não roda no `pointerdown`.

## v4.9 - 2026-12-01

- Implementados estados vazios/carregamento 3.4:
  - tabela com muitos alunos mostra skeleton inicial;
  - histórico é renderizado em lotes de 40 registros;
  - detalhes de questões são renderizados em lotes de 50;
  - filtro vazio mantém mensagem direta sem bloquear.
- Funções alteradas: `renderHistoryTable`, `renderDetails`.
- Validação:
  - `node --check`: passou.
  - `#selftest`: 90/90 no modo worker.
  - `#selftest-fallback`: 90/90 no modo fallback.
- Medição: ganho estimado em listas com centenas de alunos.

## v4.9 - 2026-12-01

- Implementadas transições 3.5:
  - entrada das abas em 150 ms;
  - cartões com transição curta sem bloquear interação;
  - `prefers-reduced-motion` desativa animações e transições.
- Funções alteradas: CSS da interface; nenhuma lógica de leitura alterada.
- Validação:
  - `node --check`: passou.
  - `#selftest`: 90/90 no modo worker.
  - `#selftest-fallback`: 90/90 no modo fallback.
- Medição: não aplicável.

## v4.9 - 2026-12-01

- Implementada revisão rápida 3.6:
  - lupa da região da questão sobre as opções A–E;
  - teclado aceita A–E e `-` para branco;
  - deslize no grid de questões avança para próxima dúvida;
  - atalhos existentes de próxima dúvida e edição manual mantidos.
- Funções alteradas: `renderDoubtMagnifier`, `renderQuickEditor`, listeners de teclado e gesto.
- Validação:
  - `node --check`: passou.
  - `#selftest`: 90/90 no modo worker.
  - `#selftest-fallback`: 90/90 no modo fallback.
- Medição: ganho visual/interação estimado; não medido em campo.

## v4.9 - 2026-12-01

- Implementada PWA 3.8:
  - `manifest.json` com nome, cor e modo standalone;
  - `sw.js` versionado com cache offline e limpeza de versões antigas;
  - atualização ativa via banner "Nova versão disponível";
  - toque no banner envia `SKIP_WAITING` e recarrega;
  - worker continua em Blob nesta etapa por compatibilidade; separação física fica pendente.
- Funções alteradas: registro do service worker e banner PWA no HTML.
- Validação:
  - `node --check`: passou.
  - `#selftest`: 90/90 no modo worker.
  - `#selftest-fallback`: 90/90 no modo fallback.
- Pendência explícita: migrar o worker completo para `omr-worker.js` próprio sem `toString()`.

## v4.9 - 2026-12-01

- Implementado modo lote 3.7 por toque e ordem da lista:
  - lista de nomes/matrículas informada na inicialização;
  - captura por toque existente continua responsável pela foto;
  - folha confiável salva automaticamente;
  - dúvidas, duplas ou foto ruim vão para fila de revisão;
  - contador mostra corrigidas e pendências;
  - resumo final informa corrigidas, revisão e média;
  - botão desfaz a última folha corrigida.
- Funções alteradas: `toggleBatchMode`, `processBatchPhoto`, `undoLastBatch`, `updateBatchUI`, `saveStudent`, `liveCapture`, `loadImageSource`.
- Validação:
  - `node --check`: passou.
  - `#selftest`: 90/90 no modo worker.
  - `#selftest-fallback`: 90/90 no modo fallback.
- Medição: ganho estimado em fluxo real; medir folhas corrigidas por minuto com a turma.

## v4.9 - 2026-12-01

- Implementada pré-alocação/reutilização de buffers na parte 2.1:
  - histogramas e máscaras temporárias agora usam o pool existente;
  - buffers de alinhamento/refino e medição são reutilizados;
  - buffers acumuladores temporários (`Hv`, `Sm`) são limpos antes de cada uso;
  - kernels cacheados continuam usando arrays próprios para evitar dados stale.
- Funções alteradas: `createOMREngineCore`, em especial `findEdgeDirections`, `refineVec`, `getKernel` e `measureGeometry`.
- Validação:
  - `node --check`: passou.
  - `#selftest`: 90/90 no modo worker.
  - `#selftest-fallback`: 90/90 no modo fallback.
  - benchmark final: 450/450 no worker e 450/450 no fallback.
- Benchmark comparativo (5 folhas):
  - worker: 419,8 ms antes → 377,0 ms depois (-42,8 ms; redução aproximada de 10,2%);
  - fallback: 510,8 ms antes → 432,2 ms depois (-78,6 ms; redução aproximada de 15,4%);
  - as medições refletem o ambiente headless atual; câmera real e aparelho físico ainda não foram testados.

  ## v4.9 - 2026-12-01

  - Implementada otimização 2.2 no modo Ao vivo:
    - questões já travadas deixam de receber novos votos;
    - a quantidade de questões pendentes é registrada em `LIVE.pending`;
    - `omrLiveStats()` passa a informar `pendentesAgora`;
    - leitura estável reduz o ritmo entre 250 ms e 1400 ms conforme o percentual travado;
    - dados continuam indo ao worker pelo mesmo pipeline completo; ganho real depende do teste com câmera.
  - Funções alteradas: `liveVote`, `liveApply`, `liveReadTick`, `omrLiveStats`.
  - Validação:
    - `node --check`: passou.
    - `#selftest`: 90/90 no modo worker.
    - `#selftest-fallback`: 90/90 no modo fallback.
  - Medição: ganho estimado, não medido sem câmera; use `omrLiveStats()` em folha real.

  ## v4.9 - 2026-12-01

  - Implementado rastreio de cantos 2.3 no modo Ao vivo:
    - quadro anterior é reutilizado como palpite entre leituras;
    - cantos são travados durante rastreamento para evitar nova busca completa;
    - busca completa ocorre a cada 8 quadros ou quando `edgeRatio` ultrapassa 0,45;
    - contadores `LIVE.frames` e `LIVE.fullSearch` controlam o ciclo.
  - Funções alteradas: `liveReadTick`, `liveReadStop`, `LIVE`.
  - Validação:
    - `node --check`: passou.
    - `#selftest`: 90/90 no modo worker.
    - `#selftest-fallback`: 90/90 no modo fallback.
  - Medição: ganho estimado, não medido sem câmera; validar tempo por leitura com `omrLiveStats()`.

  ## v4.9 - 2026-12-01

  - Implementado ritmo adaptativo 2.4 no modo Ao vivo:
    - atraso calculado como tempo-alvo menos tempo gasto na leitura;
    - mínimo de 40 ms aplicado fora da folha parada;
    - bateria abaixo de 20% mantém intervalo mínimo de 1200 ms;
    - folhas 100% travadas deixam de iniciar novas leituras até haver movimento/nova folha.
  - Funções alteradas: `liveReadTick`.
  - Validação:
    - `node --check`: passou.
    - `#selftest`: 90/90 no modo worker.
    - `#selftest-fallback`: 90/90 no modo fallback.
  - Medição: ganho estimado, não medido sem câmera; validar `leiturasPorSegundo` e `msMedioPorLeitura` com `omrLiveStats()`.

  ## v4.9 - 2026-12-01

  - Implementada etapa 2.5 no modo Ao vivo:
    - usa `HTMLVideoElement.requestVideoFrameCallback()` quando disponível;
    - cancelamento seguro ao sair do modo ao vivo;
    - intervalo mínimo preservado pelo controle de `LIVE.nextFrame`;
    - fallback continua usando `setTimeout(liveReadTick, delay)`.
  - Funções alteradas: `liveScheduleFrame`, `liveReadKick`, `liveReadTick`, `liveReadStop`.
  - Validação:
    - `node --check`: passou.
    - `#selftest`: 90/90 no modo worker.
    - `#selftest-fallback`: 90/90 no modo fallback.
  - Medição: ganho estimado, não medido sem navegador/câmera real.

  ## v4.9 - 2026-12-01

  - Implementada resolução adaptativa 2.6:
    - leitura final começa em até 2200 px / 4,5 MP;
    - após duas leituras acima de 1500 ms, reduz para 1700 px / 2,8 MP;
    - após três leituras rápidas abaixo de 900 ms, volta ao modo alto;
    - modo Ao vivo usa 640 px em aparelho lento e 900 px no padrão;
    - `omrLiveStats()` informa `resolucaoAdaptativa`.
  - Funções alteradas: `adaptFinalResolution`, `loadImageSource`, `liveReadTick`, `omrLiveStats`.
  - Validação:
    - `node --check`: passou.
    - `#selftest`: 90/90 no modo worker.
    - `#selftest-fallback`: 90/90 no modo fallback.
  - Medição: ganho estimado; dispositivo/aparelho lento real ainda não medido.

  ## v4.9 - 2026-12-01

  - Implementado salvamento incremental 2.7 no IndexedDB:
    - banco atualizado para versão 2 com objeto `students`;
    - novos/alterados/alunos excluídos são gravados individualmente;
    - estado principal guarda configurações sem repetir a lista inteira de alunos;
    - backups antigos são migrados automaticamente na próxima carga;
    - importação, limpeza e exclusão marcam somente registros afetados.
  - Funções alteradas: `idbOpen`, `idbGetStudents`, `idbPutStudent`, `idbDeleteStudent`, `loadState`, `flushPersist`, `saveStudent`, ações `clearHistory/delRec/importJSON`.
  - Validação:
    - `node --check`: passou.
    - `#selftest`: 90/90 no modo worker.
    - `#selftest-fallback`: 90/90 no modo fallback.
  - Medição: ganho estimado em turmas grandes; comparar flushPersist com IndexedDB real em centenas de alunos.

  ## v4.9 - 2026-12-01

  - Implementada fila da galeria 2.8:
    - entrada da galeria aceita seleção múltipla;
    - fotos são processadas sequencialmente pelo worker;
    - próxima foto é decodificada em segundo plano com `createImageBitmap`;
    - contador informa folha atual e total da fila;
    - resumo final informa quantas folhas foram processadas.
  - Funções alteradas: `decodeImageFile`, `handleSingleImageFile`, `processGalleryQueue`, `handleImageFile`.
  - Validação:
    - `node --check`: passou.
    - `#selftest`: 90/90 no modo worker.
    - `#selftest-fallback`: 90/90 no modo fallback.
  - Medição: ganho estimado em lote; medir tempo por folha com `omrBenchmark()`.

## v4.9 - 2026-12-01

- Implementado aviso de folha duplicada antes de salvar:
  - detecta outro registro do mesmo dia com o mesmo nome/número;
  - detecta respostas idênticas em outro registro do mesmo dia;
  - pergunta explicitamente antes de confirmar o salvamento;
  - preserva o salvamento normal de revisão do próprio registro.
- Função alterada: `saveStudent`.
- Validação:
  - `node --check`: passou.
  - `#selftest`: 90/90 no modo worker.
  - `#selftest-fallback`: 90/90 no modo fallback.
- Medição: item não é otimização de velocidade; antes/depois não se aplica.
