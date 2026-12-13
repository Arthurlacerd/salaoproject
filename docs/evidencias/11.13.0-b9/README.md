# Evidências — 11.13.0 (Fase 1, B9: linguagem e rótulos)

Gerado por `node tools/visual/medir_b9.mjs` (padrão: `--antes c898c1e`, 11.12.0 em `main`); pranchas por
`python3 tools/visual/montar_pranchas_b9.py docs/evidencias/11.13.0-b9/capturas docs/evidencias/11.13.0-b9/pranchas`.
A ferramenta monta duas cópias do app: **antes** = 11.12.0; **depois** = a mesma árvore com `css/` e `js/` da branch
(exceto `js/versao.js`, reconstruído com `construir_pwa.py --raiz`; por isso o rodapé das capturas diz 11.12.0 nas
duas e as notas da versão em Sobre são as da 11.12.0). As duas recebem os mesmos dados (`tests/e2e/_dia_b8.js`: um
atendimento em cada situação — falta, realizado e pago, realizado com saldo, em atendimento, confirmado, agendado,
cancelado e um encaixe —, duas pendências de dias anteriores, uma despesa e 8 clientes), o mesmo relógio
(quinta-feira 10/12/2026 10:40, America/São_Paulo), `prefers-reduced-motion` e os mesmos usuários (administração,
recepção e funcionário). A fase dos diálogos roda por último porque altera os dados, igual nas duas cópias: registra
R$ 50,00 no atendimento agendado das 13:00 (para o cancelamento com valor recebido), cria a "Cliente Avulsa B9" (para
a exclusão) e conclui o atendimento em andamento (para as observações).

"Texto visível" = `innerText` da tela inteira (com rolagem), sem as notas da versão em Sobre, que descrevem a própria
mudança. As 34 telas são as rotas da administração (menu, abas, visões, formulários e detalhes).

## 1. Menu × título — CP2 (`medidas/rotulos.json`, `pranchas/menu-1280.jpg`)

| Perfil | Itens do menu | Antes: título diferente do item | Depois |
|---|---|---|---|
| Administração | 15 | **6**: Hoje → "Bom dia!", Painel → "Como está o salão", Financeiro → "Financeiro analítico", Privacidade → "Privacidade e dados", Instalar app → "Instalar Salão.gestão", Sobre → "Sobre o Salão.gestão" | **0** |
| Recepção | 6 | **3**: Hoje → "Bom dia, Joana!", Instalar app, Sobre | **0** |
| Funcionário | 5 | **3**: Hoje → "Bom dia, Bruna!", Instalar app, Sobre | **0** |

O item "Instalar app" passou a "Instalar aplicativo" (menu e título). Sobrancelhas da administração (texto no código;
a CSS mostra em maiúsculas):

| Tela | Antes | Depois |
|---|---|---|
| Hoje | HOJE · 10/12/2026 · Quinta-feira | 10/12/2026 · Quinta-feira |
| Agenda · Clientes · Serviços | ORGANIZAÇÃO DOS HORÁRIOS · CRM · CATÁLOGO | Operação |
| Painel · Despesas | PAINEL DE CONTROLE · FINANCEIRO | Financeiro |
| Financeiro | FINANCEIRO (o título era "Financeiro analítico") | — (seria igual ao título) |
| Dados e backup · Privacidade · Usuários · Configurações · Manutenção · Auditoria · Instalar aplicativo · Sobre | SEUS DADOS, NO SEU DISPOSITIVO · PRIVACIDADE E DADOS · ACESSO NESTE DISPOSITIVO · CENTRAL DO SALÃO · SISTEMA · HISTÓRICO · COMO UM APLICATIVO · INFORMAÇÕES | Sistema |

## 2. Atalhos — CP2, RC1 (`pranchas/atalhos.jpg`, `pranchas/financeiro-a-receber-1280.jpg`)

Os atalhos de Hoje, do botão + e da paleta são os mesmos cinco, antes e depois.

| Antes | Depois | Abre | Título da tela que abre |
|---|---|---|---|
| Novo cliente | **Nova cliente** | `#/cliente/novo` | Nova cliente |
| Novo atendimento | **Novo agendamento** | `#/atendimento/novo` | Novo agendamento |
| Nova despesa | Nova despesa | `#/despesas` | Despesas (seção "Nova despesa") |
| Novo serviço | Novo serviço | `#/servico/novo` | Novo serviço |
| Registrar pagamento | Registrar pagamento | `#/financeiro` → **`#/financeiro?aba=pendencias`** | "Financeiro analítico", aba Análise → **"Financeiro", aba "A receber (2)"** |

Recepção: os mesmos dois atalhos de criação (agora "Nova cliente" e "Novo agendamento") e nenhum "Registrar
pagamento", antes e depois; funcionário: nenhum atalho, antes e depois. Na linha compacta do tablet e do desktop, "agendamento" (103 px a 15 px) é mais longo que o antigo
"atendimento" (96 px): a letra passou a 14% da largura do atalho (era 15%) e o ícone sai até 9rem (era 8,4rem). O
teste L1 confere 17 larguras, de 700 a 1920 px: nenhuma palavra partida e nenhum rótulo fora do atalho. Na prancha,
em 1150 px o ícone sai.

## 3. Pendências × A receber — G9 (`medidas/rotulos.json`)

| Onde | Antes | Depois |
|---|---|---|
| Hoje (indicador) | **Pendências** · 2 · "R$ 260,00 a receber" · "Ver pendências" | **A receber** · R$ 260,00 · "2 atendimentos, todos os períodos" · "Ver valores a receber" |
| Painel | A receber · R$ 260,00 · "2 pendência(s)" | A receber · R$ 260,00 · "2 atendimentos, todos os períodos" |
| Financeiro (Análise) | A receber (total em aberto) · R$ 260,00 · "2 atendimento(s) pendente(s), todos os períodos" | A receber · R$ 260,00 · "2 atendimentos, todos os períodos" |
| Abas do Financeiro | Análise · Recebimentos · **Pendências (2)** | Análise · Recebimentos · **A receber (2)** |
| Detalhe (realizado com saldo) | Valor · Recebido · **Falta receber** | Valor · Recebido · **A receber** |
| Detalhe (falta) | Valor · Recebido · Falta receber | Valor · Recebido |
| Cartão (falta) | "A receber R$ 45,00" | — |
| Cartão (cancelado ou falta, já quitado) | "Pago" (ajuste do PR #24) | "Recebido R$ X" (`medidas/cartoes-recebido.json`, `pranchas/cartoes-recebido.jpg`) |

O total é o mesmo nas três telas, antes e depois (R$ 260,00). "pendênci" no texto visível das 34 telas: antes **12
ocorrências em 8 telas** (Hoje, Agenda nas três visões, Painel e as três abas do Financeiro); depois **6, só na
Agenda** (dia, semana e lista: o painel e o aviso das pendências).

## 4. "(s)" e plurais — H6 (`medidas/rotulos.json`)

| | Antes | Depois |
|---|---|---|
| "(s)" no texto visível | **25 em 10 telas**: Financeiro 6, Agenda 3 (em cada visão), Dados 3, Hoje 2, Diagnóstico 2, Clientes 1, Painel 1, Auditoria 1 | **0** |
| Exemplos | "3 realizado(s)", "1 pago(s)", "8 cliente(s)", "2 pendência(s)", "1 despesa(s)", "evento(s)", "ícone(s)", "aviso(s)" | "3 realizados", "1 pago", "8 clientes", "1 despesa" |
| Plurais fixos (Painel) | "3 realizados · 1 cancel. · 1 faltas" | "3 realizados · 1 cancelado · 1 falta" |

No código, 43 "(s)" saíram (telas, diálogos, avisos e as mensagens de Diagnóstico e da validação do backup); o teste
unitário `plural.test.js` falha se um voltar.

## 5. Caixa — CP2 (`medidas/caixa.json`, `pranchas/caixa-390.jpg`, `pranchas/formularios-390.jpg`)

Oito telas em 390 px (Hoje, Clientes, Painel, Financeiro, Novo agendamento, Novo serviço, detalhe de um atendimento e
Dados e backup):

| | Antes | Depois |
|---|---|---|
| Botões em maiúsculas | **13 de 29** ("NOVA CLIENTE", "APLICAR PERÍODO", "VOLTAR", "SALVAR AGENDAMENTO", "CANCELAR"…) | **0 de 29** |
| Sobrancelhas | 9, 8 em maiúsculas — as 8 escritas assim no código | 8 (Financeiro não tem), todas em maiúsculas **pela CSS**; 0 escritas em maiúsculas no código |
| Rodapé dos formulários | CANCELAR · SALVAR AGENDAMENTO | **Sair sem salvar** · Salvar agendamento |

## 6. Diálogos — H4 (`medidas/dialogos.json`, `pranchas/dialogos-*.jpg`)

390 px; o tema escuro tem os mesmos títulos, textos e botões do claro, nos dois lados. Foco inicial: o botão da ação,
como antes (comportamento do `modal`); nas observações, o campo de texto.

| Diálogo | Antes: título · botões | Depois: título · botões | Destaque de perigo |
|---|---|---|---|
| Cancelar atendimento | Atenção · Cancelar / Sim, continuar | **Cancelar atendimento?** · **Voltar / Cancelar atendimento** | sim → sim |
| Cancelar com R$ 50,00 recebido | o mesmo | o mesmo, com "O valor já recebido continua registrado; nada é estornado automaticamente." | sim → sim |
| Foi realizado (pendência) | Confirmar · Cancelar / Confirmar | **Registrar como realizado?** · **Voltar / Registrar como realizado** | não → não |
| Excluir cliente sem atendimentos | Atenção · Cancelar / Sim, continuar | **Excluir cliente?** · **Voltar / Excluir cliente** | sim → sim |
| Excluir cliente com atendimentos | Atenção · Cancelar / Sim, continuar (e depois o erro) | **Esta cliente não pode ser excluída** · **Fechar** | sim → não (é um aviso) |
| Excluir despesa | Atenção · "Excluir esta despesa?" · Cancelar / Sim, continuar | **Excluir despesa?** · "A despesa "Produtos de coloração" de R$ 48,00 (10/12/2026) será excluída…" · **Voltar / Excluir despesa** | sim → sim |
| Observações depois de Concluir | Observações do atendimento · Cancelar / Salvar observações | o mesmo título, o texto "O atendimento já está registrado como realizado. As observações são opcionais." · **Voltar** / Salvar observações | não → não |

Depois de "Voltar" nas observações, o atendimento continua Realizado (antes e depois). Em 320 px todos os diálogos
cabem na tela, antes e depois (`pranchas/dialogos-claro-320.jpg`).

## 7. Telas — layout nos dois temas (`medidas/telas.json`, `pranchas/telas-*.jpg`)

34 telas × 320, 390, 768 e 1280 px × claro e escuro = **272 cenas**.

| | Antes | Depois |
|---|---|---|
| Cenas com rolagem horizontal da página | 0 | **0** |
| Títulos, sobrancelhas, botões do cabeçalho e do formulário, saudação ou abas fora da tela | nenhum | **nenhum** |
| Faixa de abas do Financeiro (rola na horizontal por desenho) com a aba ativa cortada | 320 e 390 px: "Pendências (2)" em 247–382 px | só 320 px: "A receber (2)" em 247–370 px |

A faixa de abas é a única faixa que rola (`.tabs`, `overflow-x: auto`); a medida a trata como um todo.

## Pranchas

| Arquivo | Conteúdo |
|---|---|
| `menu-1280.jpg` | menu lateral, antes \| depois |
| `atalhos.jpg` | atalhos de Hoje em 768, 1150 e 1280 px, antes \| depois |
| `financeiro-a-receber-1280.jpg` | a tela que "Registrar pagamento" abre, antes \| depois |
| `caixa-390.jpg` | topo de oito telas, antes (cima) \| depois (baixo) |
| `formularios-390.jpg` | rodapé dos formulários, antes \| depois |
| `dialogos-{claro,escuro}-390.jpg` | os sete diálogos, antes \| depois |
| `dialogos-claro-320.jpg` | os diálogos em 320 px (janela inteira), antes (cima) \| depois (baixo) |
| `cartoes-recebido.jpg` | cartões de cancelado e falta (quitados e parciais), normal quitado e normal com saldo: antes \| depois, claro e escuro |
| `telas-{claro,escuro}-{320,390,768,1280}.jpg` | Hoje, Financeiro › A receber, Painel e o detalhe de um atendimento com saldo, primeira tela, antes \| depois |

As capturas completas ficam em `capturas/` (fora do git; regeradas pela ferramenta).
