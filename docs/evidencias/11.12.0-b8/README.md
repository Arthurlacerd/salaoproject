# Evidências — 11.12.0 (Fase 1, B8: hierarquia de Hoje e Agenda, ações dos cartões e atalhos)

Gerado por `node tools/visual/medir_b8.mjs` (padrão: `--antes bb4e25c`, 11.11.0 em `main`); pranchas por
`python3 tools/visual/montar_pranchas_b8.py docs/evidencias/11.12.0-b8/capturas docs/evidencias/11.12.0-b8/pranchas`.
A ferramenta monta duas cópias do app: **antes** = 11.11.0; **depois** = a mesma árvore com `css/` e `js/` da branch
(exceto `js/versao.js`, reconstruído com `construir_pwa.py --raiz`; por isso o rodapé das capturas diz 11.11.0 nas
duas). As duas recebem os mesmos dados (`tests/e2e/_dia_b8.js`: um atendimento em cada situação — falta, realizado e
pago, realizado com saldo, em atendimento, confirmado, agendado, cancelado e um encaixe — e duas pendências de dias
anteriores), o mesmo relógio (quinta-feira 10/12/2026 10:40, America/São_Paulo), `prefers-reduced-motion` e os mesmos
usuários (administração, recepção e funcionário). Medidas em px a partir do topo da janela, sem rolar. Nas fases
medidas nos dois temas (Hoje, botão + e Agenda: 32 cenas por tema), **o tema escuro dá exatamente os mesmos números do
claro** (JSON idêntico, cena a cena); cartões, ações e atalhos foram medidos no claro.

## 1. Tela Hoje — H1, H2 (`medidas/hoje.json`, `pranchas/hoje-*.jpg`)

"Limite" = onde acaba a área livre da primeira tela: o topo da barra inferior (antes) ou da faixa do botão + (depois,
no celular). "Agenda" = título "Agenda de hoje"; "1º cartão" = fim do horário e do nome da cliente do primeiro cartão.

| Janela | | Atalhos | Próximo atendimento | Agenda | 1º cartão | Indicadores | Limite | Agenda na 1ª tela | Altura da página |
|---|---|---|---|---|---|---|---|---|---|
| 390 × 844 | antes | 405 (255 de altura) | 3676 (lateral, abaixo de tudo) | 1271 | 1356 | 684 | 764 | não | 5170 |
| | **depois** | **fora** (no +) | **347** | **564** | **649** | 2510 (abaixo da agenda) | 676 | **sim** | 3620 |
| 1280 × 900 | antes | 374 (181) | 793 (lateral) | 1018 | 1115 | 579 | 900 | não | 2835 |
| | **depois** | 310 (**56**) | **403** | **578** | **675** | 390 (lateral) | 900 | **sim** | 2349 |
| 768 × 1024 | antes | 353 (269) | 1021 | 1250 | 1348 | 646 | 1024 | não | 3705 |
| | **depois** | 287 (**56**) | **380** | **601** | **698** | 367 (lateral) | 1024 | **sim** | 2733 |
| 320 × 640 | antes | 457 (429) | 4551 | 1546 | 1656 | 910 | 560 | não | 6066 |
| | **depois** | **fora** | **380** (inteiro na 1ª tela) | 655 | 765 | 3033 | 472 | não (ver limites) | 4168 |

**Repetições** (texto visível da tela, as quatro larguras, os dois temas; antes → depois):

| Informação | Antes | Depois | Onde aparecia |
|---|---|---|---|
| previsto do dia | 3 | **1** | resumo do topo, indicador "Recebido hoje", cartão "Financeiro de hoje" |
| recebido hoje | 2 | **1** | indicador, cartão "Financeiro de hoje" |
| pendências (contagem) | 2 | **1** | indicador, cartão "Financeiro de hoje" |
| próximo atendimento | 2 | **1** | aviso "Próximo: 11:00 — Daniela Rocha (…)", cartão Próximo atendimento |
| aniversário | 2 | **1** | aviso "Aniversário hoje: Helena Prado.", cartão Clientes (com o nome) |
| VIP sem agenda | 2 | **1** | aviso "1 cliente(s) VIP estão sem agendamento.", cartão Clientes |
| janelas livres | 2 | **1** | resumo do topo, indicador "Horários livres" |

O topo passou de "HOJE · 10/12/2026 · Quinta-feira Bom dia! Você tem 6 atendimento(s), R$ 2.030,00 previstos e 2
janela(s) livre(s)." para "HOJE · 10/12/2026 · Quinta-feira Bom dia!". Os avisos de atraso continuam (não há atrasos
neste relógio, por isso a lista de avisos não aparece no depois).

## 2. Cartões — H3, H7 (`medidas/cartoes.json`, `pranchas/cartoes-*.jpg`)

Hoje, Agenda (dia e pendências) e o detalhe de cada um dos 10 atendimentos, 390 e 1280 px, administração: **44 cartões**.

| | Antes | Depois |
|---|---|---|
| Máximo de ações à vista num cartão | **6** | **2** |
| Cartões com mais de duas ações à vista | 24 de 44 | **0** |
| Cartões com mais de um selo | 44 de 44 (situação + pagamento; o encaixe tinha três) | **0** |
| Ações à vista por cartão | 1: 12 · 2: 8 · 5: 16 · 6: 8 | 1: 12 · 2: 32 |

Exemplos (390 px; "menu" = "Mais ações"):

| Cartão | Antes (à vista) | Depois (à vista + menu) | Pagamento antes → depois |
|---|---|---|---|
| Agendado | Confirmar, Falta, Cancelar, Editar / remarcar, Pagamento | **Confirmar**, Mais ações: Receber, Editar / remarcar, Falta, Cancelar | selo Pendente + "A receber R$ 320,00" → "A receber R$ 320,00" |
| Confirmado | Iniciar, Falta, Cancelar, Editar / remarcar, Pagamento | **Iniciar**, Mais ações: Receber, Editar / remarcar, Falta, Cancelar | selo + texto → texto |
| Em atendimento | Concluir, Falta, Cancelar, Editar / remarcar, Pagamento | **Concluir**, Mais ações: Receber, Editar / remarcar, Falta, Cancelar | selo + texto → texto |
| Realizado com saldo | Editar / remarcar, Pagamento | **Receber**, Mais ações: Consultar, Editar / remarcar | selo Parcial + "A receber R$ 170,00" → "Parcial · a receber R$ 170,00" |
| Encaixe com saldo | Editar dados, Pagamento | **Receber**, Mais ações: Consultar, Editar dados | três selos → "A receber R$ 90,00" ("Encaixe" segue na coluna do horário) |
| Realizado e pago | Editar / remarcar | Mais ações: Consultar, Editar / remarcar | selo Pago → "Pago" |
| Pendência (Agendado, 08/12) | Confirmar, Falta, Cancelar, Foi realizado, Editar / remarcar, Pagamento | **Foi realizado**, Mais ações: Confirmar, Receber, Editar / remarcar, Falta, Cancelar | selo + texto → texto |
| Falta | Editar / remarcar | Editar / remarcar (direto: é a única) | selo Pendente + "A receber R$ 45,00" → "A receber R$ 45,00" |
| Cancelado | Editar / remarcar | Editar / remarcar (direto: é a única) | "Cancelado" duas vezes (situação e pagamento) → uma |

## 3. Nenhuma ação removida (`medidas/acoes.json`)

Ações de cada cartão (à vista + "Mais ações"), identificadas pelo que fazem (`status:<nova situação>` ou
`link:<endereço>`), para **administração, recepção e funcionário**, em Hoje, Agenda e nos 10 detalhes: **66 cartões**
comparados com a 11.11.0.

- **Removidas: 0.**
- **Novas: 9**, todas **Consultar** (`link:#/atendimento/ID`, o mesmo destino do nome da cliente) nos três realizados de
  Hoje, para os três perfis.
- **Iniciar num Agendado: nenhum**, em nenhum perfil (o do dia e a pendência de 08/12, em Hoje, Agenda e detalhe). Pela
  decisão de produto, o Agendado tem Confirmar como ação principal e Iniciar só aparece a partir de Confirmado, como na
  11.11.0; o funcionário (sem `agenda.gravar`) não tem ação no cartão do Agendado, como antes.
- **Rótulos trocados: 32**, todos "Pagamento" → **"Receber"** (mesmo link `#/atendimento/ID/pagamento`), administração e
  recepção (o funcionário não tem `pagamentos.gravar`, nem antes nem depois).

## 4. Botão + no celular — G5 (`medidas/fab.json`, `pranchas/fab-*.jpg`)

Com o botão invisível, o que aparece em 49 pontos da área dele (grade 7 × 7), rolando cada tela do topo ao fim em
passos de 40 px. Qualquer elemento da tela nesses pontos é conteúdo que o botão cobre. 13 telas × 390 e 320 px × 2
temas = **52 cenas**.

| 390 px (claro = escuro) | Antes: elementos cobertos (posições de rolagem com algo coberto) | Depois |
|---|---|---|
| Hoje | 111 (105 de 110) | **0** (0 de 71) |
| Agenda | 46 (48 de 52) | **0** (0 de 39) |
| Atendimentos | 55 (48 de 53) — 10 campos de filtro | **0** (0 de 49) |
| Clientes | 39 (46 de 50) | **0** (0 de 50) |
| Financeiro | 79 (78 de 82) | **0** (0 de 82) |
| Financeiro › Pendências | 7 (6 de 10) | **0** (0 de 11) |
| Serviços | 32 (24 de 29) | **0** (0 de 29) |
| Painel | 38 (31 de 35) | **0** (0 de 36) |
| Manutenção | 40 (50 de 55) | **0** (0 de 55) |
| Detalhe do atendimento | 33 (31 de 35) | **0** (0 de 35) |
| Novo atendimento (formulário) | 23 (25 de 30) — 13 campos e rótulos | botão fora da tela |
| Registrar pagamento (formulário) | 9 (8 de 12) — 4 campos | botão fora da tela |
| Despesas (formulário) | 19 (13 de 17) — 4 campos | botão fora da tela |

- **Total, 390 px:** antes 531 elementos cobertos (34 campos e rótulos, 30 valores, 45 ações, 422 outros: textos,
  títulos e fundos de cartão), em 513 das 570 posições de rolagem; **depois 0, em 0 das 457**. **320 px:** antes 624
  (55 campos, 40 valores, 61 ações), **depois 0**.
- **Todas as cenas:** antes 52 de 52 com algo sob o botão; depois **0 de 40** (nas outras 12, formulários, o botão sai).
- O teste `fase1_b8_hierarquia` (C5) confere também: o fim de cada tela acima da faixa, a barra inferior inteira, o
  toque na faixa sem atravessar e o botão fora dos formulários e com campo de texto em foco.

## 5. Agenda — A1, A2 (`medidas/agenda.json`, `pranchas/agenda-*.jpg`)

| Janela | | Barra de data | Resumo do dia | Aviso das pendências | Lista do dia | Painel de pendências | ← data → numa linha |
|---|---|---|---|---|---|---|---|
| 390 × 844 | antes | 1372 (345 de altura) | 1739 | — | 1851 | **438** (antes da data) | não |
| | **depois** | **438 (192)** | 652 | 708 (67) | 847 | 1343 (depois da lista) | **sim** |
| 1280 × 900 | antes | 876 (146) | 1044 | — | 1136 | **350** | sim |
| | **depois** | **350** (146) | 518 | 554 (44) | 670 | 1099 | sim |

Página da Agenda em 390 px: 2878 → 2329 px. Em 1280 px: 1699 → 1759 px (+60: o aviso novo).

## 6. Atalhos — G5 (`medidas/atalhos.json`, `pranchas/atalhos.jpg`)

| Largura | Antes | Depois |
|---|---|---|
| 390 | 3 linhas, 255 px | **fora da tela Hoje** (o botão + tem os mesmos cinco) |
| 700 | 3 linhas, 269 px | **1 linha, 51 px** (sem ícone) |
| 768 | 3 linhas, 269 px | **1 linha, 56 px** (sem ícone) |
| 1024 | 2 linhas, 174 px | **1 linha, 56 px** (com ícone) |
| 1100 | 2 linhas, 177 px | **1 linha, 56 px** (sem ícone) |
| 1280 | 2 linhas, 181 px | **1 linha, 56 px** (com ícone) |

Nenhuma palavra partida em nenhuma largura (antes e depois). O teste C6 confere 700, 768, 1024, 1100, 1280 e 1600 px.

## Pranchas

| Arquivo | Conteúdo |
|---|---|
| `hoje-{claro,escuro}-{390,1280}.jpg` | primeira tela, antes \| depois |
| `hoje-{claro,escuro}-{390,1280}-inteira.jpg` | página inteira, antes \| depois |
| `hoje-{claro,escuro}-320-768.jpg` | primeira tela em 320 e 768 px |
| `cartoes-{390,1280}.jpg` | um cartão por situação: antes \| depois \| depois com "Mais ações" aberto |
| `fab-{claro,escuro}-{390,320}.jpg` | telas roladas e formulários, antes (cima) \| depois (baixo) |
| `agenda-{claro,escuro}-{390,1280}.jpg`, `agenda-{claro,escuro}-390-inteira.jpg` | Agenda, antes \| depois |
| `atalhos.jpg` | atalhos por largura, antes \| depois |

As capturas completas ficam em `capturas/` (fora do git; regeradas pela ferramenta).
