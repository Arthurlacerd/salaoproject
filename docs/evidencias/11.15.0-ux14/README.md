# Evidências — 11.15.0 (UX-14: reestruturação responsiva, celular e tablet)

Gerado por `tools/visual/medir_ux14.mjs` (antes = `main` em `09a73c1`; depois = esta versão) e `tools/visual/montar_pranchas_ux14.py`.
Mesmo dia de teste do B8 (`tests/e2e/_dia_b8.js`, relógio 10/12/2026 10:40), Chromium, 10 telas × 5 larguras (360×800, 390×844, 430×932, 800×1280, 1280×800) × tema claro e escuro.
As capturas completas (PNG) ficam fora do git (`capturas/`); entram no repositório as pranchas "antes | depois" (JPEG) e as medidas (JSON).
As capturas reais citadas na missão não vieram anexadas: a auditoria usou capturas do próprio app.

- `pranchas/` — `claro-390x844-1tela.jpg` (10 telas, primeira tela), `claro-390x844-completa.jpg` (página toda: formulários, Clientes, Serviços, Agenda), `escuro-390x844-1tela.jpg`, `claro-360x800-1tela.jpg`, `claro-430x932-1tela.jpg`, `claro-800x1280-1tela.jpg` (tablet), `claro-1280x800-1tela.jpg` (desktop).
- `medidas/antes.json`, `medidas/depois.json` — por tela e largura: telas de rolagem, altura do topo e da barra inferior, área útil, alvos < 44 px, textos < 12 px, seletores cortados, conteúdo encoberto por elementos fixos, rolagem horizontal. `medidas/desktop.json` — % de pixels diferentes em 1280×800. `medidas/pendencias.json` — correção pós-revisão: posição do título das pendências depois de "Ver pendências" × fundo do topo fixo (desktop, tablet e celular, com 1 e 2 avisos visíveis).
- `medidas/320px-cabecalho.json` e `pranchas/atendimentos-320-depois.jpg` — correção da segunda revisão (GitHub Actions, 320 px): posição do botão «Registrar atendimento já concluído» (esquerda, direita e fim da área de conteúdo) em 320, 360, 390 e 430 px com o espaçamento entre letras forçado a +0, +3 e +6 %; teste U14.
- `pranchas/barra-inferior-320-antes-depois.jpg`, `medidas/barra-inferior-antes.json`, `medidas/barra-inferior-depois.json`, `medidas/barra-inferior-u15.json` (saída do próprio teste: 10 larguras × 2 temas × Hoje e Atendimentos) — correção final do «Financeiro» cortado em 320 px (teste U15): barra inferior em 320, 340, 360, 390 e 430 px, claro e escuro, Hoje e Atendimentos; por item, largura, caixa do rótulo, largura do texto e se corta; margens esquerda e direita da barra. Antes: 8 cortes e 20 de 20 barras descentradas; depois: 0 e 0.
- `medidas/tablet-desktop-barra.json` — comparação de pixels da versão anterior à correção da barra (`9997dae`) com a final em tablet (800×1280) e desktop (1280×800), 10 telas × 2 temas: 38 de 40 idênticas; 2 com 1–2 px de ruído de renderização (ver `nota`).

## Resumo (soma das 10 telas, tema claro e escuro)

| Largura | Alvos < 44 px (antes → depois) | Seletores cortados | Encobertos | Textos < 12 px | Rolagem horizontal |
|---|---|---|---|---|---|
| 360×800 | 186 → 18 | 2 → 0 | 0 → 0 | 254 → 84 | 0 → 0 |
| 390×844 | 188 → 18 | 2 → 0 | 0 → 0 | 164 → 84 | 0 → 0 |
| 430×932 | 189 → 19 | 4 → 0 | 0 → 0 | 170 → 90 | 0 → 0 |
| 800×1280 | 213 → 212 | 4 → 0 | 0 → 0 | 230 → 150 | 0 → 0 |
| 1280×800 | 226 → 226 | 4 → 0 | 0 → 0 | 176 → 176 | 0 → 0 |

Celular: topo fixo 165–198 px → 62 px; barra inferior 68 → 56 px; área útil (altura – topo – barra) em 390×844: 611 → 726 px.
Rolagem (telas de 844 px, 390 px de largura, claro): Novo agendamento 2,34 → 1,65; Novo cliente 1,53 → 1,05; Clientes 3,30 → 2,57; Serviços 2,30 → 1,83; Despesas 1,75 → 1,33; Agenda 2,76 → 2,61.
O que sobra de "< 12 px" no celular são rótulos de gráficos (SVG do Financeiro) e textos pequenos de Configurações — pendências registradas no PR. Desktop e tablet (alvos de toque): o desktop não foi alvo da missão e permanece como estava.
Desktop: ver `medidas/desktop.json` e o changelog (`docs/CHANGELOG_11_15_0.md`).

Observações de método: "encobertos" considera só a barra inferior e o botão + (o topo fixo cobre, por definição, o que já rolou para cima); a folga de 6 px na medida de seletores cortados absorve arredondamento de fonte. A linha "antes" foi medida com a mesma ferramenta em uma cópia de `main` (`09a73c1`).
