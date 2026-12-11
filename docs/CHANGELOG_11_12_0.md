# Salão.gestão 11.12.0 — Fase 1, bloco B8: hierarquia de Hoje e Agenda, ações dos cartões e atalhos

**Tipo:** MINOR. Bloco B8 da auditoria UX/UI da Fase 1 (achados **G5** atalhos e botão +, **H3** ações dos cartões,
**H1**, **H2** e **H7** hierarquia e repetição na tela Hoje, **A1** e **A2** hierarquia e data na Agenda).  
**Base:** 11.11.0 (`main`, `bb4e25c`). **Banco:** IndexedDB nativo 1, schema 2 — sem migration, store ou índice novo.  
**Formato `.salaobackup`:** v1, sem mudança. **Dados (`js/data`), service worker, funcionamento offline, backup e
restauração, regras de negócio, pagamento e agendamento:** sem mudança. O código do app muda só em `js/ui/views.js`
(marcação de Hoje, Agenda e dos cartões de atendimento) e `css/ds11.css` (seção 22, no fim do arquivo), além do número
da versão (`js/versao.js`, com a integridade refeita pelo build, e `package.json`).

## O problema

Medido na 11.11.0 com o dia de teste do B8 (um atendimento em cada situação e duas pendências; relógio 10:40):

- **H1/H2 (Hoje).** O título "Agenda de hoje" começava em **1271 px** em 390 × 844 (a área livre acabava em
  764 px: mais de uma tela abaixo) e em **1018 px** em 1280 × 900 (fora da primeira tela). Antes
  dele: um resumo no topo, cinco atalhos grandes, quatro indicadores e uma lista de avisos. Várias informações
  apareciam duas ou três vezes: o previsto (resumo, indicador e "Financeiro de hoje"), o recebido e as pendências
  (indicador e "Financeiro de hoje"), o próximo atendimento (aviso e cartão), aniversário, clientes sem visita há 30
  dias e VIP sem agenda (aviso e cartão Clientes). O cartão Próximo atendimento ficava na coluna lateral: no celular,
  depois da agenda inteira (3676 px em 390 × 844).
- **H3.** Os cartões mostravam **até 6 ações** lado a lado (pendência: Confirmar, Falta, Cancelar, Foi
  realizado, Editar / remarcar e Pagamento) e a ação "principal" seguia o fluxo (Agendado → Confirmar).
- **H7.** Cada cartão tinha dois selos (situação e pagamento, mais "Encaixe") e ainda o texto "A receber": o pagamento
  aparecia duas vezes.
- **G5.** No celular, os cinco atalhos de Hoje repetiam o botão + (que já abre os mesmos cinco); o botão + flutuava
  sobre o conteúdo: rolando 13 telas em 390 px, ficava por cima de **531 elementos** diferentes (34 campos e rótulos,
  30 valores e 45 ações entre eles), em 513 das 570 posições de rolagem.
- **A1/A2 (Agenda).** O painel de pendências vinha antes da navegação de data: em 390 px a barra de data começava em
  1372 px. No celular, ←, a data e → ocupavam uma linha inteira cada (barra de 345 px).

## O que mudou

### H1, H2 — tela Hoje: o dia primeiro, cada informação uma vez

- **Ordem:** topo (data e saudação) → atalhos (só a partir de 700 px) → avisos de atraso (quando há) → **Próximo
  atendimento** → **Agenda de hoje** → indicadores e cartão Clientes. A partir de 700 px os indicadores e o cartão
  Clientes ficam na coluna lateral, ao lado da agenda; no celular, abaixo dela.
- **Sem repetição:** saiu o resumo do topo (atendimentos, previsto e janelas livres, que são indicadores); saíram os
  avisos "Próximo", "Aniversário hoje", "não visitam há 30 dias" e "VIP sem agendamento" (o cartão Próximo e o cartão
  Clientes mostram o mesmo, inclusive os nomes das aniversariantes, para todos os perfis); o cartão "Financeiro de
  hoje" foi unido aos indicadores: **Recebido hoje** ganha a contagem de pagos ("Previsto X · N pago(s)") e a barra de
  progresso, **Pendências** ganha o link "Ver pendências" (o "X a receber" já estava lá). Nada se perdeu: cada número,
  link e barra continua, uma vez. Os avisos de atraso continuam (são do dia e não se repetem em outro lugar). Os
  cálculos são os mesmos.
- **Próximo atendimento compacto:** rótulo e selo da situação numa linha, horário grande ao lado da cliente e do
  serviço, "Abrir atendimento" abaixo (ou ao lado, com espaço). O selo de pagamento saiu (H7).

### H3 — ações dos cartões: a principal à vista, as demais em "Mais ações"

No máximo **duas** ações à vista: a principal da situação e "Mais ações", que abre as demais **dentro do cartão**, numa
linha abaixo dos botões (os painéis cortam o que passa da borda, então um menu flutuante sumiria no último cartão).
Quando sobra uma ação só, ela aparece direto, sem menu.

| Situação | À vista | Em "Mais ações" (administração e recepção) |
|---|---|---|
| Agendado | **Iniciar** | Confirmar, Receber (com saldo), Editar / remarcar, Falta, Cancelar |
| Confirmado | **Iniciar** | Receber (com saldo), Editar / remarcar, Falta, Cancelar |
| Em atendimento | **Concluir** | Receber (com saldo), Editar / remarcar, Falta, Cancelar |
| Realizado com saldo | **Receber** | Consultar, Editar / remarcar |
| Realizado e pago | — | Consultar, Editar / remarcar |
| Pendência (dia anterior) | **Foi realizado** | Iniciar, Confirmar (se Agendado), Receber, Editar / remarcar, Falta, Cancelar |
| Cancelado, Falta | Editar / remarcar (a única: direto, sem menu) | — |

- **Nenhuma ação removida.** Mesmas ações, mesmos destinos, mesmas confirmações e as mesmas permissões de antes
  (`agenda.gravar`, `agenda.andamento`, `pagamentos.gravar`); encaixe continua com "Editar dados".
- **Rótulo:** "Pagamento" passou a "Receber" (o mesmo link, `#/atendimento/ID/pagamento`), como na tabela do B8.
- **Novas, pela tabela do B8:** Iniciar também a partir de Agendado (antes só depois de Confirmar; a regra de
  `mudarStatus` sempre aceitou, não mudou) e Consultar no realizado (o mesmo link do nome da cliente; não aparece no
  próprio detalhe). Para o perfil Funcionário isso significa Iniciar também no Agendado (antes ele não tinha ação nesse
  cartão; a permissão `agenda.andamento` já permitia).
- **Acessibilidade:** "Mais ações" é um botão com `aria-expanded` e `aria-controls`, nome acessível com a cliente e o
  horário ("Mais ações — Eduarda Lima, 13:00"), grupo com `role="group"`. Enter/Espaço abre, Tab entra no grupo,
  Escape fecha e devolve o foco ao botão, clique fora fecha, um aberto por vez.

### H7 — um selo, pagamento uma vez

- No cartão fica **só o selo da situação**. O pagamento aparece uma vez, como texto junto do valor: "Pago",
  "A receber R$ X", "Parcial · a receber R$ X"; sem saldo, o que o selo dizia e a situação não diz ("Pagamento
  cancelado", "Estornado", "Não informado"). "Encaixe" continua na coluna do horário, onde já estava.
- O detalhe do atendimento não muda: o painel Pagamento continua com valor, recebido, falta receber, selo e histórico.

### G5 — atalhos e botão +

- **Celular (até 699 px):** os cinco atalhos saem da tela Hoje; o botão + é a entrada global de criação (mesmos cinco
  destinos, conferidos por teste). Os botões próprios de cada tela continuam (ex.: "Novo agendamento" na Agenda).
- **O + não cobre mais nada:** ele fica sobre uma faixa opaca, da cor do fundo da página, da borda de baixo até um pouco
  acima dele; o conteúdo passa por trás da faixa, como já passava por trás da barra inferior. O fim de cada tela tem
  folga maior que a faixa e o foco do teclado para acima dela (`scroll-padding-bottom`). A faixa recebe o toque (não
  atravessa para um botão escondido) e fica abaixo das listas do topo (busca e notificações). Nos formulários de
  digitação (cadastros e edições, pagamento, despesas, usuários, minha senha, Configurações, restauração de backup) e
  com um campo de texto em foco, o botão e a faixa saem: ali o + só tiraria espaço.
- **Tablet e desktop:** os atalhos ficam numa linha compacta (altura 51 a 56 px), sem quebrar palavras; o ícone sai
  quando falta espaço para ele e o texto lado a lado (tablet estreito, desktop de 1100 px).

### A1, A2 — Agenda

- **Ordem:** abas → **navegação de data** → resumo do dia → aviso das pendências → horários livres → lista do dia →
  painel de pendências. O aviso ("**2** agendamento(s) de dias anteriores sem conclusão. **Ver pendências**") leva ao
  painel e põe o foco no título dele; o ícone fica na primeira linha e "Ver pendências" no fim da frase, como o
  "Fazer backup" do aviso de backup (67 px de altura em 390 px). O painel é o mesmo, com as mesmas ações.
- **Celular:** ← data → numa linha, "Hoje" ao lado ou logo abaixo; modos e situação em seguida (barra de
  345 para 192 px de altura).

## Validação

Medidas e pranchas antes | depois: `docs/evidencias/11.12.0-b8/` (ferramenta `tools/visual/medir_b8.mjs`).

| Verificação | Antes (11.11.0) | Depois |
|---|---|---|
| Hoje 390 × 844: título "Agenda de hoje" / fim do 1º cartão (horário e cliente) / limite da área livre | 1271 / 1356 / 764 | **564 / 649 / 676** |
| Hoje 1280 × 900 (mesmas medidas) | 1018 / 1115 / 900 | **578 / 675 / 900** |
| Hoje 768 × 1024 | 1250 / 1348 / 1024 | **601 / 698 / 1024** |
| Hoje: previsto, recebido, pendências, próximo atendimento, aniversário, VIP, janelas livres | 2 a 3 vezes cada | **1 vez cada** |
| Cartões (44: Hoje, Agenda e detalhes, 390 e 1280 px): máximo de ações à vista / com mais de 2 / com mais de 1 selo | 6 / 24 / 44 | **2 / 0 / 0** |
| Ações de 66 cartões × 3 perfis comparadas com a 11.11.0: removidas | — | **0** (novas: Consultar e Iniciar no Agendado; "Pagamento" → "Receber") |
| Botão + (13 telas × 390 e 320 px × 2 temas): cenas com conteúdo sob o botão | 52 de 52 | **0 de 40** (nos 12 formulários o botão sai) |
| Botão + em 390 px: elementos cobertos ao rolar (campos / valores / ações) | 531 (34 / 30 / 45) | **0** |
| Agenda 390 px: barra de data (topo, altura) / painel de pendências | 1372, 345 / antes da data (438) | **438, 192** / depois da lista (1343) |
| Atalhos 700–1280 px | 2 ou 3 linhas, 174 a 269 px | **1 linha, 51 a 56 px**, sem palavra partida; no celular, fora (no +) |
| Tema escuro (Hoje, botão +, Agenda: 32 cenas) | — | mesmos números do claro |

Testes:

- `tests/e2e/fase1_b8_hierarquia.test.js` (novo, 16 testes): C1 primeira tela de Hoje em 390 × 844 e 1280 × 900;
  C2 cartões (ações à vista, principal, selo e pagamento) em 390 e 1280 px; C3 nenhuma ação removida, para os três
  perfis, comparando com a 11.11.0 servida lado a lado; C4 teclado e clique do "Mais ações"; C5 botão + sem nada por
  baixo em 8 telas × 390/320 px × 2 temas, faixa, toque, fim da página e formulários; C6 atalhos em 390–1600 px;
  C7 ordem e barra de data da Agenda; C8 contraste ≥ 4,5:1 dos textos novos nos dois temas (inclusive ao passar o
  mouse). Dados em `tests/e2e/_dia_b8.js`.
- Ajustes em testes existentes, sem afrouxar nenhuma verificação: `agenda_atendimentos.test.js` e
  `observacoes_atendimento.test.js` clicavam Confirmar, Iniciar, Falta e Cancelar direto no cartão; agora essas ações
  estão no "Mais ações", e o novo `tests/e2e/_cartoes.js` (`clicarNoMenu`) confere que a ação está no grupo, abre o
  grupo e clica — as verificações seguintes são as mesmas. `fase0_ux.test.js` (AC1, contraste) verificava o resumo do
  topo de Hoje e o selo Parcial do cartão, que saíram; passa a verificar a saudação e o texto de pagamento do cartão em
  Hoje, e o selo Parcial onde ele continua (painel Pagamento do detalhe), em 390 e 1280 px, nos dois temas.

Resultados:

- **Suíte E2E completa** (`SALAO_EXIGIR_NAVEGADOR=1 node --test --test-concurrency=1 "tests/e2e/*.test.js"`):
  **377/377**, nenhuma pulada. São 42 arquivos: os 359 testes da 11.11.0, os 16 do B8 e 2 novos em `fase0_ux`. Entre
  eles: `fase1_b8_hierarquia` 16/16, `agenda_atendimentos` 10/10, `observacoes_atendimento` 13/13, `valores` 5/5,
  `fase0_ux` 34/34, `responsivo` 10/10, `fase1_b3_reflow` 11/11, `fase1_b5_tema_escuro` 4/4, `teclado_foco` 10/10 e
  `pwa` 5/5.
- **Controle negativo:** rodados sobre a 11.11.0, os 16 testes de `fase1_b8_hierarquia` falham **todos**, cada um pelo
  que verifica:
  - C1: agenda e Próximo atendimento fora da primeira tela.
  - C2: cartões com 5 e 6 ações à vista, a principal errada e dois selos (três no encaixe).
  - C3: sem Iniciar no Agendado.
  - C4: sem "Mais ações".
  - C5: conteúdo sob o botão + nas 8 telas e nenhuma faixa.
  - C6: atalhos grandes no celular.
  - C7: pendências antes da data e sem o aviso.
  - C8: os textos novos não existem.

  Depois da suíte completa, quatro verificações desse arquivo passaram a medir mesmo sem a faixa ou os elementos novos,
  para que, na 11.11.0, falhem com essa mensagem e não com um erro de medição. No código do B8, o arquivo rodou de novo:
  16/16.
- **Unitários** (`node --test "tests/unit/*.test.js"`): 217 ok e 1 pulado (fixture 9.x ausente, como antes), 0 falha.
- **Build e integridade:** `python3 tools/construir_pwa.py` e `--verificar` **APROVADO** (0 erros, 0 avisos).

## Limites e decisões

- **320 × 640:** o Próximo atendimento fica na primeira tela, mas o título da Agenda de hoje começa em 655 px,
  abaixo da área livre (472 px). O critério é 390 × 844 e 1280 × 900; em 320 px a agenda começa 891 px
  mais acima que antes.
- **Iniciar no Agendado** e **Consultar** são as únicas ações novas (tabela do B8); "Pagamento" virou "Receber". O
  Funcionário passa a ver Iniciar também no Agendado (a regra de dados já permitia; nenhuma permissão mudou).
- **Realizado e pago** mostra só "Mais ações" (Consultar e Editar), como pede a tabela do B8.
- **Falta** continua mostrando "A receber R$ X" quando há saldo, como antes; Receber continua fora dos cartões de falta
  e de cancelado, como o "Pagamento" estava.
- **A faixa do + ocupa o rodapé do celular:** com a barra inferior, 168 px em 390 × 844 (a área livre da primeira tela
  vai até 676 px; antes, só a barra, até 764 px). Foi a forma de o + nunca cobrir conteúdo sem tirá-lo da tela; nos
  formulários a faixa sai junto com o botão.
- **"Mais ações" abre no fluxo**, empurrando o conteúdo abaixo, e não como menu flutuante: os painéis têm
  `overflow: hidden`.
- **Botão + nos formulários:** some no celular nas telas de digitação e com campo de texto em foco; a criação continua
  pelo + nas demais telas, pela barra inferior e pelos botões próprios das telas.
- **Contraste do :hover dos links:** o `.text-link:hover` geral usa a cor principal, que no fundo amarelo dos avisos do
  tema claro fica abaixo de 4,5:1. Corrigido no aviso novo da Agenda; o mesmo padrão em avisos que já existiam é
  anterior ao B8 e ficou como estava (medido: "Fazer backup", no aviso de backup, 4,23:1 com o mouse em cima no tema
  claro; 11,65:1 sem o mouse e 7,67:1 no escuro).
- Arquivos além dos previstos: nenhum no app (`shell.js` não precisou mudar: o botão + e a faixa são CSS). Ferramentas
  de evidência fora do app: `tools/visual/medir_b8.mjs` e `tools/visual/montar_pranchas_b8.py`.
- B9 e B10 não foram iniciados.
