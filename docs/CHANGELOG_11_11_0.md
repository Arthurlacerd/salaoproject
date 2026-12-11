# Salão.gestão 11.11.0 — Fase 1, bloco B7: tabelas no tablet e cortes de layout

**Tipo:** MINOR. Bloco B7 da auditoria UX/UI da Fase 1 (achados **R1** "tabelas largas escondem Valor e ações no tablet"
e **R2** "cortes de layout desencontrados").  
**Base:** 11.10.7 (`main`, `3224739`). **Banco:** IndexedDB nativo 1, schema 2 — sem migration, store ou índice novo.  
**Formato `.salaobackup`:** v1, sem mudança. **Dados, `js/data`, service worker, regras de negócio, pagamento e
agendamento:** sem mudança.

## O problema

**R1.** Entre 761 e 1099 px (tablet, já com o trilho lateral) as seis tabelas da auditoria eram tabelas de desktop
espremidas: margens de 24 px, nenhuma quebra de linha, largura de 784 a 1256 px num contêiner de 635 a 973 px. Em
**42 de 60 combinações** (6 tabelas × 5 larguras × 2 temas) o Valor ou as ações ficavam fora da área visível, sem
nenhum sinal de que a tabela rolava (Clientes em 768 px: Total recebido e Agendar escondidos; Integridade: as correções
só aparecem 614 px à direita).

**R2.** Os modos não tinham os mesmos cortes. O menu passava a trilho de tablet em 700 px, mas a composição de celular
(título empilhado, grades e formulários em uma coluna, letra do menu de celular, Configurações) ia até 760 px; a regra
de tablet de `style8.css` valia de 761 a **1100** px (somando-se ao desktop em 1100) e a da Agenda de 700 a 1099 px;
despesas tinha um corte próprio em 700 px. Resultado: uma faixa híbrida em 700–760 px e cortes de 1 px desencontrados
em 699/700, 760/761 e 1099/1100.

## O que mudou

### R2 — três cortes: celular até 699 px, tablet 700–1099 px, desktop a partir de 1100 px

Cada `@media` foi lido e classificado pela finalidade (não houve troca global):

| Regra | Antes | Depois | Por quê |
|---|---|---|---|
| `style8.css` composição de celular (container, KPIs, grades, filtros, cabeçalho, perfil, campos 46 px, calendário, restauração) | `max-width: 760px` | `max-width: 699px` | é modo de tela; 700–760 px já é tablet |
| `style8.css` tabelas responsivas em cartões | `max-width: 760px` | **igual** (bloco próprio) | exceção consciente: Fase 0 (C1) |
| `style8.css` regra de tablet (semana em 4 colunas, KPIs em 2, grades em 1, filtros em 3) | `761–1100px` | `700–1099px` | é modo de tela; somava-se ao desktop em 1100 px |
| `style8.css` "Agenda em tablets" | `700–1099px` | unida à regra acima | duplicada |
| `style.css` 8 blocos de celular (topo, login, relatórios, menu, container, marca, calendário, atendimentos) | `max-width: 760px` | `max-width: 699px` | modo de tela |
| `style.css` formulário de despesas | `max-width: 700px` | `max-width: 699px` | 700 px já é tablet |
| `style.css` `.table-wrap table { min-width: 560px }` | dentro do bloco de 760 px | bloco próprio, **760 px** | é das tabelas (Fase 0) |
| `ds11.css` Configurações no celular | `max-width: 760px` | `max-width: 699px` | modo de tela |
| `ds11.css` seção 16 (cartões, C1) | `max-width: 760px` | **igual** | Fase 0 |
| demais cortes (1500, 1040, 960, 850, 720, 560, 480, 429, 420, 380, 360/359 px) | — | **iguais** | são de componente, não de modo |

O resultado em 700–760 px é a composição de tablet que já valia em 768 px. **As tabelas continuam em cartões até
760 px**, exatamente como na Fase 0, e passam a tabela em 761 px. O `input { font-size: 16px }` do celular em
`style8.css` já não tinha efeito antes (o `ds11.css` define a fonte dos campos depois, 15 px); ficou como estava, com um
comentário.

### R1 — tabelas continuam tabelas no tablet (761–1099 px), com Valor e ações à vista

- **Prioridade sem esconder nada** (`css/ds11.css`, seção 21): margem lateral das células de 24 para 12 px e quebra de
  linha no texto longo (nomes, descrição, categoria, referências e cabeçalhos); valores, datas e telefone **não**
  quebram. Nenhuma coluna é escondida, nenhum cabeçalho muda, nenhuma célula vira cartão.
- **Classes semânticas** (`js/ui/views.js`, só atributos `class`): `col-valor` (Total recebido, Preço, Valor, Valor
  gravado), `col-acoes` (célula e cabeçalho das ações) e `col-compacta` (Telefone, Última visita, Data). O conteúdo e a
  ordem das colunas não mudaram.
- **Célula de ações**: no tablet volta a ser `display: table-cell` (era `flex` e, numa linha mais alta, o fio da linha
  aparecia no meio); as ações ficam alinhadas à direita, lado a lado ou empilhadas.
- **Sombra só quando há mais conteúdo, só naquele lado** (`js/ui/tabelas.js`, novo, e seção 21): se a tabela ainda
  rolar (dado muito longo no tablet, ou as tabelas largas que já rolavam no desktop), uma sombra de 1,5 rem aparece na
  borda com conteúdo escondido (esquerda, direita ou as duas), desenhada no painel, que não rola, e sem receber toque
  nem clique. Token `--color-scroll-shadow` (mais denso no tema escuro). O módulo observa o tamanho dos contêineres e
  da tabela (`ResizeObserver`), a rolagem e a troca de tela; não lê nem grava dados.
- **Teclado**: enquanto a tabela rola, o contêiner entra na tabulação como região nomeada ("Tabela com rolagem
  horizontal", setas rolam) com contorno de foco; sem rolagem, nada muda. Ao focar com Tab um link/botão só
  **parcialmente** à vista dentro da tabela (o Chromium não rola nesse caso), o contêiner rola o bastante para ele
  ficar inteiro e fora da sombra (antes, em 1280 px, os nomes de Clientes ficavam quase escondidos depois de focar
  "Agendar"; em 1100 px, "Editar" de Serviços ficava cortado).

## Validação

Medidas completas e pranchas antes | depois: `docs/evidencias/11.11.0-b7/` (ferramenta `tools/visual/medir_tabelas.mjs`).

| Verificação | Resultado |
|---|---|
| Tablet 761/768/900/1024/1099 px × 6 tabelas × 2 temas | antes 42/60 com Valor ou ações fora; **depois 0/60**, `scrollWidth = clientWidth`, sem sombra, 0 célula perdida, texto de todas as linhas idêntico |
| Fase 0, painel das tabelas, 320/375/390/430/699/700/760 px × 2 temas (84 cenas) | **0 diferença** em 2.170.560 valores computados; pixels: 70 idênticas, 14 só em cantos (vizinhança/posição na página, confirmado por controle de isolamento e de altura) |
| Celular, página inteira, 22 telas × 320/390/699 px × 2 temas | nenhuma diferença de estilo; só texto que muda entre as cópias (versão, porta, número de arquivos) e oscilação de rasterização |
| Faixa 700–760 px (R2) | diferenças esperadas fora das tabelas, **0 dentro do painel das tabelas**, 0 rolagem horizontal da página |
| Desktop 1100/1280 px | largura, rolagem e texto iguais; sombra só onde já havia rolagem |
| Teclado 761–1280 px | Tab alcança todas as ações, cada uma inteira e visível ao receber o foco, com indicador |
| Toque 768/1024 px | alvos ≥ 33 px de altura, nenhum coberto, toque no link navega |

Testes:

- `tests/e2e/fase0_ux.test.js` (estendido): C1 agora nas **seis** tabelas e também em 700 px; B7 R1 nas seis tabelas em
  761, 768, 900, 1024 e 1099 px nos dois temas (Valor/ações visíveis, nada escondido, texto igual ao desktop, sombra
  coerente com a rolagem, compactação do tablet); sombra no início/meio/fim, seta do teclado e sombra sem bloquear o
  clique; Tab em 768 px; foco com rolagem em 900 e 1280 px; toque em 768 e 1024 px; R2 em 699/700, 760/761 e 1099/1100;
  desktop 1280 px preservado. Dados extras em `tests/e2e/_tabelas_b7.js` (usuário de Recepção e registros inválidos
  para a Integridade).
- `tests/unit/cortes_layout.test.js` (novo): lê os `@media` das três folhas e falha se aparecer corte de modo fora de
  699/700 e 1099/1100, corte híbrido (1100, 700, 761 máx./699, 1099 mín.) ou 760/761 fora das regras de tabela.
- Controles negativos: na 11.10.7, **15 dos 16 testes B7** do E2E falham (o de Tab em 768 px passa também lá, porque o
  navegador rola até uma ação totalmente escondida; fica como guarda de não regressão) e 3 dos 4 testes unitários de
  cortes falham (o quarto é o autocontrole do analisador); sem o `focusin` de `js/ui/tabelas.js`, o teste de foco com
  rolagem falha.

**Resultados:** suíte E2E completa **359/359** (nenhuma pulada); unitários 217 ok e 1 pulado (fixture 9.x ausente, como
antes); `construir_pwa.py --verificar` **aprovado** (0 erro, 0 aviso).

## Limites e decisões

- **Cartões até 760 px.** Por decisão da Fase 0, a faixa 700–760 px tem o trilho de tablet e as tabelas em cartões; é
  a única exceção aos três cortes, documentada no CSS e travada pelo teste de cortes.
- **Desktop 1100–~1190 px.** Com o menu lateral inteiro (248 px), a área de conteúdo em 1100 px (784 px) é menor que a
  do tablet em 1099 px (973 px), e as tabelas de desktop (sem compactação) rolam como antes, agora com a sombra. Não foi
  mudado porque a aparência do desktop devia ser preservada; compactar também ali seria uma nova faixa híbrida.
- **Clientes e Integridade em 1280 px** continuam mais largas que a área (como antes), agora com sombra e foco que rola.
- A sombra depende de JavaScript e de `:has()`; sem eles, a tabela rola como antes, só sem a indicação.
- Dado muito longo sem ponto de quebra (ex.: um nome sem espaços) ainda pode fazer a tabela do tablet rolar; nesse caso
  aparece a sombra.
- A fonte de 16 px dos campos no celular (contra o zoom do iOS) já não valia antes; não foi mexida no B7.
- Arquivos além dos previstos: `js/ui/tabelas.js` (novo) e uma linha de `import` em `js/app.js`, necessários para a
  sombra condicional e o foco; `tools/visual/medir_tabelas.mjs` e `tools/visual/montar_pranchas_b7.py` (ferramentas de
  evidência, fora do app).
- B8, B9 e B10 não foram iniciados.
