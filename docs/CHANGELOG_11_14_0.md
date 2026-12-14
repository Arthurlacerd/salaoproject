# Salão.gestão 11.14.0 — B10: elevação e poluição visual (piloto na tela Hoje)

**Tipo:** MINOR, só visual. Último bloco da Fase 1 da auditoria UX/UI (G1, G2, G4, CF1, AC2 e G13), **em piloto**: o que é local da tela Hoje
(G1, G4 e AC2) entra agora; o que é global (G2, G13, CF1 e a generalização da casca) fica para a etapa seguinte, com nova autorização.  
**Base:** 11.13.1 (`main`, `5f9638a`). **Banco:** IndexedDB nativo 1, schema 2 — sem migration, store ou índice novo.  
**Formato `.salaobackup`:** v1, sem mudança. **Permissões, dados, regras financeiras, `js/data`, service worker e estrutura/conteúdo dos componentes:** sem mudança.

Decisões da Central de Comando que esta versão cumpre: (1) o indicador "Atendimentos" fica neutro, sem destaque por posição; (2) variante A: o próximo
atendimento é o único elemento com sombra md; (3) a casca visual muda exclusivamente enquanto a tela Hoje está aberta.

## Como o piloto é escopado

- **Escopo por classe própria, sem `:has()`** (ajuste após revisão da Central): o `<body>` ganha a classe `tela-hoje` **somente enquanto a Hoje está desenhada**.
  - `js/ui/views.js`: a rota da Hoje devolve `tela: "hoje"` junto com `html` e `depois`. O HTML da tela **não muda** (o cabeçalho voltou a ser `<section class="dash-hero">`; a classe `hoje-marca` deixou de existir).
  - `js/app.js`: um único ponto, `marcaHoje(ativa)`, altera a classe, e só `rotear()` e `tela()` o chamam. `rotear()` **retira** a classe ao começar uma navegação cujo destino não é a Hoje, quando a
    sessão é inválida ou não há usuário, no redirecionamento e no erro de desenho (`catch`); **põe** a classe só depois de desenhar uma rota que se declara `tela: "hoje"`. Uma rota inexistente (404) não
    se declara, então desliga. A verificação `eu !== atual` fica antes de ligar: só a navegação mais recente decide. Atualizar a própria Hoje (ação num cartão) não desliga, então não pisca.
    As telas de entrada (`tela()`: login, configuração inicial, restauração) trocam o `<body>` inteiro e também retiram a classe.
  - **Ciclo de vida à prova de falha (correção da revisão da Central):** `montar()` roda antes do `try/catch` do desenho da rota; uma falha ali, ou na verificação da sessão, deixava a classe no `<body>`
    com a casca da Hoje velha. Agora `rotear()` só numera a navegação (`eu = ++atual`) e entrega o trabalho a `desenharRota(eu)` dentro de **um `try/catch` que cobre a sequência inteira** (sessão, montagem
    e desenho); o `catch` interno do desenho da rota continua, para o resto do fluxo normal (rolagem, rede, avisos) rodar como antes. As duas falhas passam por **uma única função, `falhaDeRota(e)`**:
    desliga a classe, **registra** o erro (`console.error`) e mostra o alerta em `#vista`; sem `#vista` (a casca nunca foi montada) mostra a tela de entrada com "Tentar de novo". Só a navegação mais recente
    (`eu === atual`) pode desenhar, ligar/desligar a classe ou pintar erro: se outra navegação começou durante `montar()`, a antiga nem desenha; o erro de uma navegação obsoleta só é registrado.
  - `css/ds11.css`, **seção 14** (nova, a última do arquivo): todas as regras começam por `body.tela-hoje` (no tema escuro, `html[data-theme="dark"] body.tela-hoje`). Nenhuma regra da seção usa `:has()`.
    Como o escopo está no `body`, ele alcança a casca visível ao lado (menu, cabeçalho, barra inferior, botão flutuante) **somente enquanto a Hoje está aberta**; ao navegar para qualquer outra tela
    a casca volta ao que era.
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

**Demais telas:** 33 telas × 2 temas × 4 larguras = 264 comparações antes × depois, **pela identidade estrutural** de cada elemento (tag, id, classes e posição entre irmãos equivalentes) e por 63 propriedades
calculadas (sombra, bordas dos 4 lados, raios, contorno, decoração do texto, filtros, tipografia, cores, caixa): **0 diferenças de estilo, 0 de estrutura** (109.300 elementos medidos) e nenhuma mudança de rolagem;
`tela-hoje` só na Hoje. Na Hoje, 8 de 8 combinações diferem de estilo (como esperado) e 0 de estrutura. A versão anterior da ferramenta comparava os elementos pela posição e só 15 propriedades; ver `docs/evidencias/11.14.0-b10/README.md`.

## Testes

- `tests/e2e/fase1_b10_elevacao_hoje.test.js` (novo, 14 casos): um md na Hoje em 8 combinações de tema e largura; zero sombra nos papéis de leitura; 12 px; rolagem e botão
  flutuante; indicadores neutros; foco, hover e `:active`; dia vazio (no máximo um md); as demais telas e a casca ao sair da Hoje; mesmo texto e controles com e sem o piloto; **E9: ciclo de vida
  da classe `tela-hoje`** (Hoje ↔ outras telas e rota inexistente, redesenho da própria Hoje, navegações em sequência, erro de desenho na Hoje e ao sair dela, `#/`, sessão encerrada na Hoje).
- **Testes do ciclo de vida (correção da revisão da Central):**
  - Unitário, em execução e não só no texto: o trecho **real** de `js/app.js` (`marcaHoje`, `parse`, `falhaDeRota`, `rotear`, `desenharRota`) é executado num ambiente simulado (DOM mínimo, rotas, `montar()`, sessão e
    registro de erros falsos). Casos: a classe só liga depois de a Hoje ser desenhada; Hoje → outra tela desliga já no carregamento e voltar liga; redesenho da própria Hoje não pisca; **`montar()` falha**
    (destino outra tela, própria Hoje, e sem `#vista`); falha de handler, de `depois()` e de `desenharGraficos()` (inclusive depois de a classe ligar); redirecionamento, sem permissão, sessão inválida,
    sem usuário e verificação de sessão que lança; **resultados obsoletos** (Hoje lenta ultrapassada pela Agenda e o inverso, erro obsoleto, `montar()` obsoleto lento ou que falha).
  - E2E **E10** (Chromium): com a Hoje ativa, a montagem da casca falha — antes de trocar a casca (tema) e depois de trocá-la (`#vista` nova já no DOM) — ao ir para outra tela e ao redesenhar a própria Hoje:
    a classe não fica, o alerta controlado aparece, o erro vai para o `console.error`, a navegação seguinte funciona e a classe só volta quando a Hoje é desenhada com sucesso. **Confirmado que falha no
    código anterior** (`5ad4eff`): sem tratamento, o alerta nunca aparece.
- **Controles por mutação desta correção** (cópias descartáveis, integridade refeita): 7 no roteador (catch externo sem `falhaDeRota`, sem a guarda de obsoleta depois de `montar()`, catch interno sem a guarda,
  `falhaDeRota` sem desligar a classe, sem registrar o erro, classe ligada antes de desenhar, numeração da navegação fora do começo) — **7 de 7 detectadas pelo teste unitário**; 4 nas sombras (hover do botão
  flutuante em md, foco do 4º atalho em md, hover dos itens de menu em md, hover de "Agendar" em lg) — **4 de 4 detectadas pelo E2E**.
- **Medição de sombras em todas as ocorrências (ajuste após revisão):** o auxiliar `sombras()` percorre **todas** as ocorrências visíveis de cada seletor (cartões, selos, campos, atalhos, ações,
  tiles, casca), exige que todas tenham o valor esperado e falha dizendo quantas ocorrências e quais valores. Há ainda uma varredura da página inteira: todo elemento visível com sombra de
  deslocamento tem de estar na lista permitida (cartão do foco, ações principais, botão flutuante e "Agendar"). Três estados medidos separadamente: **normal** (ponteiro fora, sem foco), **hover**
  (uma ocorrência por vez, rolando até ela: atalhos e ações 0 → sm, contêineres, indicadores e linhas continuam 0, foco continua md) e **foco por teclado** (Tab até cada ocorrência: nada passa de sm;
  atalhos e ações mostram contorno de 2 px; a busca mostra o anel de 3 px). Exceções intencionais preservadas: ação principal = sm em qualquer estado; hover = sm; o foco = md.
- **Auditoria de cobertura dos testes visuais (correção da revisão da Central):** (1) `sombras()` e a varredura `forasDaLista()` já eram por todas as ocorrências; `forasDaLista()` agora roda também no dia vazio. (2) O foco
  passou a ser medido até o Tab **dar a volta**, marcando cada elemento focado, e a **cobertura é asserida** (visitados = visíveis) para busca, atalhos, ações e ação principal; antes o Tab era limitado a um número
  fixo de passos e uma ocorrência esquecida passaria em silêncio. (3) Varredura **geral** de foco (todo elemento focado, 54 por tela) e de hover (todo link, botão e campo visível, 53 por tela, um por vez) com sombra ≤ sm.
  (4) O E6 passou de 1280 px para **1280, 768, 390 e 320 px**, nos dois temas. (5) `tools/visual/medir_b10.mjs` medía só a **primeira** ocorrência de cada papel e lia só a primeira sombra de uma lista: agora
  mede todas as ocorrências visíveis (`{ n, valores }`) e todas as sombras da lista. (6) O hover do "Agendar" do cabeçalho, que o novo varredor encontrou em md, ficou como exceção explícita (ver riscos).
- `tests/unit/elevacao_hoje_escopo.test.js` (novo, 15 casos: 6 estáticos e 9 de comportamento do roteador real): toda regra da seção 14 tem o escopo da Hoje; só tokens; o único md é o `.next-card`;
  a seção 14 não usa `:has()`; `tela-hoje` só é alterada em `js/app.js`; só a rota da Hoje devolve `tela: "hoje"`; `rotear()` tem os 6 pontos de controle (destino fora da Hoje, sessão inválida, sem usuário, redirecionamento, desenho, erro).
- Controles por mutação (13 cópias descartáveis, CSS alterado e integridade refeita): tirar uma regra (botão flutuante em md, atalhos com sombra, fonte da agenda, fonte da barra
  inferior, contorno do foco no escuro, indicador neutro, sombra dos cartões de agendamento, sombra da barra inferior), pôr uma regra fora do escopo (eyebrow e casca valendo em todas as
  telas) e trocar a sombra da busca por `!important` — **12 detectadas** pelos testes novos (E2E e/ou o estático). A 13ª (a regra de 12 px do selo de pagamento) não tinha efeito, porque o
  selo herda o tamanho do `<small>` que o contém: foi removida. Depois do ajuste, mais 10 controles descartáveis: 6 no escopo (a classe não limpa no erro, no destino fora da Hoje, no redirecionamento e na tela de entrada; sempre ligada; a rota sem `tela: "hoje"`) e 4 nas sombras (selo só no último cartão, hover só no terceiro atalho, foco das ações em md, hover do cartão com sombra). **Os 4 de sombra e 3 de escopo foram detectados pelo E2E** (a medição antiga, que lia só a primeira ocorrência e não media hover nem foco nessas peças, não os veria); os demais 3 de escopo (limpeza no destino fora da Hoje, no redirecionamento e na tela de entrada) só pelo teste estático, porque o desenho seguinte já retira a classe — são defesas redundantes de propósito (evitam estado intermediário durante a navegação). A regra de sombra md do `.next-card` repete o que o `.panel` global já dá (sem efeito visual hoje); fica de propósito
  como contrato do foco e o teste estático a protege.

## Riscos e pendências

- **Casca diferente só na Hoje:** enquanto a casca não for generalizada, o menu, o cabeçalho e a barra inferior têm menos sombra na Hoje do que nas outras telas (decisão da Central).
- **Dia sem próximo atendimento:** não há foco; o único md possível é o botão do estado vazio (`.button` padrão, que já era md). Aceito no piloto (no máximo um); a etapa global deve decidir se esse botão vira sm.
- **Barra inferior em 320 px:** o rótulo de 12 px só cabe ("Clientes") porque a margem lateral foi retirada; "Financeiro" segue cortado.
- **Classe do `<body>` controlada pelo roteador:** a correção do escopo depende de `rotear()` chamar `marcaHoje()` em todos os desvios; o teste estático e o E9 (navegação, erro, 404, `#/`, sessão encerrada) protegem isso. Se uma tela futura trocar o `<body>` sem passar por `rotear()` ou `tela()`, ela precisa retirar a classe.
- **Hover do "Agendar" do cabeçalho (`.header-new`) vai a md (4 px):** em repouso é sm; no hover usa o efeito padrão de `.button` do DS11, igual à 11.13.1. Descoberto pela nova varredura geral de hover; **fora do escopo
  desta correção, não foi alterado**. O E6 trata como exceção restrita (só `.header-new`, md exato). Decisão da Central: manter ou reduzir a sm na etapa global (junto do botão do estado vazio).
- **Foco na busca:** enquanto o campo de busca está focado, ele mantém o anel de 3 px e a sombra de campo do DS11 (md, igual à 11.13.1), só durante a digitação; é uma exceção explícita no E6 e fica para a etapa global decidir se vira só anel.
- **E2E de elevação** mede sombras e fontes calculadas: se a etapa global mudar `.panel`/`.qa`, o teste de escopo continua valendo e o de nível precisa ser revisto junto.
