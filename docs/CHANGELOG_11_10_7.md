# Salão.gestão 11.10.7 — Fase 1, bloco B6: contraste garantido para qualquer cor principal

**Tipo:** PATCH. Correção de acessibilidade da auditoria UX/UI da Fase 1 (B6, achado CF3 "cor principal livre sem
checagem de contraste").  
**Base:** 11.10.6 (`main`, `1206aa5`). **Banco:** IndexedDB nativo 1, schema 2 — sem migration, store ou índice novo.  
**Formato `.salaobackup`:** v1, sem mudança. **Permissões, dados, `js/data` e service worker:** sem mudança.

## O problema

A cor principal (`cor_principal`, Configurações › Aparência) virava `--accent` sem nenhuma conta. O texto sobre ela era
sempre claro (`--color-on-primary`) e os indicadores (foco, dia de hoje, borda do item ativo) usavam a própria cor.
Com uma cor clara (amarelo, rosa-claro, azul-claro, verde-limão, branco), os botões principais, o menu ativo, os
indicadores de destaque e o segmentado ficavam com **1,04 a 2,0:1**; com uma cor escura no tema escuro, foco e chips
ativos sumiam contra a superfície. A própria cor padrão `#a85e70` dava **4,496:1** com o texto `#fffaf4` (abaixo de
4,5:1 sem arredondar) e **4,37:1** com o clareamento do `:hover`.

## O que mudou

1. **Cálculo** (`js/ui/cores.js`, novo, funções puras): HEX → RGB, luminância relativa e razão de contraste pela
   fórmula da WCAG 2.x (sem arredondamento), escolha do texto (claro do tema → branco → escuro do tema → preto, o
   primeiro com ≥ 4,5:1) e cor de indicador (a própria cor se tiver ≥ 3:1 contra todas as superfícies do tema; senão, a
   mistura mínima com preto no claro ou branco no escuro que atinge 3:1, por busca binária e conferida depois do
   arredondamento). Ficou num módulo próprio, e não dentro do `shell.js`, para ser testado no Node sem navegador
   (o `shell.js` depende do DOM ao ser carregado) e usado também pela prévia de `views.js`.
2. **Tokens** aplicados no `<html>` por `js/ui/shell.js` (`aplicarCores`) para a cor e o tema atuais:

   | Token | Papel | Com a cor padrão |
   |---|---|---|
   | `--accent-ink` | texto e ícones sobre `--accent` (≥ 4,5:1) | `#ffffff` (4,67:1) |
   | `--accent-dark-ink` | texto sobre `--accent-dark` (item ativo no escuro) | `#fffaf4` / `#fff9f7` |
   | `--accent-strong` | indicador ativo, foco, dia de hoje, opção de tema marcada (≥ 3:1) | `#a85e70` (a própria cor) |
   | `--accent-text` | texto na cor da marca sobre superfície claras (tipo da ação na Auditoria, ≥ 4,5:1) | `var(--accent-dark)` |
   | `--accent-hover` | filtro de `:hover` dos botões sobre a cor: `brightness(1.04)` só se o texto continuar ≥ 4,5:1 | `none` |
   | `--accent-fill-border` | (escuro) borda do chip ativo quando a cor não se destaca da superfície | do tema (`--color-field-border`) |

   `--accent` continua sendo exatamente a cor gravada; `--accent-dark` e `--accent-soft` não mudaram. No escuro,
   `--color-on-accent` passou a ser `var(--accent-ink)` e `--color-active-border` passou a derivar de `--accent-strong`
   (com a cor padrão, o mesmo valor). O `:root` tem valores de partida para a tela de entrada (cor padrão).
3. **Regras** (`css/ds11.css`, `css/style8.css`): todo texto/ícone sobre `--accent` (botões, eyebrow, KPI de destaque,
   primeiro indicador das grades, ação principal, segmentado, abas, menu lateral, barra inferior, folha "Mais",
   paleta, marca, botão de arquivo, marcas de checkbox/rádio/switch, avatar da cliente) usa `--accent-ink`; o item
   ativo do escuro usa `--accent-dark-ink`; foco (`:focus-visible`, campos, `button.text-link`, opção de tema), dia de
   hoje na semana, faixa de "Confirmado" e ícone da opção de tema usam `--accent-strong`. Os `#fff` fixos sobre
   `--accent` do `style8.css` viraram tokens (os de `.calendar-count` e `.fab` ficaram, porque o `ds11.css` troca o
   fundo deles por `--wine`).
   Opção de tema marcada em Configurações (revisão do Codex): no claro, o fundo dela (9% da cor) entra nas superfícies
   do cálculo de `--accent-strong`; no escuro, a borda usa `--color-active-border` (o fundo de 18% da cor deixava a borda
   em 2,87:1 com a cor padrão).
4. **Configurações › Aparência**: prévia de um botão principal e de um item de menu ativo com a cor e o tema
   **escolhidos no formulário** (antes de salvar), as razões de contraste medidas e, quando há ajuste, um aviso
   (`role="status"`, `aria-live="polite"`) que diz o que foi ajustado na exibição e que a cor escolhida continua salva
   exatamente como está. A prévia acompanha a cor principal, a cor de fundo e o tema.

## O que a cor padrão muda (decisão a confirmar)

Medido com `tools/visual/comparar_tema.mjs --arvore` (11.10.6 × 11.10.7, todas as propriedades computadas, 22 rotas +
8 extras, claro e escuro, 1280 e 390 px, com `:hover` e `:focus` forçados). **Nenhum fundo, borda de componente,
tamanho ou posição mudou**; as 85.553 diferenças são todas destas classes:

| Classe | Diferenças | Por quê |
|---|---|---|
| Texto/ícone sobre a cor: `#fffaf4` (claro) / `#fff9f7` (escuro) → `#ffffff` | 68.094 | 4,496:1 e 4,477:1 reprovam; branco dá 4,67:1 |
| Ícone do item ativo (mistura de `currentColor` com a cor) | 11.449 | consequência da linha acima |
| `:hover` dos botões sobre a cor: `brightness(1.04/1.05)` → `none` | 152 | com o filtro o texto ficava em 4,37:1; o deslocamento e a sombra do `:hover` continuam |
| Ficha da cliente: 1º indicador (fundo da cor) com texto `--accent-ink` | 168 | o texto era `--ink`/`--color-text-soft` sobre a cor: 1,34 a 3,76:1 |
| Escuro: borda do dia de hoje na semana → `--accent-strong` | 16 | o destaque era só o fundo, 2,0:1 |
| Configurações: prévia nova; Sobre: novidades da versão; Manutenção/Diagnóstico: número da versão e +1 arquivo | 5.674 | conteúdo |

A diferença visível com a cor padrão no tema claro é, portanto, o texto dos botões e itens ativos passar de creme
quase branco para branco puro. O fundo `#a85e70` é idêntico. Se a decisão for manter `#fffaf4` (pixel idêntico), basta
trocar a ordem das candidatas em `TEMAS.claro.textoClaro`, mas a cor padrão fica em 4,496:1.

## Validação

- `tests/unit/contraste_wcag.test.js` (novo): HEX → RGB, luminância e razão com referências conhecidas
  (#767676 = 4,54:1, #777777 = 4,48:1, `#fffaf4` × `#a85e70` = 4,496:1), mistura e brilho.
- `tests/unit/cores_personalizadas.test.js` (novo): 8 cores do relatório + 50 aleatórias (semente fixa) × claro/escuro —
  texto ≥ 4,5:1, indicador ≥ 3:1 contra cada superfície, ajuste mínimo (≤ 3,2:1 quando ajusta), sem ajuste quando a cor
  já atende, cor original nunca alterada, constantes iguais às do CSS e nenhuma regra com fundo `--accent` usando
  texto fixo.
- `tests/e2e/fase1_b6_cores.test.js` (novo, Chromium): a mesma varredura de 58 cores × 2 temas em 8 telas a 1280 px e
  3 a 390 px com a função do app — nenhum texto sobre a cor abaixo de 4,5:1, nenhuma reprovação que a cor padrão não
  tenha, indicadores ≥ 3:1 (menu, barra inferior, segmentado, abas, chip, dia de hoje) e foco ≥ 3:1; `:hover` medido em
  pixels reais; cor padrão; prévia e aviso com troca de cor, de tema e volta ao original; gravação só de `cor_principal`
  (nenhuma cor derivada no banco); prévia em 320 e 390 px sem rolagem lateral, com grupo rotulado e região viva.

**Resultados:** varredura com menor texto sobre a cor em 4,55:1 (claro) e 4,53:1 (escuro), menor indicador em 3,01:1 e
3,38:1, zero reprovação nova; suíte E2E completa 342/342 (nenhuma pulada, com o histórico git completo); unitários
212 ok e 1 pulado (fixture 9.x ausente, como antes); `construir_pwa.py --verificar` aprovado. Evidências em
`docs/evidencias/11.10.7-b6/`.

## Limites conhecidos

- A tela de entrada (antes do login) usa sempre a cor padrão, como antes (a cor configurada só é lida depois).
- Gráficos (barras e linhas na cor principal) e as abas decorativas dos cartões não entram no ajuste: têm contorno
  `--ink` ou não indicam estado.
- Reprovações que não dependem da cor (já existentes com a cor padrão) ficam para os próximos blocos; o teste só
  garante que nenhuma cor cria uma reprovação nova. B7–B10 não foram iniciados.
