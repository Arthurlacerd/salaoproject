# Salão.gestão 11.10.5 — Fase 1, bloco B4 sem G3: componentes

**Tipo:** PATCH. Correções compatíveis de componentes encontradas na auditoria UX/UI da Fase 1 (CP1, U1, CP3, AC5).  
**Base:** 11.10.4. **Banco:** IndexedDB nativo 1, schema 2 — sem migration, store ou índice novo.  
**Formato `.salaobackup`:** v1, sem mudança. **Permissões e valores gravados:** sem mudança.

## O que mudou

| Item | Problema | Causa | Correção |
|---|---|---|---|
| CP1 | Os 13 `<button class="text-link">` (Desativar/Ativar, Excluir, Redefinir senha, Baixar, Restaurar, Corrigir data, Remover data, Baixar cópia do estado atual, Atualizar agora…) apareciam com fundo cinza e borda de botão do navegador (claro: `#efefef` + borda 2px *outset*; escuro: `#6b6b6b`, texto a 3,17:1), em Arial, destoando dos links reais | `.text-link` só definia cor e sublinhado; o `<button>` mantinha o estilo nativo | `css/ds11.css` §19: `background: none; border: 0; padding: 0; font: inherit`, com o mesmo peso/tamanho do link (DM Sans 800, `--fs-sm`), altura mínima de 24 px, contorno de foco de 2px na cor principal e área de toque maior em tela de toque (`pointer: coarse`: 8px 4px) |
| CP1 | Ações destrutivas sem distinção visual | — | variante `.text-link-danger` (cor `--state-bad` do DS) em **Desativar** (serviço e usuário), **Excluir** (despesa) e **Remover data** (Integridade). Ativar, Redefinir senha, Restaurar e as demais continuam com a cor comum |
| U1 | Usuários mostrava o valor interno (`recepcao`, `admin`) e o seletor de perfil tinha opções longas, cortadas no celular | o texto da tabela era o próprio valor gravado | `js/ui/views.js`: rótulos **Administrador**, **Recepção**, **Funcionário** na tabela e no seletor; a descrição de cada perfil saiu da opção para um texto de ajuda abaixo do campo (`.settings-field-help`, já usado em Configurações). O `value` das opções e o valor gravado não mudam |
| CP3 | "Atualizar agora" (aviso de nova versão) com o backup antes de atualizar desativado pedia confirmação no diálogo nativo do navegador | chamada direta ao diálogo nativo em `js/app.js` | usa `confirmar()` de `js/ui/util.js` (diálogo do app: `role="alertdialog"`, foco preso, Escape cancela, foco devolvido), com o mesmo título e botões da Manutenção: **Cancelar** / **Atualizar sem backup**, em modo de perigo. Cancelar não pede a atualização nem cria cópia; o botão volta a "Atualizar agora" com o foco nele |
| AC5 | As abas do Financeiro não indicavam a aba ativa aos leitores de tela (a Agenda já indicava) | faltava o atributo | `aria-current="page"` só na aba ativa; aparência e endereços iguais |

Era o único uso de diálogo nativo do navegador no código da aplicação.

## Escopo e cuidados

- Arquivos de aplicação: `css/ds11.css` (nova seção 19), `js/ui/views.js`, `js/app.js`.
- **G3 não foi implementado**: nenhuma mudança em KPIs, na regra posicional, em `.kpi-accent` ou no destaque de "Visitas".
- Sem mudança em regras de negócio, IndexedDB, backup/restauração, pagamentos, service worker, identidade do PWA ou
  fluxo de agendamento. B5 e B6 não foram antecipados.
- Links `<a class="text-link">` não mudaram.

## Testes

- Novo `tests/e2e/fase1_b4_componentes.test.js` (6 testes): CP1 em 390/768/1024/1280 px nos temas claro e escuro
  (Serviços, Despesas, Usuários, Dados e backup, Manutenção), foco por teclado e área de toque; U1 (rótulos, seletor sem
  corte em 390 e 1280 px, valor gravado); CP3 (diálogo do app, Tab preso, Escape, Cancelar, retorno do foco, confirmar);
  AC5 (uma única aba com `aria-current="page"`). Os 6 falham na 11.10.4 e passam na 11.10.5.
- Novo `tests/unit/sem_dialogo_nativo.test.js`: varredura de `js/` e `sw.js` por diálogos nativos (`confirm`, `alert`,
  `prompt`). Falha na 11.10.4 (aponta `js/app.js`) e passa na 11.10.5.
- Resultado: suíte E2E completa Chromium 327/327 (0 pulados; inclui `teclado_foco`, `responsivo` e `configuracoes_2`);
  unitários 188 ok (1 pulado, igual à 11.10.4, sem fixture 9.x); build `--verificar` aprovado (0 erro, 0 aviso).
