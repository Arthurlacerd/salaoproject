# Salão.gestão 11.10.6 — Fase 1, bloco B5: tema escuro unificado em tokens

**Tipo:** PATCH. Reorganização do CSS do tema escuro encontrada na auditoria UX/UI da Fase 1 (B5), **sem mudança de
aparência**.  
**Base:** 11.10.5 (`main`, `9a2ce1b`). **Banco:** IndexedDB nativo 1, schema 2 — sem migration, store ou índice novo.  
**Formato `.salaobackup`:** v1, sem mudança. **Permissões, dados e service worker:** sem mudança.

## O que mudou

Antes, as cores do escuro estavam em **três blocos de tokens** `html[data-theme="dark"]` — um no `style8.css` e dois no
`ds11.css` (seções 12 e 13, o segundo sobrescrevendo todos os `--color-*` e `--state-*` do primeiro) — e as regras
escuras do `style8.css` tinham **21 ocorrências de valores fixos, 12 valores distintos** (`#1f1b19`, `#4a413d`, `#2d2724`, `#d7ccc7`, `#ffb3c4`, `#322b28`,
`#f1ebe8`, `#fff`, `#3a3330`, `#c4b9b4`, `#26211f`, `rgba(38,33,31,.96)`). O coral do B4 (`#ff8a5c`) e três cores da
seção 13 também eram valores fixos dentro das regras.

Agora:

1. **Um único bloco de tokens do escuro**, em `css/ds11.css`, seção 12. Reúne os três blocos com os valores que já
   valiam na cascata (onde dois blocos davam valores diferentes ao mesmo token, ficou o da seção 13, que vencia).
   `color-scheme: dark` também passou para lá.
2. **Regras escuras só com tokens**, nos três arquivos (`style8.css`, `ds11.css`, `style.css`). Tokens novos, definidos
   só no escuro, para os papéis que não tinham nome:

   | Token (escuro) | Valor | Antes, fixo em | Uso |
   |---|---|---|---|
   | `--color-field` | `#1f1b19` | `style8.css` | fundo de campos e trilho do segmentado |
   | `--color-field-border` | `#4a413d` | `style8.css` | borda de campos e botões secundários |
   | `--color-control` | `#322b28` | `style8.css` | botões secundários, chips, ações, botões de ícone |
   | `--color-surface-raised` | `#2d2724` | `style8.css` | cabeçalho de tabela, linha sob o mouse, semana, campo estático |
   | `--color-neutral` | `#3a3330` | `style8.css` | selos neutros e etiquetas |
   | `--color-text-secondary` | `#d7ccc7` | `style8.css` | navegação inativa, abas, rótulos, selos neutros |
   | `--color-link` | `#ffb3c4` | `style8.css` | links de texto |
   | `--color-on-accent` | `#fff` | `style8.css` | texto sobre a cor principal (chip ativo, ação principal) |
   | `--color-link-danger` | `#ff8a5c` | `ds11.css` §19 (B4) | ação destrutiva em texto (coral) |
   | `--color-title-accent` | `#e6a8b7` | `ds11.css` §13 | títulos de seção de formulários e Configurações |
   | `--color-icon-accent` | `#f3c2cd` | `ds11.css` §13 | ícone do cartão de acesso em Configurações |
   | `--color-active-border` | `color-mix(--accent 45%, #fff)` | `ds11.css` §18 (B1) | borda do item ativo de navegação |

   Os demais valores fixos viraram tokens que já existiam e tinham o mesmo valor: `#f1ebe8` → `--text`,
   `#26211f` → `--surface`, `#3a3330` (grade do gráfico) → `--line`, `#251f1e` → `--color-surface`,
   `rgba(38,33,31,.96)` → `color-mix(--surface 96%, transparent)` (`.app-header`, classe sem uso no HTML atual).
3. **Definições duplicadas removidas**, todas já sobrescritas por regras posteriores do `ds11.css` (sem efeito na tela):
   - os `--color-*` e `--state-*` da seção 12 (a seção 13 trocava todos);
   - a seta do `select` da seção 12 (a da seção 13 a substituía);
   - no `style8.css`: cor de `.tabs a.active` e `.segmented a.active` (B1, seção 18), fundo de `.segmented a.active`
     (seção 18), preenchimento de `.chart text` (seção 12) e a regra do item ativo do menu lateral/barra inferior
     (seções 16 e 18).

Únicos valores literais que ficam em regras escuras: o traço das imagens SVG em `data:` URI (seta do `select` e lupa da
busca, `%23f4edeb` = `--color-text`), que não aceitam `var()`. A miniatura do tema escuro em Configurações
(`.settings-theme-icon-dark`) não é regra do escuro (aparece nos dois temas) e não mudou.

## Escopo e cuidados

- Arquivos de aplicação: `css/ds11.css` e `css/style8.css`. Nenhum token do tema claro (`:root`) mudou.
- **B4 preservado:** `.text-link-danger` no escuro continua coral `#ff8a5c` (agora `--color-link-danger`), distinto do
  rosa dos links (`--color-link`) e com contraste ≥ 4,5:1; no claro continua `--state-bad`.
- Sem mudança em JavaScript, regras de negócio, IndexedDB, migrations, backup, pagamentos, service worker, identidade
  visual ou composição das telas. B6 não foi implementado; B7–B10 não foram antecipados.

## Validação visual

Novo `tools/visual/comparar_tema.mjs`: abre a 11.10.5 (`9a2ce1b`) e a mesma árvore só com o `css/` da 11.10.6 lado a
lado no Chromium, com os mesmos dados e relógio, e compara **todas as propriedades computadas** de cada elemento
(≈ 480 por elemento, mais `::before`, `::after` e `::placeholder`), nos temas claro e escuro, em 1280 e 390 px:
22 rotas, 8 telas extras, componentes sobrepostos (diálogos, paleta, busca, folhas, alertas, faixas, privacidade),
tela de entrada e os estados `:hover` e `:focus`/`:focus-visible` forçados em cada elemento interativo. Evidências,
capturas do escuro (antes/depois) e o método em `docs/evidencias/11.10.6-b5/`.

| | Claro | Escuro |
|---|---|---|
| Valores computados comparados | 21.933.600 (45.695 elementos, 154 cenas) | 21.933.600 (45.695 elementos, 154 cenas) |
| Elementos interativos com `:hover` e `:focus` forçados | 1.477 | 1.477 |
| **Diferenças nos estilos computados** | **0** | **0** |
| Tokens do `<html>` | nenhuma mudança | 12 acrescentados (os novos), nenhum removido ou alterado |
| Capturas idênticas pixel a pixel | 55/61 | 54/61 |

Todas as 13 capturas diferentes foram classificadas, e nenhuma é diferença de estilo. São 12 de conteúdo variável
entre as duas cópias (endereço do servidor local em Diagnóstico e Sobre; espaço do cache em Manutenção, 864 × 866 KB)
e 1 de ruído de rasterização: 6 pixels com Δ 1/255 no canto de um painel sob o diálogo, o mesmo fenômeno que aparece
no controle antes × antes. Não houve diferença prevista nem não prevista a corrigir: a aparência do escuro e do claro
é a mesma da 11.10.5.

## Testes

- Novo `tests/unit/tema_escuro_tokens.test.js` (5 testes, sem navegador): um único bloco `html[data-theme="dark"]`,
  no `ds11.css`; nenhuma outra regra escura define tokens; nenhuma cor fixa (`#hex`, `rgb()`, `hsl()`, `white`/`black`)
  nas regras escuras dos três arquivos, com exceção só das imagens em `data:` URI; todo `var()` das regras escuras tem
  definição; o coral do B4 é o token `--color-link-danger` (`#ff8a5c`), distinto de `--color-link`, e o perigo do
  escuro não usa `--state-bad`; controle da própria varredura. Na 11.10.5 falham 4 (três blocos, valores fixos nas
  regras escuras do `style8.css` e do `ds11.css`, tokens inexistentes, coral fixo) e passa o controle; na 11.10.6 passam os 5.
- Novo `tests/e2e/fase1_b5_tema_escuro.test.js` (4 testes, Chromium): em 1280 e 390 px, 20 ligações componente ↔
  token no escuro (campos, select, cabeçalho de tabela, rótulos, links, perigo, segmentado, borda do ativo, selos
  neutros, ações, chips, Configurações). A cor computada do elemento tem de ser a do token resolvido, sem congelar a
  paleta. Também o B4 no escuro (coral `rgb(255, 138, 92)`, ≥ 4,5:1, ≥ 25° de matiz do link) e o claro sem tokens do
  escuro (perigo `--state-bad`, ≥ 4,5:1). Na 11.10.5 falham os 2 de ligação (tokens inexistentes) e passam os 2 de
  preservação; na 11.10.6 passam os 4.
- Contraste do B1 (`fase1_b1_contraste_escuro.test.js`, 10 testes) e componentes do B4 (`fase1_b4_componentes.test.js`,
  6 testes): todos passam.
- Resultado: suíte E2E completa Chromium **331/331, 0 pulado**; unitários **193 ok, 1 pulado** (194 testes; o pulado
  é o mesmo da 11.10.5, sem fixture 9.x); build oficial e `--verificar` **aprovados (0 erro, 0 aviso)**.

## Riscos residuais

- **Classes sem uso no HTML atual** (`.app-header`, `.app-nav`, `.login-page`, `.bell-panel`, `.calendar-cell`): as
  regras escuras delas foram convertidas para tokens, mas nenhuma tela as usa, então a comparação não as exercita.
  Em `.app-header`, `rgba(38,33,31,.96)` virou `color-mix(--surface 96%, transparent)`, a mesma cor (a forma de
  serialização do valor computado muda). Removê-las fica para uma limpeza futura.
- **Declarações escuras sem valor fixo e já sobrescritas** pelo `ds11.css` continuam no `style8.css` (ex.: bordas de
  `.panel`/`.kpi`, fundo de `.today-card`). Não têm efeito na tela, mas deixam a leitura do `style8.css` enganosa.
  Removê-las não era necessário para o B5 e ampliaria o diff. Sugestão: limpeza num bloco próprio.
- **Tokens que só existem no escuro** (`--color-field`, `--color-link` etc.): o claro continua com seus valores nas
  regras antigas. Uma regra nova que use esses tokens fora de `html[data-theme="dark"]` fica sem cor no claro. O
  teste `tema_escuro_tokens` só cobre regras escuras.
- **SVG em `data:` URI** (seta do `select`, lupa da busca): o traço `%23f4edeb` repete `--color-text` e precisa
  mudar junto se a cor do texto do escuro mudar.
- **Cor principal personalizada:** a comparação usa a cor padrão `#a85e70`. Os tokens que dependem de `--accent`
  (`--color-active-border`, `--accent-soft`) são resolvidos no `<html>` como antes, mas cores personalizadas não
  foram medidas (o B6 trata delas).
- As capturas das evidências (14 MB, JPEG) ficam no repositório e, por estarem na raiz publicada, também no GitHub
  Pages. Não entram no cache do app nem no build.
