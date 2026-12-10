# Salão.gestão 11.10.5 — Fase 1, bloco B4 sem G3: componentes

**Tipo:** PATCH. Correções compatíveis de componentes encontradas na auditoria UX/UI da Fase 1 (CP1, U1, CP3, AC5).  
**Base:** 11.10.4. **Banco:** IndexedDB nativo 1, schema 2 — sem migration, store ou índice novo.  
**Formato `.salaobackup`:** v1, sem mudança. **Permissões e valores gravados:** sem mudança.

## O que mudou

| Item | Problema | Causa | Correção |
|---|---|---|---|
| CP1 | Os 13 `<button class="text-link">` (Desativar/Ativar, Excluir, Redefinir senha, Baixar, Restaurar, Corrigir data, Remover data, Baixar cópia do estado atual, Atualizar agora…) apareciam com fundo cinza e borda de botão do navegador (claro: `#efefef` + borda 2px *outset*; escuro: `#6b6b6b`, texto a 3,17:1), em Arial, destoando dos links reais | `.text-link` só definia cor e sublinhado; o `<button>` mantinha o estilo nativo | `css/ds11.css` §19: `background: none; border: 0; padding: 0; font: inherit`, com o mesmo peso/tamanho do link (DM Sans 800, `--fs-sm`), altura mínima de 24 px, contorno de foco de 2px na cor principal e área de toque maior em tela de toque (`pointer: coarse`: 8px 4px) |
| CP1 | Ações destrutivas sem distinção visual | — | variante `.text-link-danger` (claro: `--state-bad` do DS; escuro: coral quente `#ff8a5c`, local do componente) em **Desativar** (serviço e usuário), **Excluir** (despesa) e **Remover data** (Integridade). Ativar, Redefinir senha, Restaurar e as demais continuam com a cor comum |
| U1 | Usuários mostrava o valor interno (`recepcao`, `admin`) e o seletor de perfil tinha opções longas, cortadas no celular | o texto da tabela era o próprio valor gravado | `js/ui/views.js`: rótulos **Administrador**, **Recepção**, **Funcionário** na tabela e no seletor; a descrição de cada perfil saiu da opção para um texto de ajuda abaixo do campo (`.settings-field-help`, já usado em Configurações). O `value` das opções e o valor gravado não mudam |
| U1 (768 px) | a tabela de Usuários já rolava na horizontal; os rótulos completos a alargariam em 7–19 px | — | na coluna de ações das tabelas, "Redefinir senha" pode quebrar em duas linhas quando falta espaço (a coluna já empilha os botões). Usuários em 768 px: 698 px na 11.10.4 → 667 px. Em 1024 e 1280 px nada quebra; Serviços e Despesas não mudam (ações de uma palavra) |
| CP3 | "Atualizar agora" (aviso de nova versão) com o backup antes de atualizar desativado pedia confirmação no diálogo nativo do navegador | chamada direta ao diálogo nativo em `js/app.js` | usa `confirmar()` de `js/ui/util.js` (diálogo do app: `role="alertdialog"`, foco preso, Escape cancela, foco devolvido), com o mesmo título e botões da Manutenção: **Cancelar** / **Atualizar sem backup**, em modo de perigo. Cancelar não pede a atualização nem cria cópia; o botão volta a "Atualizar agora" com o foco nele |
| AC5 | As abas do Financeiro não indicavam a aba ativa aos leitores de tela (a Agenda já indicava) | faltava o atributo | `aria-current="page"` só na aba ativa; aparência e endereços iguais |

Era o único uso de diálogo nativo do navegador no código da aplicação.

### Revisão de Design

- No escuro, o perigo usava `--state-bad` (`#f3a6ae`), a 8° de matiz do rosa dos links (`#ffb3c4`). Passou para
  `#ff8a5c` (coral quente, 37° de distância), com 6,99:1 sobre o fundo das tabelas e ≈ 5,9:1 no pior fundo do tema
  (`--state-bad-bg`). O token global `--state-bad` não mudou; alertas, badges e diálogos seguem iguais. O claro não muda.
- Os rótulos completos dos perfis foram mantidos.

## Escopo e cuidados

- Arquivos de aplicação: `css/ds11.css` (nova seção 19), `js/ui/views.js`, `js/app.js`.
- **G3 não foi implementado**: nenhuma mudança em KPIs, na regra posicional, em `.kpi-accent` ou no destaque de "Visitas".
- Sem mudança em regras de negócio, IndexedDB, backup/restauração, pagamentos, service worker, identidade do PWA ou
  fluxo de agendamento. B5 e B6 não foram antecipados.
- Links `<a class="text-link">` não mudaram.

## Testes

- Novo `tests/e2e/fase1_b4_componentes.test.js` (6 testes): CP1 em 390/768/1024/1280 px nos temas claro e escuro
  (Serviços, Despesas, Usuários, Dados e backup, Manutenção; no escuro, matiz do perigo a ≥ 25° do link), foco por teclado e área de toque; U1 (rótulos, seletor sem
  corte em 390 e 1280 px, largura da tabela em 768 px, valor gravado); CP3 (diálogo do app, Tab preso, Escape, Cancelar, retorno do foco, confirmar);
  AC5 (uma única aba com `aria-current="page"`). Os 6 falham na 11.10.4 e passam na 11.10.5.
- Novo `tests/unit/sem_dialogo_nativo.test.js`: varredura de `js/` e `sw.js` por diálogos nativos (`confirm`, `alert`,
  `prompt`). Falha na 11.10.4 (aponta `js/app.js`) e passa na 11.10.5.
- Resultado (após a revisão de Design): suíte E2E completa Chromium 326/327 na rodada completa, 0 pulados. A única falha foi um tempo esgotado em `concorrencia_edicao` (aviso de conflito entre duas abas, sem relação com CSS), que passou em 2 execuções isoladas e na rodada completa anterior (327/327). A suíte inclui `teclado_foco`, `responsivo` e `configuracoes_2`;
  unitários 188 ok (1 pulado, igual à 11.10.4, sem fixture 9.x); build `--verificar` aprovado (0 erro, 0 aviso).
