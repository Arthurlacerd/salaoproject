# Salão.gestão 11.8.0 — Agenda: Agendamentos × Atendimentos e encaixe

**Tipo:** MINOR (veja `docs/VERSIONAMENTO.md`). Melhoria funcional compatível.
**Base:** 11.7.0 (`afa1b5c`). **Banco:** IndexedDB `salao_gestao`, versão nativa **1**, schema **2** — sem migration, sem
store nova, sem índice novo.
**Formato `.salaobackup`:** v1. Três campos **opcionais** novos em `atendimentos` (`origem`, `inicio_real`, `fim_real`),
validados quando presentes; as versões 11.3–11.7 os preservam como campos extras. Mesmo checksum.
**Service worker, manifest e CSS:** sem mudança. A lista de cache e os hashes mudam via build.

## Objetivo

Separar a gestão dos compromissos futuros do registro dos serviços efetivamente prestados, com uma única fonte de dados
(o mesmo registro de atendimento, com o mesmo id e histórico, nas duas abas).

## O que mudou

1. **Aba Agendamentos** (`#/agenda`, com os modos dia, semana e lista e os horários livres de sempre):
   - sem filtro, mostra os **compromissos** — aguardando confirmação, confirmados e registros antigos "A classificar";
     o resumo informa quantos aguardam confirmação e quantos estão confirmados;
   - **Pendências:** agendamentos de datas passadas ainda aguardando/confirmados (e todo "A classificar") aparecem num
     painel próprio. **Nada é marcado como realizado sozinho**: a profissional decide — «Foi realizado» (com confirmação
     e, em seguida, as observações), Falta, Cancelar ou Remarcar;
   - **Cancelados e faltas** continuam registrados e consultáveis pela situação (histórico);
   - ações: Novo agendamento, Confirmar, Remarcar, Cancelar (e Iniciar, que leva o registro para Atendimentos).
2. **Aba Atendimentos** (`#/atendimentos`): em andamento e realizados — inclusive encaixes — com filtros de situação,
   período (padrão: últimos 30 dias; em andamento aparece sempre), cliente, serviço (sem diferenciar acento), origem e
   situação do pagamento. Concluir continua abrindo as observações (11.6).
3. **Transição:** iniciar um agendamento o tira dos compromissos e o mostra em Atendimentos como em andamento — é o
   **mesmo registro**; concluir o mantém no histórico como realizado.
4. **Registrar atendimento já concluído (encaixe)** — `#/atendimento/encaixe`, a partir da aba Atendimentos:
   - cliente cadastrada ou nova; serviço; data do serviço (não pode ser futura); horário real de início e término
     (opcionais); valor; **somente os pagamentos efetivamente recebidos** (forma, valor e data — que não pode ser futura —, uma ou mais linhas);
     o restante fica como saldo a receber;
   - nasce **Realizado**, com `origem: "encaixe"`; **não passa** por Agendado, Confirmado ou Em atendimento e **não cria
     agendamento**; depois de salvar, as observações são oferecidas como ao concluir;
   - edição dos dados do encaixe em `#/atendimento/:id/encaixe` (cliente, serviço, valor, data e horários reais), com a
     proteção contra gravações concorrentes; pagamentos e estornos pela tela de pagamento de sempre.

## Dados e integridade

- **Origem:** `origem: "agendamento" | "encaixe"`. Novos agendamentos gravam `"agendamento"`; registros antigos sem o
  campo continuam funcionando como agendamento. O encaixe é identificado **somente** pela origem — um agendamento
  legítimo às 00:00 continua sendo um agendamento normal.
- **Marcador de compatibilidade (decisão aprovada):** todo atendimento precisa de `horario_agendado` válido para o
  backup ser aceito pelas versões 11.3–11.7. O encaixe grava `horario_agendado: "00:00"` **exclusivamente como marcador
  técnico**; os horários reais ficam em `inicio_real` e `fim_real`, sem sobrescrever o marcador. Na 11.8 o encaixe não
  participa de verificação de conflitos, horários livres, ordenação de agendamentos nem contagem de compromissos, e as
  telas mostram o horário real (ou "horário não informado") — **nunca 00:00 como horário do serviço**. Restaurado numa
  versão anterior, o encaixe aparece como realizado às 00:00, sem perda de nenhum dado.
- Encaixe gravado numa **única transação** (cliente nova, atendimento, pagamentos informados e auditoria); pagamentos
  pelo módulo financeiro de sempre (`Fin.registrar`), com as regras de sempre (não ultrapassar o valor, datas válidas).
  **Nenhum recebimento é criado** se nenhum for informado.
- Permissões existentes: registrar/editar encaixe exige `agenda.gravar` (e `pagamentos.gravar` se houver pagamento,
  `clientes.gravar` se houver cliente nova); as abas exigem `agenda.ler`. Sessão ativa, auditoria e controle de versão
  (os horários reais entram na versão de edição) continuam valendo.
- Indicadores (Hoje, Painel, Financeiro analítico, visitas da cliente) não mudaram de regra: o encaixe é um atendimento
  "Realizado" na sua data, e seus pagamentos contam pela data do lançamento.

## Compatibilidade

- Backup da 11.8 com encaixe restaurado na **11.7.0** e na **11.3.0**: atendimentos e pagamentos idênticos (inclusive
  `origem`, `inicio_real`, `fim_real`, observações e ids) — testado.
- Backup de versão anterior (sem origem) restaurado na 11.8: registros intactos, lidos como agendamento — testado.
- Atualização 11.6.0 / 11.7.0 → 11.8.0 e retorno pela tela; backups de 10.1 a 11.7.0 — testados.

## Testes

| Arquivo | Cobre |
|---|---|
| `tests/unit/agenda_abas.test.js` | classificação nas abas, origem (00:00 legítimo × encaixe), horário exibido (nunca o marcador), ordem, filtros, campos opcionais do backup |
| `tests/e2e/agenda_atendimentos.test.js` | separação das abas; transição do mesmo registro; encaixe pela tela (marcador, horário real, só o pagamento informado, observações, sem agendamento fictício); encaixe não bloqueia horários; 00:00 legítimo; regras e edição com versão; pendências com decisão explícita; filtros; pagamentos/estornos; backup 11.8 → 11.7.0 e 11.3.0; backup antigo → 11.8 |

`tests/unit/valores.test.js`: a contagem exata de formulários de valor passa a incluir o do encaixe (mesma verificação).
`atualizacao` e `compat_versoes` incluem 11.6.0 e 11.7.0 como origem.
