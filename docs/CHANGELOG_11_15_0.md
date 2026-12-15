# Salão.gestão 11.15.0 — UX-14: reestruturação responsiva (celular e tablet)

**Tipo:** MINOR, só composição e medidas (CSS) + um envoltório no HTML do topo. Missão UX-14 da Central de Comando.
**Base:** 11.14.0 (`main`, `09a73c1`). **Banco:** IndexedDB nativo 1, schema 2 — sem migration, store ou índice novo.
**Formato `.salaobackup`, permissões, dados, regras financeiras, `js/data`, service worker:** sem mudança.
**DS11:** preservado. Nenhuma cor, borda, sombra ou fonte do Design System mudou; só medidas, composição e posição. A tela Hoje (`body.tela-hoje`, seção 14 de `css/ds11.css`) e as três exceções autorizadas no B10 não foram reabertas.

## Diagnóstico (auditoria na tela, 5 larguras × 2 temas × 10 telas; `tools/visual/medir_ux14.mjs`)

| Problema relatado | Causa encontrada | Evidência (390×844) |
|---|---|---|
| Topo ocupa espaço demais | 2 linhas fixas (marca + busca em linha própria, `order: 5; flex-basis: 100%`) **e** os 3 avisos (backup, offline, atualização) dentro do topo fixo | topo fixo de 165–198 px (20–23 % da altura) |
| Barra inferior pesada | cartão de 68 px com margem de 12 px, sombra lg, rótulo "Financeiro" cortado em 360 px, rótulo de 10,9 px em ≤ 380 px | 68 px |
| Conteúdo atrás de elementos fixos | reserva de ~190 px no fim da página para o botão + e a faixa | — |
| Formulários longos | uma coluna para tudo (inclusive Data/Início/Término/Duração), cabeçalho de página com selo + título + subtítulo + "Voltar" em largura total (~200 px antes do 1º campo), espaçamentos de 24–32 px | Novo agendamento 2,34 telas; Novo cliente 1,53 |
| Filtros cortados | chips em linha sem sinal de rolagem; seletor da Agenda com "Compromissos (aguardando e confir…" | 1–2 seletores cortados por tela |
| Dropdowns com texto truncado | fonte de 15 px + largura de coluna; no tablet o filtro de Atendimentos ficava numa coluna de ~430 px ao lado dos botões ("Em andam…") | idem |
| Cartões grandes | Clientes: cartão dentro de cartão, 5 linhas rótulo/valor + ação (~215 px cada); Serviços: ações empilhadas | — |
| Tablet ruim | 3 colunas + 1 campo órfão ("Duração" sozinho), filtro espremido | — |
| Alvos de toque | 8–22 alvos abaixo de 44 px por tela (nomes de cliente, "Agendar", segmentos, abas, chips, links) | 94 no conjunto das 10 telas |

Não há tela "Metas" neste repositório: os cartões de Metas não foram tocados. As capturas reais citadas na missão não vieram anexadas; a auditoria usou capturas do próprio app (Chromium, mesmo dia de teste do B8).

## O que mudou

Tudo em componentes compartilhados (seção 15 no fim de `css/ds11.css`), sem exceção por tela:

1. **Topo (`js/ui/shell.js`, `css/ds11.css` 15.1–15.2).** Novo envoltório `<div class="topo">` em volta de `<header class="appbar">` + os três avisos (ids e classes iguais). Celular: `.topo` vira `display: contents` e só a barra (uma linha de 62 px: marca · busca em ícone de 44 px · rede · valores · perfil) fica fixa; os avisos rolam com o conteúdo. A busca continua sendo o mesmo `<input id="busca-global">`; tocar abre a paleta, como antes. Desktop/tablet: `.topo` é o elemento fixo (barra + avisos), com o mesmo visual.
2. **Barra inferior e botão +.** 56 px (era 68) com margem de 8 px, alvos de 44 px, rótulos de 12 px sem corte (a regra de 10,9 px em ≤ 380 px foi removida); botão + de 52 px; folga no fim da página de 160 px (era ~190).
3. **Cabeçalho de página (`cab()`).** Selo, título e ação na mesma faixa; título menor; "Voltar" ao lado do título.
4. **Formulários.** Espaçamentos compactos; grade de 2 colunas em que data, hora, número, telefone e valor ficam lado a lado (`.field-curto` para seletores curtos: Forma e Situação do pagamento); `.form-grid-3` continua em 2 colunas em 360–430 px; **Salvar / Sair ficam fixos acima da barra inferior** (somente a última `.form-actions` do formulário; `.form-panel` deixa de cortar o que passa da borda para isso funcionar). Teclado: o campo focado não fica sob a barra (`scroll-padding-bottom`).
5. **Listas em cartões (`.responsive-table`, até 760 px).** Grade de 12 colunas: nome + ação na primeira linha, demais dados em pares (ou trios), rótulo de 12 px acima do valor, ações múltiplas (Editar · Desativar) em linha própria; o painel que só contém a tabela perde a moldura de fora. Clientes: ~215 → ~165 px por cartão.
6. **Filtros e seletores.** Chips em linha com a borda direita esmaecida (último chip alcançável); filtro de uma linha (campo + botão) lado a lado; seletores com fonte e recuo ajustados, sem cortar o texto em 360–1280 px; `min-width` do seletor da Agenda no desktop.
7. **Tablet (700–1099 px).** Data/Início/Término/Duração na mesma linha; filtro de Atendimentos usa a largura do painel (também no desktop).
8. **Acessibilidade.** Alvos ≥ 44 px (barra inferior, segmentos, abas, chips, botões pequenos, links de nome por área de toque estendida), textos de cartão ≥ 12 px (tablet e celular), foco visível preservado.

Arquivos: `css/ds11.css`, `js/ui/shell.js` (envoltório `.topo`), `js/ui/views.js` (duas classes `field-curto`), `js/versao.js`, `package.json`, `README.md`, ferramentas `tools/visual/medir_ux14.mjs` e `montar_pranchas_ux14.py`, teste `tests/e2e/ux14_responsivo_mobile.test.js`, evidências em `docs/evidencias/11.15.0-ux14`.

## Correção após a revisão de Design & UX (PR #27)

- **"Ver pendências" (Agenda):** `js/ui/views.js` calculava o deslocamento pela altura de `.appbar`. No desktop/tablet o elemento fixo passou a ser `.topo` (barra + avisos); com aviso de backup ou de atualização visível o título das pendências parava atrás do topo (102 px contra um topo que ia até 111 px em 1280×800). Agora o deslocamento usa o primeiro elemento realmente fixo entre `.topo` e `.appbar` (`position: sticky`); no celular `.topo` não é fixo (os avisos rolam), então vale a barra, como antes.
- Teste novo U13 (1280×800, 800×1280 e 390×844, com 1 e 2 avisos visíveis); falhava antes da correção. Medidas em `docs/evidencias/11.15.0-ux14/medidas/pendencias.json`. Sem mudança visual: capturas e comparação de desktop inalteradas; DS11 intocado.

## Impacto em desktop e tablet

- **Desktop (1280×800):** comparação de pixels antes × depois (`medidas/desktop.json`, 20 capturas): **0,00 %** em Hoje, Novo agendamento, Clientes, Financeiro, Despesas e Configurações nos dois temas; Agenda 0,03–0,07 % (seletor de situação com 400 px, sem corte), Serviços e Novo cliente ≤ 0,08 % (uma faixa de ≤ 10 px no pé da primeira tela, fora do conteúdo) e Atendimentos 3,2–4,5 % (o filtro ocupa a largura do painel e a grade passa a ter 4 colunas). O topo (barra + avisos) tem a mesma altura de antes.
- **Tablet (800×1280):** campos de horário numa linha, filtro de Atendimentos em largura total, textos de cartão ≥ 12 px; barra lateral e demais composições iguais.

## Testes

Novo `tests/e2e/ux14_responsivo_mobile.test.js` (U1–U13, 14 casos): topo, barra inferior, rolagem horizontal (10 telas × 5 larguras × 2 temas), nada atrás da barra/botão, alvos de 44 px, formulários, seletores, cartões, chips, tablet, teclado e funcionalidade. Ajustes em testes existentes: nenhum (nenhuma asserção foi alterada ou removida).
