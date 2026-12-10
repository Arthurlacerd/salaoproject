# Salão.gestão 11.10.3 — Fase 1, bloco B3: reflow e conteúdo vazando

**Tipo:** PATCH. Correção compatível de layout encontrada na auditoria UX/UI da Fase 1 (R3, R4, H5, A7).  
**Base:** 11.10.2. **Banco:** IndexedDB nativo 1, schema 2 — sem migration, store ou índice novo.  
**Formato `.salaobackup`:** v1, sem mudança.

## O que mudou (só CSS)

| Problema | Causa | Correção |
|---|---|---|
| **R3** Atendimentos com rolagem horizontal da página no celular (+82 px em 320, +27 em 375, +12 em 390) | o filtro usa `.form-grid-3`, que vira 2 colunas `1fr 1fr` em ≤ 760 px; `1fr` não encolhe abaixo da largura mínima do campo de data (~176 px) | colunas `minmax(0, 1fr)`, `min-width: 0` nos campos e **uma coluna abaixo de 430 px** (`style8.css`). Vale também para o formulário do atendimento, que vazava em 320/375 px |
| **R4** Financeiro: datas De/Até maiores que o rótulo (320–390 px) | `input[type=date]` com largura mínima intrínseca dentro de um rótulo de 120–155 px | o campo acompanha o rótulo (`width: 100%; min-width: 0`) |
| **R4** Hoje em 760–1024 px: "R$ 1.300,00", rótulos e ícones saindo dos cartões; nome da cliente sob o valor na agenda | 4 indicadores lado a lado e agenda em 3 colunas, decididos pela largura da **tela**, numa área estreitada pelo trilho de 74 px e pela coluna lateral | decisão pela largura da **área** (container queries): 4 indicadores só com ≥ 44rem de conteúdo, senão 2; agenda da coluna principal empilha o valor abaixo de 34rem, como no celular |
| **R4** números de KPI maiores que o cartão (Financeiro, Hoje, Manutenção) | tamanho por `vw` e `white-space: nowrap` | tamanho limitado a 14% da largura do próprio cartão (`min(tamanho de antes, 14cqi)`): igual ao de antes quando cabe; textos de KPI ("IndexedDB ativo") voltam a quebrar entre palavras |
| **R4** Manutenção: "Verificar atualização" e "Informações da aplicação" fora do atalho (375–430 px) | atalhos em 2 colunas fixas; a palavra mais longa não cabia ao lado do ícone | 2 colunas só se cada atalho tiver ≥ 11.5rem, senão uma coluna; no celular a letra dos atalhos acompanha a largura (13–18 px) |
| **R4** selos "Em atendimento" saindo do cartão em 320 px; tema em Configurações em 320/390 px | `white-space: nowrap` no selo; 2 opções de tema lado a lado | selo quebra entre palavras; tema em uma coluna abaixo de 430 px |
| **H5** "PENDÊNCI AS", "ANIVERSÁ RIOS", "CANCELA MENTOS", "ATENDIMENT OS" (em todas as larguras) | `overflow-wrap: anywhere` em rótulos de caixas estreitas demais para a palavra | quebra só entre palavras (`break-word`); mini-indicadores com largura para a palavra mais longa (a sobra vai para a linha de baixo); em cartão estreito o ícone vai para cima do rótulo; Financeiro em uma coluna abaixo de 421 px, como as demais grades de KPI |
| **A7** Agenda › Pendências: texto encostado na borda e contador "2" sozinho numa linha no celular | o parágrafo fica entre o cabeçalho e a lista sem padding; o cabeçalho quebra linha no celular | só no painel de Pendências (`[data-pendencias]`): o texto recebe o recuo do cabeçalho do painel e o contador fica na linha do título |

## Escopo e cuidados

- Arquivos: `css/ds11.css` (nova seção 17) e `css/style8.css` (`.form-grid-3`). Nenhum `overflow-x: hidden` na página.
- `container-type` em `#vista`, `.dash-main`, cartões de KPI e atalhos (Chromium 105+, Safari 16+, Firefox 110+; o app já
  exige `color-mix()`, Safari 16.2+). Sem suporte, vale o layout anterior.
- Não muda a unificação de breakpoints (R2), regras de negócio, permissões, banco, migrations, backups nem fluxos.

## Testes

- Novo `tests/e2e/fase1_b3_reflow.test.js`: dados realistas (8 clientes, dia com 6 atendimentos, pendências), 10 larguras
  (320–1920) × 10 rotas (Hoje, Agenda, Atendimentos, novo atendimento, Financeiro e abas, Painel, Manutenção,
  Configurações): rolagem horizontal 0, nenhum texto fora de campos/atalhos/KPIs, nenhuma palavra partida; recuo e
  contador do bloco de pendências. Falha na 11.10.2 (11 de 11) e passa na 11.10.3.
- `tests/e2e/responsivo.test.js`: 10 larguras (incluída 760) e 20 rotas (incluídas Atendimentos, novo atendimento,
  Financeiro por aba, Painel, Serviços, Usuários e Agenda semanal).
- Resultado: suíte E2E completa Chromium 311/311; unitários 186 ok (1 pulado, igual à 11.10.2, sem fixture 9.x); build
  `--verificar` aprovado.
