# Salão.gestão 11.16.0 — UX-15: interação e hierarquia visual dos cartões de Clientes

**Tipo:** MINOR, só interação e aparência da lista de Clientes (CSS + duas trocas no HTML da linha). Missão UX-15 da Central de Comando.
**Base:** 11.15.0 (`main`, `cad369b`). **Banco:** IndexedDB nativo 1, schema 2 — sem migration, store ou índice novo.
**Formato `.salaobackup`, permissões, dados, regras de negócio, `js/data`, service worker:** sem mudança.
**JavaScript novo:** nenhum (só duas alterações no *template* da linha em `js/ui/views.js`). **DS11:** preservado — só tokens existentes.
**Tela Hoje (`body.tela-hoje`, seção 14 de `css/ds11.css`, últimas da folha) e as três exceções autorizadas da B10:** intactas. A nova seção 15.7 vem **antes** da 14.

## Diagnóstico (Etapa A)

Na lista de Clientes, a linha `<tr class="cliente-card">` é, ao mesmo tempo, o **cartão** (até 760 px) e a **linha da tabela** (761 px ou mais). Só o **nome** era um link (`#/cliente/ID`, sublinhado, cor de link) e «Agendar» outro (`#/atendimento/novo?cliente=ID`); telefone, visitas, última visita, total e o indicador «Nova» eram texto morto. A lista não tem nenhum *handler* de clique (só o envio da busca): a navegação é 100 % por `<a href>` nativo + `hashchange`.

| Problema | Causa | Resultado esperado |
|---|---|---|
| Só o nome clicava; o resto do cartão parecia clicável e não era | `<a>` apenas em volta do nome | o cartão inteiro abre a ficha |
| Nome sublinhado, com cara de link de texto e peso igual aos dados | `.text-link` (sublinhado + cor de link) | nome sem sublinhado, cor de texto, peso 900 |
| Sem retorno ao passar o mouse, pressionar ou focar | nenhum estado no cartão | hover, pressionado e foco visíveis no cartão todo |
| «Agendar» lido como «Agendar» (sem dizer para quem) | texto sem contexto | `aria-label="Agendar para NOME"` |
| «Agendar» com 17–33 px de altura no tablet (17 px a 760 px e 24 px a 761–1099 px com mouse; 33 px com toque) | alvo de ~24 px a partir de 700 px | 44 × 44 px em toda a faixa de tablet (700–1099 px, qualquer ponteiro) e em telas de toque |

## Solução (padrão *stretched link*, sem JS)

1. **`js/ui/views.js` (linha de Clientes):** o link do nome ganha a classe `cliente-card-link` (a `text-link` continua, para não quebrar seletores) e o link «Agendar» ganha `aria-label="Agendar para NOME"` (nome escapado por `esc()`).
2. **`css/ds11.css`, nova seção 15.7:**
   - o `::after` do link do nome cobre a linha (`position: absolute; inset: 0`, com `position: relative` na `<tr>`): um clique em **qualquer** ponto do cartão cai no **único** link da ficha — sem *handler*, sem `stopPropagation`, sem elemento interativo dentro de outro;
   - «Agendar» fica por cima (`position: relative; z-index: 1`): continua independente, sem navegação dupla e sem passar pela ficha;
   - a ordem do Tab não muda (nome → Agendar → nome seguinte) e a linha ganha **um** anel de foco (3 px, `--accent-strong`, **por dentro**, `outline-offset: -3px`), porque o `.table-wrap` (`overflow-x: auto`) cortaria um anel por fora; o anel próprio do link do nome é suprimido para não duplicar;
   - nome sem sublinhado em todos os estados (`--color-text`, `--fw-black`), `cursor: pointer` no cartão;
   - até 760 px (cartão): *hover* levanta o cartão (`translate(-2px,-2px)` + `--shadow-md`, só com `(hover: hover)` para não "grudar" no toque) e *pressionado* afunda (`translate(2px,2px)` + `--shadow-press`); o `.table-wrap` do Clientes passa a `overflow: visible` nesse intervalo para a sombra não ser cortada. **Em «Agendar» o cartão não levanta** (a regra usa `:has(.cliente-card-link:hover)`);
   - a partir de 761 px (tabela): o realce de *hover* já existia (`tbody tr:hover`, `--blush`); foi acrescentado o *pressionado* (`color-mix` do `--accent`);
   - «Agendar» tem alvo de 44 × 44 px em **toda a faixa de tablet (700–1099 px, com mouse ou toque)** e em telas de toque de qualquer largura (em ≤ 699 px o cartão já tinha); no desktop com mouse (≥ 1100 px) segue com a altura de antes (17 px), sem crescer à toa;
   - movimento reduzido: a regra global de `ds11.css` já zera as transições (verificado em teste).
3. **Versão** 11.16.0 (`js/versao.js`, `package.json`, `README.md`).

## Correção após a revisão da Central (PR #28)

1. **Alvo de «Agendar» na faixa de tablet.** A primeira entrega só aumentava o alvo com `pointer: coarse`; com mouse ele ficava com **17 px a 760 px** e **24 px de 761 a 1099 px** (`medidas-depois.json`). A regra passou a `@media (min-width: 700px) and (max-width: 1099px), (pointer: coarse) and (min-width: 700px)`: **44 × 44 px em toda a faixa de tablet, qualquer ponteiro**, e em toque de qualquer largura; ≥ 1100 px com mouse nada muda (17 px). Medido (claro): 760 px 17 → 44; 761 px 24 → 44; 800 px 33/24 → 44; 1280 px 17 → 17. O teste C6 agora exige 44 × 44 em ≤ 1099 px (mouse e toque) e **proíbe** o crescimento no desktop com mouse; ele falha no CSS anterior (54×17 a 760, 54×24 a 761 e 800) e passa agora.
2. **Diferenças em Novo cliente e Serviços (`outras-telas.json`): artefato de captura, não alteração real.** A diferença estava só no rótulo de versão do rodapé (`Salão Teste · versão 11.15.0` → `11.16.0`), uma faixa de 11–13 px de altura ((60,767)–(322,778) em Novo cliente 390×844; (537,760)–(999,773) em Serviços 1280×800; 247 px em Novo cliente 1280×800): só essas três telas tinham o rodapé dentro da primeira tela fotografada. Prova visual em `pranchas/diferenca-rotulo-versao-sem-mascara.png`. A captura foi refeita com a **página inteira**, o rótulo de versão do rodapé e o campo «Versão» de Configurações mascarados e mais larguras (390, 760, 800 e 1280 px): **36 telas × antes/depois, 0 pixel diferente** (Hoje, Agenda, Atendimentos, Novo agendamento, Novo cliente, Serviços, Financeiro, Despesas e Configurações). No primeiro refazimento, Configurações mostrou 127 px de diferença: era o campo «Versão» (`11.15.0` → `11.16.0`), agora também mascarado.
3. **Isolamento em Clientes.** Confirmado por três meios independentes: (a) `tests/unit/ux15_clientes_escopo.test.js` (novo): toda regra da seção 15.7 tem `.cliente-card` no seletor (a única que não nomeia a `<tr>` é o liberador de overflow do `.table-wrap`, que só vale se o wrap *contém* um `.cliente-card`), a seção não usa cor solta nem `!important`, vem antes da 14, e a classe `cliente-card` aparece em **uma única linha** de todo o JavaScript (a linha de Clientes em `views.js`); (b) teste C9 (novo, Chromium): Serviços e Despesas, que também são `.responsive-table`, em 390, 760, 800 e 1280 px, mouse e toque, não têm a classe, têm `position: static`, cursor padrão, nenhum link esticado, `overflow-x` do wrap intocado, ação sem `z-index` e o cartão não levanta no hover; (c) a comparação de pixels acima (36 telas, 0 diferença).
4. Sem mudança de permissões, regras de negócio, IndexedDB ou dados (C8 e C7 continuam passando).

## Como o clique foi validado

O Playwright recusa `locator.click()` no telefone e no indicador porque o link esticado "intercepta" o ponteiro — é exatamente o comportamento desejado. Por isso os testes clicam **por coordenada** (`page.mouse.click`) e tocam com `page.touchscreen.tap` (contexto `hasTouch`). Cada clique deve gerar **1** `hashchange`, levar a `#/cliente/ID` e voltar a `#/clientes` com **um** "voltar".

## Testes

Novo: `tests/unit/ux15_clientes_escopo.test.js` (4 testes estáticos de isolamento) e `tests/e2e/ux15_clientes_cartao.test.js` (9 testes, Chromium, 320, 390, 760, 761, 800 e 1280 px, claro e escuro, mouse e toque):

- **C1** nome, telefone, visitas, última visita, total, indicador, cantos e faixa vazia abrem a ficha uma única vez (e a ficha mostra o nome certo);
- **C2** «Agendar» abre o agendamento da cliente (pré-selecionada), sem passar pela ficha;
- **C3** Tab nome → Agendar → nome seguinte; Enter abre; anel de foco no cartão inteiro, por dentro, contraste ≥ 3:1;
- **C4** sem sublinhado em nenhum estado, cursor, *hover* (só mouse), pressionado, «Agendar» não levanta o cartão, movimento reduzido;
- **C5** nenhum elemento interativo aninhado, 2 links por linha, nenhum `tabindex`, `aria-label` contém o texto visível;
- **C6** modo certo por largura (grade ≤ 699, bloco 700–760, tabela ≥ 761), sem rolagem lateral nem texto cortado, «Agendar» sem sobrepor dados, alvo ≥ 44 px (cartão e toque);
- **C7** recepção e funcionária abrem a ficha pelo cartão;
- **C8** a impressão digital do banco não muda com os cliques;
- **C9** Serviços e Despesas não recebem nada do cartão de Clientes.

Os testes foram escritos antes de validar a mudança: **os 8 testes originais falham no código da `main` e passam com a mudança** (o C9 e o novo limite do C6 foram acrescentados na correção da revisão). (C7 e C8 falham na `main` porque o seletor `.cliente-card-link` ainda não existe; elas verificam permissões e dados, não o clique.) Nenhum teste existente foi alterado.

## Riscos e limitações

- **Pressão longa no celular:** o telefone/área do cartão passa a ser parte de um link; uma pressão longa abre o menu de links do navegador (copiar link, abrir em nova aba). É o efeito esperado de "cartão inteiro é link".
- **Seleção de texto:** selecionar telefone/valores com o mouse passa a exigir arrastar sobre o texto; um clique sem arrasto abre a ficha.
- **`position: relative` na `<tr>`:** validado no Chromium (Playwright). Confirmar no Chrome do Poco Pad M1 — largura CSS real do aparelho não é conhecida; ≤ 760 px mostra cartões e ≥ 761 px mostra a tabela, e os dois modos estão cobertos.
- **Tabela larga em 1280 px (já existia):** com os dados de teste (nomes longos), a tabela de Clientes tem 1058 px dentro de um `.table-wrap` de 964 px e rola na horizontal — «Agendar» fica à direita, atrás da rolagem. A UX-15 não alterou isso (medido igual na `main`); os testes rolam o `.table-wrap` para alcançar «Agendar». Sugestão para outra missão: recolher colunas em 1100–1400 px.
- **Tab a 1280 px:** o próprio `.table-wrap` (que rola) pode ser uma parada de Tab antes do primeiro nome — comportamento anterior à UX-15.
- **Permissão (observação, não alterada):** o link «Agendar» da lista é desenhado sem checar permissão; a funcionária (`clientes.ler`, sem `agenda.gravar`) o vê. Regra de negócio fora do escopo; apenas registrada.
- **Foco sob a barra inferior/botão + no celular:** a linha focada pode ficar parcialmente atrás da barra inferior; o navegador rola a linha para a área visível, mas se for observado no aparelho, acrescentar `scroll-margin-block`.

## Arquivos

`js/ui/views.js` (2 trocas no HTML da linha), `css/ds11.css` (seção 15.7), `js/versao.js`, `package.json`, `README.md`, `docs/CHANGELOG_11_16_0.md`, `tests/e2e/ux15_clientes_cartao.test.js`, `tools/visual/medir_ux15.mjs`, `tools/visual/montar_pranchas_ux15.py`, `tests/unit/ux15_clientes_escopo.test.js`, `docs/evidencias/11.16.0-ux15/`.
