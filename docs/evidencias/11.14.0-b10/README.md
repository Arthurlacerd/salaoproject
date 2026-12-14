# Evidências — 11.14.0 (Fase 1, B10: elevação e poluição visual — piloto na tela Hoje)

Gerado por `node tools/visual/medir_b10.mjs` (padrão: `--antes 5f9638a`, a 11.13.1 em `main`); pranchas por
`python3 tools/visual/montar_pranchas_b10.py docs/evidencias/11.14.0-b10/capturas docs/evidencias/11.14.0-b10/pranchas`.
A ferramenta monta duas cópias do app: **antes** = 11.13.1; **depois** = a mesma árvore com `css/` e `js/` da branch (exceto
`js/versao.js`, reconstruído com `construir_pwa.py --raiz`; por isso o rodapé das capturas diz 11.13.1 nas duas). As duas recebem os
mesmos dados (`tests/e2e/_dia_b8.js`: um atendimento em cada situação, duas pendências de dias anteriores, uma despesa e 8 clientes), o mesmo
relógio (quinta-feira 10/12/2026 10:40, America/São_Paulo) e `prefers-reduced-motion`. Tamanhos: 320×700, 390×844, 768×1024 e 1280×900 px,
tema claro e escuro, `deviceScaleFactor` 2. As capturas PNG (`capturas/`) ficam fora do git; as pranchas JPEG estão em `pranchas/`.

## 1. Hoje, antes × depois (`medidas/hoje.json`, `pranchas/hoje-<tema>-<largura>-{1atela,completa}.jpg`)

Resultados iguais nos dois temas.

| Medida | 320 | 390 | 768 | 1280 |
|---|---|---|---|---|
| sombras md/lg na primeira tela | 5 → **1** | 5 → **1** | 12 → **1** | 11 → **1** |
| sombras md/lg na página inteira | 10 → **1** | 10 → **1** | 13 → **1** | 13 → **1** |
| sombras na primeira tela | 15 → 3 | 17 → 3 | 30 → 3 | 28 → 3 |
| sombras na página inteira | 48 → 8 | 48 → 8 | 53 → 8 | 53 → 8 |
| elementos com texto < 12 px | 32 → **0** | 27 → **0** | 27 → **0** | 27 → **0** |
| rolagem horizontal | 0 | 0 | 0 | 0 |
| botão flutuante tocando a barra inferior | não | não | — (sem botão) | — (sem botão) |
| texto da tela e número de controles | iguais | iguais | iguais | iguais |

O único md depois é `section.panel.next-card` (o próximo atendimento). Sombras por papel depois (1280 px, claro): hero, atalhos, painéis, indicadores, Clientes, tiles de
ícone e de números, eyebrow, selos, cartões de agendamento, "Mais ações", marca, rede, perfil, botões de ícone e campo de busca = **0**; "Consultar", ações principais dos
cartões e "Agendar" = 2,5 px (sm); o próximo atendimento = 4 px (md).

Origem dos 27 textos < 12 px (11,5 px): `css/style8.css:135,138` (`.appt-time span/small`, `.appt-money small`); em 320 px, +5 rótulos da barra inferior (10,88 px, `ds11.css:361`).

## 2. As outras telas não mudaram (`medidas/telas.json`)

Para cada uma das 34 rotas da administração (Hoje e as 33 outras: Agenda e suas visões, Atendimentos, formulários, Clientes, Serviços, Painel, Financeiro e abas, Despesas, Dados, Desfazer,
Privacidade, Usuários, Configurações, Minha senha, Auditoria, Instalar, Integridade, Diagnóstico, Manutenção, Sobre), em 2 temas × 4 tamanhos, a ferramenta compara antes × depois **pela identidade estrutural**
de cada elemento do `<body>`, e não pela posição na lista:

- **Identidade:** o caminho do elemento na árvore — tag, `id`, classes e posição entre irmãos equivalentes em cada nível (ex.: `body > div.shell[0] > main#conteudo-principal.container[0] > div#vista[0] > section.dash-hero[0]`).
  A única classe ignorada é `tela-hoje` do próprio `<body>` (verificada à parte). Elemento que existe só de um lado, em outro lugar da árvore, com outra classe ou id, ou irmãos trocados de ordem = **falha estrutural**;
  o estilo de elementos diferentes **nunca é comparado entre si**.
- **63 propriedades calculadas** por elemento (as 15 da primeira versão foram mantidas): sombra; largura, cor e estilo das bordas dos 4 lados; os 4 raios; contorno (estilo, largura, cor, deslocamento);
  decoração do texto (linha, cor, estilo, espessura, deslocamento); `filter`, `backdrop-filter`, `mix-blend-mode`; tipografia (família, tamanho, peso, estilo, altura de linha, espaçamentos, alinhamento, quebra, reticências);
  cor e fundo (inclusive `background-image`); transformação, exibição, visibilidade, posição, overflow, `z-index`, cursor, opacidade; largura, altura, margens, preenchimentos e `gap`.
- **Fora da Hoje, qualquer diferença de estilo ou de estrutura é falha** (a ferramenta sai com código 1); na Hoje, diferença de estilo é esperada e diferença de estrutura também é falha (o HTML da Hoje é o mesmo).
- Controle negativo: comparando com a versão anterior do piloto (`--antes 7e9a367`, em que o cabeçalho da Hoje ainda tinha a classe `hoje-marca`), a ferramenta aponta a diferença estrutural na Hoje nas 8 combinações e sai com código 1.

| | Telas | Comparações | Com diferença |
|---|---|---|---|
| Fora da Hoje | 33 | 264 | **0** de estilo e **0** de estrutura (109.300 elementos medidos; rolagem horizontal igual) |
| Hoje | 1 | 8 | 8 de 8 com diferença de estilo (esperado); **0** de estrutura |

Em todas as 34 rotas a ferramenta também registra a classe do `<body>` depois do desenho: **`tela-hoje` só na Hoje** (8 de 8 combinações) e **vazia em todas as outras** (264 de 264).

Nota de método (correção da revisão): `medidas/hoje.json` agora registra, para cada papel (hero, atalhos, painéis, selos, campos…), **todas** as ocorrências visíveis (`{ n, valores }`) e todas as sombras de cada lista; antes só a primeira ocorrência. Numa execução intermediária apareceu uma diferença fora da Hoje (`atendimento/6/editar`, escuro, 1280 px, `.conflict-box`): é o aviso de conflito do formulário, calculado com atraso (debounce) e medido no meio da troca. A ferramenta passou a esperar o aviso assentar nas duas cópias, e duas execuções seguintes deram 0 diferenças.

Não existe tela, rota ou componente "Metas" nesta base (nenhuma ocorrência em `js/` ou `css/`).

## 3. Hierarquia e decisões

Ver `docs/CHANGELOG_11_14_0.md` (três níveis de elevação, G4, AC2 e a lista do que ficou para a etapa posterior: G2, G13, CF1, generalização da casca e varredura global de textos < 12 px).
