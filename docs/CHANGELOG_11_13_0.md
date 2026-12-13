# Salão.gestão 11.13.0 — Fase 1, bloco B9: linguagem e rótulos

**Tipo:** MINOR. Bloco B9 da auditoria UX/UI da Fase 1 (achados **G9** Pendências × A receber, **CP2** menu, títulos,
atalhos e caixa, **RC1** Registrar pagamento, **H6** plurais e "(s)", **G10** rótulos de navegação e de ações, **H4**
diálogos).  
**Base:** 11.12.0 (`main`, `c898c1e`). **Banco:** IndexedDB nativo 1, schema 2 — sem migration, store ou índice novo.  
**Formato `.salaobackup`:** v1, sem mudança. **Regras de negócio, cálculos financeiros, pagamentos, permissões, service
worker, funcionamento offline, backup e restauração:** sem mudança. O código muda em `js/ui/views.js`, `js/ui/shell.js`
e `js/ui/util.js` (textos, rótulos e diálogos), `js/app.js` (dois textos), `css/ds11.css` (caixa de botões e
sobrancelhas; o título de Hoje) e, só no texto das mensagens (plural), `js/data/diagnostico.js` e
`js/data/validacao_backup.js`; além do número da versão (`js/versao.js`, com a integridade refeita pelo build, e
`package.json`).

## O problema

Medido na 11.12.0 com o dia de teste do B8 (`tests/e2e/_dia_b8.js`: um atendimento em cada situação, duas pendências
de dias anteriores e uma despesa; relógio 10/12/2026 10:40):

- **G9.** "Pendências" nomeava duas coisas diferentes. Na Agenda, agendamentos de dias anteriores sem conclusão. Em
  Hoje e no Financeiro, valores ainda não pagos: o indicador "Pendências" de Hoje ("R$ X a receber", link "Ver
  pendências", que levava ao Financeiro) e a aba "Pendências (N)" do Financeiro. O mesmo total ainda aparecia como "A
  receber (total em aberto)" no indicador do Financeiro e "Falta receber" no detalhe — que se confundia com a situação
  Falta. Cartões e detalhe de atendimentos com falta ou cancelados mostravam um valor "a receber" que o Financeiro não
  conta.
- **CP2.** O item do menu e o título da tela diferiam em 6 dos 15 itens do menu da administração (3 de 6 na recepção e
  3 de 5 no funcionário): Hoje ("Bom dia!"; na recepção, "Bom dia, Joana!"), Painel ("Como está o salão"), Financeiro
  ("Financeiro analítico"), Privacidade ("Privacidade e dados"), Instalar app ("Instalar Salão.gestão") e Sobre ("Sobre
  o Salão.gestão"). As sobrancelhas acima dos títulos vinham escritas em maiúsculas no
  código ("CRM", "CATÁLOGO", "CENTRAL DO SALÃO", "COMO UM APLICATIVO", "O QUE FOI FEITO"…), cada uma com um critério.
  Os botões `.button` eram forçados em maiúsculas pela CSS e os botões dos cartões e links não: dois estilos de ação
  lado a lado. Os atalhos diziam "Novo cliente" (o formulário se chama "Nova cliente") e "Novo atendimento" (abre
  "Novo agendamento").
- **RC1.** "Registrar pagamento" (atalhos de Hoje, botão + e paleta) abria o Financeiro na aba Análise; a lista do que
  falta receber era a terceira aba.
- **H6.** 25 "(s)" no texto visível de 10 das 34 telas ("3 realizado(s)", "1 pago(s)", "8 cliente(s)", "2
  pendência(s)", "1 despesa(s)"…; 43 no código, contando diálogos, avisos e mensagens) e plurais fixos que erravam
  com 1 ("1 faltas", "1 cancel.", "1 importadas", "1 clientes").
- **G10.** Rótulos com barra ("Editar / remarcar", "Registrar pagamento / estorno", "Ocultar/mostrar valores"), ações
  de uma palavra só ("Falta", "Cancelar"), "Abrir atendimento" no cartão Próximo (os cartões dizem "Consultar"),
  "Anteriores" na Auditoria para eventos mais novos, "Instalar app", "Minha conta" no chip que abre "Minha senha" e
  formulários que saíam por "Cancelar" — a mesma palavra que cancela um atendimento.
- **H4.** `confirmar()` adivinhava o perigo por palavras no texto e, nos destrutivos, mostrava "Atenção" com os botões
  "Cancelar" e "Sim, continuar": no cancelamento de um atendimento, "Cancelar" desistia do cancelamento. Excluir uma
  cliente com atendimentos pedia confirmação ("Excluir Ana…? Esta ação não pode ser desfeita.") e só depois avisava
  que não era possível. "Excluir esta despesa?" não dizia qual. Depois de Concluir, o campo de observações tinha
  "Cancelar", que parecia desfazer a conclusão.

## O que mudou

### G9 — "Pendências" só na Agenda; "A receber" para valores não pagos

- **Pendências** = agendamentos de dias anteriores sem conclusão, só na Agenda (painel e aviso), como já era lá.
- **A receber** = o que falta receber de um atendimento (valor menos o recebido). Os totais somam os atendimentos
  realizados ainda não pagos — o mesmo conjunto e o mesmo total que o Financeiro sempre calculou: realizados ou a
  classificar, pagamento pendente ou parcial, saldo maior que zero, todos os períodos.
  - Hoje: o indicador passa a "A receber", com o valor em destaque, a nota "N atendimentos, todos os períodos" e o
    link "Ver valores a receber", que abre a aba A receber do Financeiro;
  - Financeiro: aba "A receber (N)" (o endereço `aba=pendencias` não muda), vazio "Nada a receber" e o indicador
    "A receber" (sem "(total em aberto)"); Painel: a mesma nota "todos os períodos";
  - detalhe do atendimento e tela de pagamento: "A receber" no lugar de "Falta receber";
  - cartões: como no B8, "A receber R$ X" (ou "Parcial · a receber R$ X") — num agendamento futuro, é o valor que
    ainda vai ser cobrado.
- **Falta e Cancelado não mostram "a receber"** no cartão nem no detalhe (o Financeiro também não os conta); se algo já
  foi recebido, o cartão diz "Recebido R$ X" — também quando o atendimento estava quitado e depois foi cancelado ou
  marcado como falta (a verificação de cancelado e falta vem antes da de "Pago"; o valor recebido e o histórico de
  pagamentos não mudam e nada é estornado). O saldo continua calculado igual e o pagamento continua possível pela
  tela do atendimento, como antes.

### RC1 — "Registrar pagamento" abre a lista do que falta receber

O atalho (Hoje, botão + e paleta) abre `#/financeiro?aba=pendencias`, a aba **A receber**: cada linha leva ao
atendimento e tem a ação de receber. A permissão é a mesma (`financeiro.ler`): recepção e funcionário continuam sem o
atalho.

### CP2 — o nome do menu é o título da tela; atalhos e caixa

- **Título (h1) = item do menu** em todas as telas do menu, nos três perfis: "Hoje" (a saudação, "Bom dia!" ou "Bom
  dia, Joana!", fica ao lado, na mesma linha quando cabe), "Painel" (o "Como está o salão" vai para o subtítulo), "Financeiro",
  "Privacidade", "Instalar aplicativo" e "Sobre".
- **Sobrancelha** (o rótulo pequeno acima do título) diz onde a tela fica: o grupo do menu ("Operação",
  "Financeiro", "Sistema"), a tela de origem ("Agenda" acima de Atendimentos e do formulário de agendamento, "Dados e
  backup" acima de Desfazer e Integridade) ou o tipo de registro ("Atendimento", "Cliente"). Quando seria igual ao
  título (Financeiro), não aparece. Escrita em caixa normal no código; a CSS a põe em maiúsculas (leitores de tela leem
  a palavra, não letra por letra).
- **Botões em caixa normal**, como os botões dos cartões e os links (`.button` e o botão de prévia das Configurações
  perdem `text-transform: uppercase` e o espaçamento extra). A legenda da marca ("Gestão do salão") e a sobrancelha do
  login ("Salão.gestão") seguem a mesma regra: caixa normal no código, maiúsculas pela CSS.
- **Atalhos:** "Nova cliente" e "Novo agendamento" (o nome do formulário que abrem); "Nova despesa", "Novo serviço" e
  "Registrar pagamento" já batiam. O botão "Agendar" do topo e dos cartões de cliente continua (é o verbo da ação e
  abre o mesmo formulário). Na linha compacta de atalhos do tablet e do desktop (B8), a palavra mais longa passa a ser
  "agendamento" (103 px em 15 px; "atendimento" tinha 96): a letra acompanha 14% da largura do atalho (era 15%) e o
  ícone sai até 9rem de largura (era 8,4rem), para nenhuma palavra partir de 700 a 1920 px. Efeito: entre 700 e
  800 px a letra fica até 1 px menor (12,0 a 14,8 px; antes 12,9 a 15 px) e, em 1150 px, o ícone sai.

### H6 — plural de verdade

`plural(n, um, varios)` em `js/ui/util.js`: só 1 vai no singular (0, 2, 3… no plural), e aceita a expressão inteira
para a concordância sair certa ("1 atendimento realizado", "Falta 1 arquivo"). Os 43 "(s)" do código saíram (telas,
diálogos, avisos e as mensagens de Diagnóstico e da validação do backup) e os plurais fixos passaram a usar a função.

### G10 — rótulos de navegação e de ações

| Onde | Antes | Depois |
|---|---|---|
| Cartões e detalhe (Mais ações) | Editar / remarcar · Falta · Cancelar | **Editar ou remarcar** · **Registrar falta** · **Cancelar atendimento** |
| Formulário de agendamento (título) | Editar / remarcar atendimento | **Editar ou remarcar atendimento** |
| Detalhe do atendimento | Registrar pagamento / estorno · Falta receber | **Registrar pagamento ou estorno** · **A receber** |
| Cartão Próximo atendimento | Abrir atendimento | **Consultar** (como nos cartões) |
| Formulários (agendamento, encaixe, serviço, edição de despesa) | Cancelar | **Sair sem salvar** |
| Auditoria (paginação) | Anteriores (eventos mais novos) | **Mais recentes** |
| Menu, Diagnóstico | Instalar app | **Instalar aplicativo** |
| Paleta de comandos | Ocultar/mostrar valores | **Ocultar ou mostrar valores** |
| Chip do perfil (dica) | Minha conta | **Minha senha** (a tela que abre) |
| Aviso ao salvar um agendamento | Agendamento salvo com sucesso! | **Agendamento salvo.** (como os demais) |

### H4 — diálogos que dizem o que acontece

Regra: o **título** pergunta a ação; o **texto** diz a consequência; o **botão da ação** tem o verbo dela; o outro
botão é **Voltar** (desiste e não muda nada — Escape e clicar fora também). **Fechar** só em avisos de um botão.
"Cancelar …" só como ação com objeto (Cancelar atendimento). Os destrutivos têm o destaque de perigo, agora indicado
por quem chama (`perigo: true`), não adivinhado pelo texto.

| Diálogo | Antes | Depois |
|---|---|---|
| Cancelar atendimento | Atenção · "Cancelar este atendimento?" · Cancelar / Sim, continuar | **Cancelar atendimento?** · "O atendimento de Eduarda Lima em 10/12/2026 às 13:00 ficará como Cancelado e o horário será liberado." (+ "O valor já recebido continua registrado; nada é estornado automaticamente.", se houver) · **Voltar / Cancelar atendimento** |
| Foi realizado (pendência) | Confirmar · "Registrar como realizado o atendimento de 08/12/2026? …" · Cancelar / Confirmar | **Registrar como realizado?** · "O atendimento de Helena Prado em 08/12/2026 às 14:00 não foi concluído no sistema na data. Ele passa a constar como realizado." · **Voltar / Registrar como realizado** |
| Excluir cliente sem atendimentos | Atenção · "Excluir Fulana? Esta ação não pode ser desfeita." · Cancelar / Sim, continuar | **Excluir cliente?** · "Fulana será excluída do cadastro. Esta ação não pode ser desfeita." · **Voltar / Excluir cliente** |
| Excluir cliente com atendimentos | a mesma confirmação; depois de confirmar, o erro | **Esta cliente não pode ser excluída** · "Ana … tem 1 atendimento registrado. Para preservar o histórico financeiro, clientes com atendimentos não podem ser excluídas." · **Fechar** |
| Excluir despesa | Atenção · "Excluir esta despesa?" · Cancelar / Sim, continuar | **Excluir despesa?** · "A despesa "Produtos de coloração" de R$ 48,00 (10/12/2026) será excluída. Esta ação não pode ser desfeita." · **Voltar / Excluir despesa** |
| Cliente com o mesmo telefone | Confirmar · (mensagem) · Cancelar / Confirmar | **Salvar mesmo assim?** · (mensagem) · **Voltar / Salvar mesmo assim** |
| Observações depois de Concluir | Observações do atendimento · Cancelar / Salvar observações | o texto "O atendimento já está registrado como realizado. As observações são opcionais." · **Voltar / Salvar observações** |
| Voltar de versão (Manutenção) | Voltar de versão · Cancelar / Confirmar | **Manter a versão atual / Voltar para a versão X** |
| Atualizar sem backup | Cancelar / Atualizar sem backup | **Voltar / Atualizar sem backup** |

Excluir cliente com atendimentos é a única mudança de fluxo: a exclusão já era recusada (regra de `Cli.excluir`, que
continua valendo e é testada direto no núcleo); agora o aviso vem antes, em vez de uma confirmação que não excluiria
nada. Os demais diálogos já diziam a ação no botão (correções da Integridade, Redefinir senha, observações não
salvas ou alteradas em outra aba) e não mudam, a não ser o botão de desistir, que passa de "Cancelar" a "Voltar" onde
era "Cancelar" (`modal`, `confirmar`, `comparar` e `pedir` usam "Voltar" por padrão).

## Nomes adotados (glossário)

| Conceito | Nome | Não usar para isso |
|---|---|---|
| Agendamento de dia anterior sem conclusão | **Pendência** (Agenda) | valores não pagos |
| O que falta receber de um atendimento; nos totais, a soma dos realizados ainda não pagos | **A receber** (Hoje, Painel, Financeiro, cartões, detalhe) | "Pendências", "Falta receber", "em aberto" |
| Criar um horário futuro | **Novo agendamento** (formulário, atalho, botão da Agenda); **Agendar** (verbo nos botões) | "Novo atendimento" |
| Registro feito na hora, sem agendamento | **Registrar atendimento já concluído** (encaixe) | — |
| Desistir de um diálogo | **Voltar** | "Cancelar", "Não" |
| Fechar um aviso de um botão | **Fechar** | "OK" |
| Sair de um formulário sem gravar | **Sair sem salvar** | "Cancelar" |
| Confirmar | o verbo da ação ("Excluir cliente", "Cancelar atendimento", "Registrar como realizado") | "Sim, continuar", "Confirmar" quando há verbo |
| Situação Falta / ação | **Falta** (situação) / **Registrar falta** (ação) | "Falta" como botão |
| Ver um registro | **Consultar** | "Abrir atendimento" |

Mantidos de propósito: o valor gravado "Pendente" do pagamento (dado, não rótulo), o endereço `aba=pendencias`
(links salvos continuam valendo), "Foi realizado", "Receber" e "Receber saldo" (B8), "Registrar atendimento concluído"
no envio do encaixe, os termos de backup e manutenção, e o título da aba do navegador.

## Validação

- **Build e integridade:** `python3 tools/construir_pwa.py` e `--verificar`: APROVADO (0 erros, 0 avisos).
- **Unitários:** 222 testes — 221 aprovados, 0 falhas, 1 pulado (o backup real 9.x, que não está no repositório, como
  antes). Novo `tests/unit/plural.test.js`: `plural()` com 0, 1 e vários, número com marcação (`<strong>`) e uma
  varredura que falha se um "(s)" voltar ao texto de `js/`.
- **Navegador (Chromium):** suíte completa com 402 testes — 402 aprovados, 0 falhas, 0 pulados. Novo
  `tests/e2e/fase1_b9_linguagem.test.js` (23 testes):
  - **L1** menu = título nos três perfis (e a barra inferior igual ao menu); atalhos de Hoje, do botão + e da paleta
    iguais, com o nome da tela que abrem; na linha compacta de atalhos, nenhuma palavra partida de 700 a 1920 px;
  - **L2** "Pendências" só na Agenda (varre as 34 telas); "A receber" em Hoje, Painel e Financeiro com o mesmo total;
    falta e cancelado sem "a receber";
  - **L3** "Registrar pagamento" abre a aba A receber pelo atalho, pelo botão + e pela paleta; recepção e funcionário
    continuam sem o atalho e sem o Financeiro;
  - **L4** nenhum "(s)" no texto visível das 34 telas; **L5** plurais na tela com 0, 1 e vários;
  - **L6** seis diálogos: título, texto, botões e destaque; Voltar e Escape não mudam nada (cancelar com valor recebido
    não estorna; Voltar nas observações não desfaz a conclusão); a exclusão de cliente com atendimentos continua
    recusada pelo núcleo;
  - **L7** botões sem `text-transform`; sobrancelhas em maiúsculas pela CSS e em caixa normal no código;
  - **L9** cartão de cancelado ou falta com valor recebido (quitado ou parcial): "Recebido R$ X", sem "Pago" nem "a receber";
    normal quitado segue "Pago" e normal com saldo segue "Parcial · a receber R$ X"; valores e histórico de pagamentos
    intactos; cancelado e falta fora do indicador, da aba e da lista "A receber";
  - **L8** claro e escuro: 34 telas em 320, 390, 768 e 1280 px sem rolagem horizontal e sem título, botão ou aba fora
    da tela; "Mais ações" e os diálogos cabem em 320 px; título e saudação de Hoje com contraste ≥ 4,5:1.
- **Controle negativo:** o mesmo arquivo na 11.12.0 falha em 20 dos 22 primeiros testes. Passam só "L3 func" (a permissão não
  mudou) e a linha de atalhos de 700 a 1920 px (os rótulos antigos eram mais curtos; o teste guarda a correção da
  CSS). "L3 recep" falha só nos nomes dos atalhos ("Novo cliente", "Novo atendimento"), não na permissão; L8 falha
  porque, em 390 px, a aba ativa "Pendências (3)" ficava cortada (247–382 px).
- **Medições antes → depois** (`docs/evidencias/11.13.0-b9/`, mesmos dados e relógio): menu ≠ título 6/3/3 → 0/0/0
  (administração, recepção, funcionário); "(s)" 25 em 10 telas → 0; "pendênci" em 8 telas → só nas 3 visões da
  Agenda; o mesmo total "A receber" (R$ 260,00) em Hoje, Painel e Financeiro, antes e depois; botões em maiúsculas
  13 de 29 → 0; sobrancelhas escritas em maiúsculas no código 8 → 0; 272 cenas (34 telas × 4 larguras × 2 temas)
  sem rolagem horizontal e sem elemento fora da tela, antes e depois; diálogos cabem em 320 px, antes e depois, com o
  mesmo texto e os mesmos botões no tema escuro.

## Limites e decisões

- **Falta e Cancelado sem "a receber"** é a mudança visível mais sensível: o cartão de falta deixa de dizer "A receber
  R$ 45,00". O Financeiro nunca contou esses valores; o saldo continua no registro e o pagamento continua possível pela
  tela do atendimento ("Registrar pagamento ou estorno"). Nenhum cálculo mudou.
- **Excluir cliente com atendimentos** passa a avisar antes (diálogo de um botão, "Fechar"). É a única mudança de
  fluxo do bloco e não muda a regra: `Cli.excluir` continua recusando (o teste chama o núcleo direto).
- **Faixa de abas do Financeiro (pré-existente):** as abas rolam na horizontal por desenho (`.tabs` com `overflow-x`).
  Em 320 e 360 px, "A receber (N)" (247–370 px) passa da borda e a página abre com a faixa no início: a aba ativa
  aparece em parte quando "Registrar pagamento" abre a lista. Na 11.12.0, "Pendências (N)" (247–382 px) passava da
  borda até em 390 px; agora cabe inteira a partir de 390 px. Rolar a aba ativa para a vista seria uma mudança de
  comportamento fora deste bloco.
- **Folha "Mais" em 320 px (pré-existente):** a coluna da direita corta "Configurações" igual na 11.12.0. "Instalar
  aplicativo" quebra em duas linhas, como "Dados e backup".
- **Foco inicial nos diálogos de perigo:** continua no botão da ação (comportamento do `modal` desde antes); agora o
  botão diz a ação ("Cancelar atendimento", "Excluir cliente"), não "Sim, continuar". "Registrar falta" continua sem
  confirmação, como antes.
- **Topo de Hoje:** a sobrancelha (data e dia da semana) passa a maiúsculas pela regra comum das sobrancelhas
  ("10/12/2026 · QUINTA-FEIRA"); antes, "HOJE" vinha escrito em maiúsculas e o dia da semana não.
- **Mantidos:** o valor gravado "Pendente" do pagamento, o endereço `aba=pendencias`, o título da aba do navegador, os
  textos de backup, restauração e manutenção (fora os botões de desistir, que viram "Voltar") e "Agendar" como verbo
  nos botões. `tools/visual/medir_b8.mjs` mede o B8 contra a 11.11.0 e procura os rótulos daquela época ("Ver
  pendências"); é uma ferramenta histórica e não foi alterada.
