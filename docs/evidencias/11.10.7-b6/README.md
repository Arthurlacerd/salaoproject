# Evidências — 11.10.7 (Fase 1, B6: contraste garantido para qualquer cor principal)

## Varredura de cores (`tests/e2e/fase1_b6_cores.test.js`)

8 cores do relatório da Fase 1 (`#a85e70`, `#e8a0b4`, `#f2c94c`, `#8fd3ff`, `#7cfc00`, `#ffffff`, `#1e3a8a`, `#000000`)
+ 50 cores aleatórias (mulberry32, semente `0xB6`), temas claro e escuro, 8 telas a 1280 px e 3 a 390 px.
Razão WCAG sem arredondamento, com transparências compostas sobre o fundo real.

| | Claro | Escuro |
|---|---|---|
| Textos medidos (58 cores × 11 telas) | 56.956 | 56.956 |
| Textos sobre a cor principal | 5.920 | 5.510 |
| Menor razão de texto sobre a cor | **4,55:1** | **4,53:1** |
| Menor indicador ativo (menu, barra inferior, segmentado, abas, chip, dia de hoje) | **3,01:1** | **3,38:1** |
| Foco (58 cores) | ≥ 3:1 em todos | ≥ 3:1 em todos |
| `:hover` dos botões sobre a cor (pixels reais, 8 cores) | ≥ 4,67:1 | ≥ 4,67:1 |
| Reprovações novas causadas pela cor | 0 | 0 |

Por cor: `medidas/varredura-58-cores.json`. A única reprovação que já existe com a cor padrão e não depende dela é o
serviço do atendimento na semana da Agenda (`a.week-appt > small`, tema claro), fora do B6.

## Cor padrão: 11.10.6 × 11.10.7 (`tools/visual/comparar_tema.mjs --arvore --antes 1206aa5`)

43,9 milhões de valores computados (claro e escuro, 1280 e 390 px, 22 rotas + 8 extras + componentes, `:hover` e
`:focus` forçados). Nenhum fundo, tamanho ou posição de componente mudou. Classificação completa das 85.553
diferenças em `medidas/comparacao-11.10.6/classificacao.json` (tabela no `docs/CHANGELOG_11_10_7.md`). Tokens: só
acrescentados (`--accent-ink`, `--accent-dark-ink`, `--accent-strong`, `--accent-text`, `--accent-hover` e, no escuro,
`--accent-fill-border`); `--color-on-accent` do escuro `#fff` → `#ffffff` (mesma cor).

## Capturas (`capturas/`)

- `antes-depois-{claro,escuro}-{hoje1280,fin1280,agenda390}.png`: 11.10.6 à esquerda, 11.10.7 à direita, 8 cores.
- `config-previa-{claro,escuro}-1280.png`: prévia e aviso em Configurações para as 8 cores.

Capturas individuais, o JSON completo da varredura e as diferenças brutas (16 MB) ficam fora do repositório.
