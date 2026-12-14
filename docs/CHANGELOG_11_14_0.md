# Salão.gestão 11.14.0 — B10: elevação e poluição visual (piloto na tela Hoje)

**Tipo:** MINOR, só visual. Último bloco da Fase 1 da auditoria UX/UI (G1, G2, G4, CF1, AC2 e G13), **em piloto**: o que é local da tela Hoje
(G1, G4 e AC2) entra agora; o que é global (G2, G13, CF1 e a generalização da casca) fica para a etapa seguinte, com nova autorização.  
**Base:** 11.13.1 (`main`, `5f9638a`). **Banco:** IndexedDB nativo 1, schema 2 — sem migration, store ou índice novo.  
**Formato `.salaobackup`:** v1, sem mudança. **Permissões, dados, regras financeiras, `js/data`, service worker e estrutura/conteúdo dos componentes:** sem mudança.

Decisões da Central de Comando que esta versão cumpre: (1) o indicador "Atendimentos" fica neutro, sem destaque por posição; (2) variante A: o próximo
atendimento é o único elemento com sombra md; (3) a casca visual muda exclusivamente enquanto a tela Hoje está aberta.

## Como o piloto é escopado

- `js/ui/views.js`: o cabeçalho da Hoje ganha a classe `hoje-marca` (`<section class="dash-hero hoje-marca">`). É o único acréscimo ao HTML; nenhuma
  outra tela a tem.
- `css/ds11.css`, **seção 14** (nova, a última do arquivo): todas as regras começam por `body:has(#vista > .hoje-marca)` (no tema escuro, `html[data-theme="dark"]`
  antes dele). `:has()` já era usado no DS11 (`body:has(#f-cfg)`). Como o escopo começa no `body`, ele alcança a casca visível ao lado (menu, cabeçalho, barra inferior,
  botão flutuante) **somente enquanto a Hoje está aberta**; ao navegar para qualquer outra tela a casca volta ao que era.
- Só tokens existentes: `--shadow-md`, `--shadow-sm`, `none`, `--bw-1/2/3`, `--fs-xs`, `--color-*`. Nenhuma cor, propriedade ou `!important` novos.

## Três níveis de elevação na Hoje (G1)

| Nível | Elementos | Tratamento |
|---|---|---|
| **Foco** | cartão "Próximo atendimento" | sombra **md**, contorno 2,5 px; é o único md da tela, em qualquer largura. No tema escuro a sombra (`#100c0d`) quase some contra o fundo (`#171312`), então o contorno do foco usa `--accent-strong` |
| **Ação** | ação principal dos cartões (Receber, Concluir, Iniciar…), "Consultar", "Agendar" (cabeçalho), botão flutuante | sombra **sm** (o botão flutuante passou de md para sm: o foco é o cartão) |
| **Contêiner / leitura** | hero, atalhos, painéis, indicadores, Clientes, cartões de agendamento, tiles de ícone, tiles de números, "Mais ações", "Editar ou remarcar", campo de busca, selos de rede/perfil, rótulos (eyebrow), menu lateral e barra inferior | **sem sombra**; só contorno (2 px nos contêineres, 1,5 px nos cartões de agendamento e nos tiles de números) |

- O indicador "Atendimentos" deixa de ter fundo `--accent` por ser o primeiro da fila: os três indicadores têm o mesmo fundo.
- Hover, `:active` e foco: atalhos e "Mais ações" sobem 1 px com sombra sm ao passar o mouse (antes, md/lg); os indicadores e cartões de agendamento não "levantam"
  (não são clicáveis); `:active` afunda sem sombra. O anel de foco (`--focus-ring`) e o contorno do foco por teclado **não foram tocados**
  (a busca mantém o anel de 3 px; só a sombra de repouso foi retirada, com `:not(:focus)`).
- Abas de pasta e contornos de DS11 preservados; nos cartões planos a aba acompanha o contorno de 2 px (mesma geometria).

## G4 — eyebrow (só na Hoje)

Sem sombra. No cartão do próximo atendimento passa a ser só contorno (sem preenchimento, texto `--color-text`): ela e o selo de status ao lado eram duas pílulas
sólidas competindo. O eyebrow do hero (data) mantém o fundo creme, que precisa dele sobre o bordô.

## AC2 — nada abaixo de 12 px (só na Hoje)

Os textos "até 08:00", "60 min", forma de pagamento ("Pago", "Parcial · a receber R$ …") e os valores secundários estavam em 11,5 px (`css/style8.css:135,138`);
os rótulos da barra inferior chegavam a 10,88 px em 320 px (`ds11.css:361`). Agora todos usam `--fs-xs` (12 px). Em 320 px a margem lateral dos itens da barra
inferior foi tirada para o rótulo de 12 px continuar cabendo ("Clientes" cabe; "Financeiro" já era cortado em 320 px e continua).

## O que NÃO foi feito (etapa posterior, precisa de autorização)

| Item | Diagnóstico medido na 11.13.1 | Por que ficou fora |
|---|---|---|
| **G2** abas coloridas por posição | `.kpi` em Painel e Financeiro: abas rosé, bordô, areia, blush e repete (`ds11.css:127-130`, `:nth-child(4n+x)`); na Hoje só o próximo tem aba rosé e os demais areia, então a Hoje não precisou de mudança | regra global de várias telas |
| **G13** animação de entrada a cada navegação | `#vista > *` usa `ds-rise` (.32 s, escalonada de 40 ms) em `ds11.css:328`; agir num cartão (ex.: "Confirmar") recria os filhos de `#vista` e a tela inteira anima de novo | regra global + roteador |
| **CF1** Configurações com linguagem própria | 5 painéis com md empilhados e 13 sombras sm; por dentro, bordas de 1 px, raio 14 px e 7 textos de 11 px em valores literais, fora dos tokens | tela fora do piloto |
| Casca (menu, cabeçalho, barra inferior, botão flutuante) nas demais telas | só mudou enquanto a Hoje está aberta | generalização |
| Textos < 12 px nas demais telas | declarações com `font-size` < 12 px: `style.css` 24, `style8.css` 19, `ds11.css` 8 (Configurações etc.) | varredura global |

Nesta base não existe tela, rota ou componente "Metas" (nenhuma ocorrência em `js/` ou `css/`); as 33 telas que existem foram comparadas (abaixo).

## Resultados medidos (Chromium; detalhes em `docs/evidencias/11.14.0-b10/`)

Hoje, antes (11.13.1) → depois, 320 / 390 / 768 / 1280 px, nos dois temas (resultados iguais nos dois):

| Medida | 320 | 390 | 768 | 1280 |
|---|---|---|---|---|
| sombras md/lg na primeira tela | 5 → **1** | 5 → **1** | 12 → **1** | 11 → **1** |
| sombras md/lg na página inteira | 10 → **1** | 10 → **1** | 13 → **1** | 13 → **1** |
| sombras na primeira tela (todos os tamanhos) | 15 → 3 | 17 → 3 | 30 → 3 | 28 → 3 |
| elementos com texto < 12 px | 32 → **0** | 27 → **0** | 27 → **0** | 27 → **0** |
| campos, selos, rótulos e tiles de leitura com sombra | **0** | **0** | **0** | **0** |
| rolagem horizontal; botão flutuante tocando a barra inferior | 0; não | 0; não | 0; — | 0; — |

As 3 sombras restantes da primeira tela são o cartão do próximo atendimento (md) e duas ações sm ("Consultar" e o botão flutuante no celular ou "Agendar" no desktop).

**Demais telas:** 33 telas × 2 temas × 4 larguras = 264 comparações de "impressão digital" de estilo de todos os elementos (sombra, contorno, tamanho da fonte, cores,
transformação, exibição), antes × depois: **0 diferenças** e nenhuma mudança de rolagem. Na Hoje, 8 de 8 combinações diferem (como esperado).

## Testes

- `tests/e2e/fase1_b10_elevacao_hoje.test.js` (novo, 12 casos): um md na Hoje em 8 combinações de tema e largura; zero sombra nos papéis de leitura; 12 px; rolagem e botão
  flutuante; indicadores neutros; foco, hover e `:active`; dia vazio (no máximo um md); as demais telas e a casca ao sair da Hoje; mesmo texto e controles com e sem o piloto.
- `tests/unit/elevacao_hoje_escopo.test.js` (novo, 5 casos, estático): toda regra da seção 14 tem o escopo da Hoje; só tokens; o único md é o `.next-card`;
  `hoje-marca` aparece uma vez e só em `views.js`.
- Controles por mutação (13 cópias descartáveis, CSS alterado e integridade refeita): tirar uma regra (botão flutuante em md, atalhos com sombra, fonte da agenda, fonte da barra
  inferior, contorno do foco no escuro, indicador neutro, sombra dos cartões de agendamento, sombra da barra inferior), pôr uma regra fora do escopo (eyebrow e casca valendo em todas as
  telas) e trocar a sombra da busca por `!important` — **12 detectadas** pelos testes novos (E2E e/ou o estático). A 13ª (a regra de 12 px do selo de pagamento) não tinha efeito, porque o
  selo herda o tamanho do `<small>` que o contém: foi removida. A regra de sombra md do `.next-card` repete o que o `.panel` global já dá (sem efeito visual hoje); fica de propósito
  como contrato do foco e o teste estático a protege.

## Riscos e pendências

- **Casca diferente só na Hoje:** enquanto a casca não for generalizada, o menu, o cabeçalho e a barra inferior têm menos sombra na Hoje do que nas outras telas (decisão da Central).
- **Dia sem próximo atendimento:** não há foco; o único md possível é o botão do estado vazio (`.button` padrão, que já era md). Aceito no piloto (no máximo um); a etapa global deve decidir se esse botão vira sm.
- **Barra inferior em 320 px:** o rótulo de 12 px só cabe ("Clientes") porque a margem lateral foi retirada; "Financeiro" segue cortado.
- **`:has()` sobre `body`:** reavalia o escopo a cada mudança de `#vista`; o custo é pequeno (seletor filho direto, uma classe) e o DS11 já usa o padrão.
- **E2E de elevação** mede sombras e fontes calculadas: se a etapa global mudar `.panel`/`.qa`, o teste de escopo continua valendo e o de nível precisa ser revisto junto.
