# Evidências — 11.11.0 (Fase 1, B7: tabelas no tablet e cortes de layout)

Gerado por `node tools/visual/medir_tabelas.mjs` (padrão: `--antes 3224739`, 11.10.7 em `main`). A ferramenta monta duas
cópias do app: **antes** = 11.10.7; **depois** = a mesma árvore com `css/` e `js/` da branch (exceto `js/versao.js`,
reconstruído com `construir_pwa.py --raiz`). As duas cópias recebem os mesmos dados (`tests/e2e/_tabelas_b7.js`:
clientes com nome longo e etiquetas, serviços, recebimentos com estorno, despesas, um segundo usuário e registros
inválidos para a Integridade), o mesmo relógio (10/12/2026 12:00, America/São_Paulo) e `prefers-reduced-motion`.

As seis tabelas da auditoria: **Clientes** (Total recebido + Agendar), **Serviços** (Preço + Editar/Desativar),
**Recebimentos** (Financeiro › Ano › Recebimentos; Valor, sem ações), **Despesas** (Valor + Editar/Excluir),
**Usuários** (Desativar/Redefinir senha) e **Integridade** (Valor gravado + correções).

## 1. Tablet 761–1099 px: Valor e ações (`medidas/tablet.json`)

`scrollWidth/clientWidth` do contêiner `.table-wrap` (px), tema claro; **o tema escuro dá exatamente os mesmos números**
(conferido cena a cena). "Valor fora"/"ações fora" = algum valor ou ação da tabela fora da área visível do contêiner,
sem rolar. ▸ = sombra da direita acesa (há mais conteúdo à direita).

| px | Clientes | Serviços | Recebimentos | Despesas | Usuários | Integridade |
|---|---|---|---|---|---|---|
| 699–760 | cartões → **cartões** | cartões → **cartões** | cartões → **cartões** | cartões → **cartões** | cartões → **cartões** | cartões → **cartões** |
| 761 | 1058/635, Valor e ações fora → **cabe** | 812/635, Valor e ações fora → **cabe** | 794/635, Valor fora → **cabe** | 863/635, Valor e ações fora → **cabe** | 784/635, ações fora → **cabe** | 1256/635, ações fora → **cabe** |
| 768 | 1058/642, Valor e ações fora → **cabe** | 812/642, Valor e ações fora → **cabe** | 794/642, Valor fora → **cabe** | 863/642, Valor e ações fora → **cabe** | 784/642, ações fora → **cabe** | 1256/642, ações fora → **cabe** |
| 900 | 1058/774, Valor e ações fora → **cabe** | 812/774, ações fora → **cabe** | 794/774, Valor fora → **cabe** | 863/774, ações fora → **cabe** | 784/774 → **cabe** | 1256/774, ações fora → **cabe** |
| 1024 | 1058/898, Valor e ações fora → **cabe** | cabe → **cabe** | cabe → **cabe** | cabe → **cabe** | cabe → **cabe** | 1256/898, ações fora → **cabe** |
| 1099 | 1058/973, ações fora → **cabe** | cabe → **cabe** | cabe → **cabe** | cabe → **cabe** | cabe → **cabe** | 1256/973, ações fora → **cabe** |
| 1100 (desktop) | 1058/784, Valor e ações fora → **igual** ▸ | 812/784, ações fora → **igual** ▸ | 794/784, Valor fora → **igual** ▸ | 863/784, ações fora → **igual** ▸ | cabe → **cabe** | 1256/784, ações fora → **igual** ▸ |
| 1280 (desktop) | 1058/964, ações fora → **igual** ▸ | cabe → **cabe** | cabe → **cabe** | cabe → **cabe** | cabe → **cabe** | 1256/964, ações fora → **igual** ▸ |

- **761–1099 px (60 cenas = 6 tabelas × 5 larguras × 2 temas): 42 com Valor ou ações fora antes, 0 depois.** Em todas,
  `scrollWidth = clientWidth`, nenhuma sombra, nenhuma célula com conteúdo escondida (`display`, `visibility`, tamanho)
  e o texto de cada linha (todas as colunas) idêntico ao do antes.
- **1100 e 1280 px:** largura, rolagem e texto iguais ao antes (desktop preservado). Onde já havia rolagem, a sombra da
  direita aparece no início e a da esquerda no fim (`depois_no_fim`), e nada aparece onde a tabela cabe.
- **Teclado (761–1280 px, `teclado`):** Tab alcança todos os links/botões de cada tabela (alcançados = focáveis), cada
  um com indicador de foco e **inteiro dentro da área visível ao receber o foco**, inclusive em 1100/1280 px, onde há
  rolagem (correção do `focusin` em `js/ui/tabelas.js`; antes dela, 1100 Serviços e 1280 Clientes falhavam).
- **Toque (768 e 1024 px, contexto `hasTouch`, `toque`):** menor alvo de ação 33 px de altura (≥ 24 px), nenhum
  coberto (o ponto central de cada um é o próprio elemento), toque no link navega.

## 2. Fase 0 (320–760 px): painel das tabelas (`medidas/fase0.json`)

Painel de cada tabela em 320, 375, 390, 430, 699, 700 e 760 px × 2 temas × 6 tabelas = **84 cenas**: todas as
propriedades computadas do painel e de cada descendente, inclusive `::before`/`::after` — **2.170.560 valores, 0
diferenças**. Pixels (recorte do painel em coordenadas da página, sem a barra fixa, painel numa linha inteira de pixel):
**70 cenas idênticas**; as 14 restantes (700 e 760 px) diferem só em pixels de canto, e cada uma foi classificada por
um controle automático:

| Classificação | Cenas | Controle |
|---|---|---|
| vizinhança do painel vista pelos cantos arredondados | 4 (Integridade, 700/760, 2 temas) | com tudo fora do painel invisível e fundo liso, as duas cópias ficam idênticas |
| rasterização dependente da altura do painel na página | 10 (Clientes, Recebimentos, Despesas, Serviços) | isolado **e** com o painel do antes deslocado (só na pintura) para a mesma altura do depois, idênticas |

Em 700–760 px o que fica **acima** da tabela mudou com a R2 (cabeçalho e filtros com as regras de tablet), então o
painel começa em outra altura da página; os cartões em si não mudaram. Detalhes por cena (caixa, Δ máximo, alturas):
`fase0.json` → `cenas[].pixels`.

## 3. Celular (< 700 px): página inteira (`medidas/celular.json`)

22 telas × 320/390/699 px × 2 temas = **132 cenas**, 33,3 milhões de valores computados: **16 diferenças**, todas em 2
cenas do Diagnóstico a 699 px (largura/altura de blocos cujo texto muda entre as cópias: porta do servidor local,
número de arquivos e tamanho do app com o arquivo novo `js/ui/tabelas.js`). Pixels: 23 capturas diferentes — 18 com
texto diferente entre as cópias (Sobre, Manutenção e Diagnóstico, pelo mesmo motivo), 4 iguais já na nova captura e 1 (Agenda, 320 px, serrilhado de 2
curvas de borda) igual depois de abrir a tela de novo. **Nenhuma diferença de estilo.**

## 4. Faixa 700–760 px: a R2 (`medidas/faixa-700-760.json`)

Antes, 700–760 px misturava o trilho de tablet (desde 700) com as regras de celular (até 760). Em 700, 730 e 760 px ×
22 telas × 2 temas (132 cenas): 43.704 diferenças, todas esperadas (cabeçalho, grades, formulários e Agenda com as
regras de tablet), **0 dentro do painel das tabelas** (os cartões da Fase 0 continuam até 760 px) e **0 telas com
rolagem horizontal da página**.

## Pranchas (`pranchas/`, montadas por `tools/visual/montar_pranchas_b7.py`)

- `tablet-{claro,escuro}-{761,768,900,1024,1099}.jpg`: antes | depois, seis tabelas.
- `desktop-{claro,escuro}-{1100,1280}.jpg`: antes | depois no início | depois rolado até o fim (sombras).
- `fase0-{claro,escuro}-{390,760}.jpg`: cartões, antes | depois.
- `faixa-730-{hoje,clientes,agenda-modo-semana}.jpg`: página inteira a 730 px, antes (regras de celular) | depois.

As capturas brutas (cerca de 400 arquivos, 17 MB) ficam fora do repositório (`capturas/`, no `.gitignore` desta pasta) e
são recriadas pela ferramenta: `node tools/visual/medir_tabelas.mjs [--so fase0,celular,faixa,tablet]`.
