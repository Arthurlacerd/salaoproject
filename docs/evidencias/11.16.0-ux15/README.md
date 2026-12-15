# Evidências — 11.16.0 (UX-15: cartões de Clientes clicáveis e com hierarquia visual)

Gerado por `tools/visual/medir_ux15.mjs` (antes = `main` em `cad369b`; depois = esta versão) e `tools/visual/montar_pranchas_ux15.py`.
Mesmo dia de teste do B8 (`tests/e2e/_dia_b8.js`, relógio 10/12/2026 10:40), Chromium. As capturas PNG ficam fora do git; entram as pranchas (JPEG) e as medidas (JSON).

- `pranchas/clientes-LARGURA-TEMA.jpg` — 1º cartão/linha de Clientes, **antes | depois**, em quatro estados (repouso, hover com o mouse sobre o telefone, pressionado, foco por teclado). Larguras 320×640, 390×844, 760×1000, 761×1000, 800×1280 (tela de toque: só repouso e foco) e 1280×800; tema claro e escuro.
- `medidas/medidas-antes.json`, `medidas/medidas-depois.json` — por largura/tema/estado: modo (`grid` ≤ 699, `block` 700–760, `table-row` ≥ 761), `transform`, `box-shadow`, fundo, cursor, sublinhado do nome, anel de foco, alvo e `aria-label` de «Agendar».
- `medidas/outras-telas.json` — comparação de pixels antes × depois de 9 telas fora de Clientes (Hoje, Agenda, Atendimentos, Novo agendamento, Novo cliente, Serviços, Financeiro, Despesas, Configurações) em 390×844 e 1280×800. A única diferença é o rótulo «versão 11.15.0 → 11.16.0» do rodapé (faixa de ~12 px no fim da tela; `area_da_diferenca`); as demais telas têm 0 pixel diferente.
- `medidas/testes-ux15.json` — saída do próprio teste `tests/e2e/ux15_clientes_cartao.test.js` (cliques, anel de foco e contraste, estilos por estado, medidas responsivas).

## Resumo (390×844 claro, cartão)

| | Antes | Depois |
|---|---|---|
| Nome | sublinhado | sem sublinhado |
| Clique fora do nome | nada acontece | abre a ficha |
| Hover | nenhum | cartão levanta (`translate(-2px,-2px)` + `--shadow-md`) |
| Pressionado | nenhum | cartão afunda (`translate(2px,2px)`, sem sombra) |
| Foco por teclado | anel só em volta do nome | anel de 3 px no cartão inteiro, por dentro |
| «Agendar» | sem contexto para leitor de tela | `aria-label="Agendar para NOME"`; alvo 44 px (cartão e toque ≥ 700 px) |
