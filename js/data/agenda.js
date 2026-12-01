import { transacao, ler, agora, auditar, hoje, obter as obterRegistro, lerPorIndice, chaveSimples } from "./database.js";
import { exigir, pode } from "./permissoes.js";
import { recalcular, registrar } from "./financeiro.js";
import { validarData } from "./datas.js";
import { conferirVersao } from "./concorrencia.js";
import { validar as validarCliente, gravarNaTransacao as gravarCliente } from "./clientes.js";
import { ehEncaixe, MARCADOR_ENCAIXE, chaveOrdem } from "./agenda_abas.js";
export const STATUS = ["Agendado", "Confirmado", "Em atendimento", "Realizado", "Cancelado", "Falta", "A classificar"];
export const FLUXO = { Agendado: "Confirmado", Confirmado: "Em atendimento", "Em atendimento": "Realizado" };
const LIBERA = ["Cancelado", "Falta"];
export const FORMAS = ["Pix", "Dinheiro", "Débito", "Crédito", "Transferência", "A combinar"];
export const min = (h) => { const [a, b] = h.split(":"); return +a * 60 + +b; };
export const hhmm = (m) => String(Math.floor(m / 60) % 24).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0");
export const fim = (a) => hhmm(min(a.horario_agendado) + (a.duracao_min || 60));
export function conflito(lista, data, inicio, dur, ignorar = null) {
  const i = min(inicio), f = i + (dur || 60);
  return lista.find((a) => a.id !== ignorar && !ehEncaixe(a) /* 11.8: encaixe não ocupa horário planejado */ && a.data === data && !LIBERA.includes(a.status_atendimento) && i < min(a.horario_agendado) + (a.duracao_min || 60) && min(a.horario_agendado) < f) || null;
}
export async function checarConflito(data, inicio, dur, ignorar) { return conflito(await ler("atendimentos"), data, inicio, dur, ignorar); }
/** Campos derivados que as telas usam (iguais para listar e obter). c = a cliente do atendimento (ou undefined). */
const derivar = (a, c) => ({ ...a, cliente_nome: c?.nome || "(cliente removida)", telefone: c?.telefone || "", fim: ehEncaixe(a) ? a.fim_real || "" : fim(a) /* 11.8: encaixe nunca usa o marcador */, saldo: Math.max(0, a.valor_centavos - (a.valor_recebido_centavos || 0)) });
/** 11.4: com período, lê só esse intervalo pelo índice "data" (que já existe). O mesmo filtro de antes é aplicado
 *  em seguida, então o resultado é idêntico ao da leitura completa. */
async function atendimentosDoPeriodo(de, ate) {
  if (!de && !ate) return ler("atendimentos");
  if ((de && typeof de !== "string") || (ate && typeof ate !== "string")) return ler("atendimentos");
  if (de && ate && de > ate) return [];
  return lerPorIndice("atendimentos", "data", de && ate ? IDBKeyRange.bound(de, ate) : de ? IDBKeyRange.lowerBound(de) : IDBKeyRange.upperBound(ate));
}
export async function listar({ de, ate, status } = {}) {
  exigir("agenda.ler");
  const [ats, cs] = await Promise.all([atendimentosDoPeriodo(de, ate), ler("clientes")]); const nomes = new Map(cs.map((c) => [c.id, c]));
  return ats.filter((a) => (!de || a.data >= de) && (!ate || a.data <= ate) && (!status || a.status_atendimento === status))
    .map((a) => derivar(a, nomes.get(a.cliente_id)))
    .sort((x, y) => chaveOrdem(x).localeCompare(chaveOrdem(y))); // 11.8: encaixe ordenado pelo início real
}
/** 11.4: busca direta pelo id (antes: listava todos para achar um). Mesmos campos derivados e mesma permissão. */
export async function obter(id) {
  exigir("agenda.ler"); if (!chaveSimples(id)) return null;
  const a = await obterRegistro("atendimentos", id); if (!a) return null;
  return derivar(a, chaveSimples(a.cliente_id) ? await obterRegistro("clientes", a.cliente_id) : undefined);
}
export async function livres(data, ini = "08:00", fimExp = "19:00") {
  const doDia = typeof data === "string" ? await lerPorIndice("atendimentos", "data", data) : await ler("atendimentos"); // 11.4: índice "data"
  const dia = doDia.filter((a) => a.data === data && !ehEncaixe(a) /* 11.8 */ && !LIBERA.includes(a.status_atendimento)).sort((a, b) => a.horario_agendado.localeCompare(b.horario_agendado));
  const r = []; let cur = min(ini); const f = min(fimExp);
  for (const a of dia) { const s = min(a.horario_agendado), e = s + (a.duracao_min || 60); if (s - cur >= 30) r.push([hhmm(cur), hhmm(s)]); cur = Math.max(cur, e); }
  if (f - cur >= 30) r.push([hhmm(cur), hhmm(f)]); return r;
}
export function validar(d, { clienteNova = false } = {}) {
  if (!d.cliente_id && !clienteNova) return "Selecione uma cliente cadastrada ou preencha o cadastro rápido.";
  const ed = validarData(d.data, "operacao", { comFaixa: false }); if (ed) return ed; // 11.4: regra única (datas.js); a faixa é conferida em salvar()
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(d.horario_agendado || "")) return "Informe um horário válido (00:00–23:59).";
  if ((d.servico || "").trim().length < 2) return "Informe o serviço.";
  if (!(d.valor_centavos >= 0)) return "Informe um valor válido.";
  if (!FORMAS.includes(d.forma_pagamento)) return "Selecione a forma de pagamento.";
  return null;
}
/** 11.5: versaoLida = versão que a tela de edição leu (B1). novaCliente = { nome, telefone } do cadastro rápido (B2):
 *  cliente e agendamento (e o recebido inicial) são gravados na MESMA transação: se o agendamento falhar (conflito de
 *  horário, data fora da faixa, erro de gravação), a cliente também não fica gravada. */
export async function salvar(d, recebidoInicial = 0, { versaoLida = null, novaCliente = null } = {}) {
  exigir("agenda.gravar");
  if (novaCliente) { if (d.id) throw new Error("Cadastro rápido de cliente só vale para um novo agendamento."); exigir("clientes.gravar"); const ec = validarCliente(novaCliente); if (ec) throw new Error(ec); }
  const erro = validar(d, { clienteNova: !!novaCliente }); if (erro) throw new Error(erro);
  const dur = d.duracao_min || 60;
  return transacao(["atendimentos", "pagamentos", "servicos", "clientes", "auditoria"], "readwrite", async (t) => {
    if (novaCliente) d = { ...d, cliente_id: await gravarCliente(t, novaCliente) }; // mesma regra de telefone duplicado de sempre
    const todos = await t.atendimentos.todos();
    const atual = d.id ? await t.atendimentos.get(d.id) : null;
    if (d.id) conferirVersao("atendimentos", atual, versaoLida); // 11.5 (B1)
    if (ehEncaixe(atual)) throw new Error("Este atendimento é um encaixe: não é remarcado. Use «Editar dados do atendimento». Nada foi salvo."); // 11.8
    if (!atual || atual.data !== d.data) { const ef = validarData(d.data, "operacao"); if (ef) throw new Error(ef); } // faixa só quando a data é informada/alterada
    const st = atual ? atual.status_atendimento : "Agendado";
    if (!LIBERA.includes(st)) { const c = conflito(todos, d.data, d.horario_agendado, dur, d.id);
      if (c) { const cl = await t.clientes.get(c.cliente_id); throw new Error(`Conflito de horário: ${cl?.nome || "outra cliente"} já ocupa ${c.horario_agendado}–${fim(c)}. Atendimentos podem encostar, mas não se sobrepor.`); } }
    const sv = (await t.servicos.todos()).find((s) => s.nome.toLowerCase() === d.servico.trim().toLowerCase());
    const reg = { cliente_id: d.cliente_id, data: d.data, horario_agendado: d.horario_agendado, duracao_min: dur, servico: d.servico.trim(), servico_id: sv?.id ?? null, valor_centavos: d.valor_centavos, forma_pagamento: d.forma_pagamento, atualizado_em: agora() }; // 11.6: observações NÃO vêm do formulário de agendamento (ver registrarObservacoes)
    if (atual) {
      if (reg.valor_centavos < (atual.valor_recebido_centavos || 0)) throw new Error("O valor não pode ser menor que o já recebido. Registre um estorno antes, se for o caso.");
      await t.atendimentos.salvar({ ...atual, ...reg }); await recalcular(t, atual.id); // 11.6: edição/remarcação preserva atual.observacoes
      await auditar(t, "edicao", "atendimento", atual.id, `Atendimento editado: ${reg.servico} em ${reg.data} ${reg.horario_agendado}`); return atual.id;
    }
    const id = await t.atendimentos.adicionar({ ...reg, observacoes: "", origem: "agendamento", status_atendimento: "Agendado", status_pagamento: "Pendente", valor_recebido_centavos: 0, criado_em: agora() });
    await auditar(t, "criacao", "atendimento", id, `Agendamento criado: ${reg.servico} em ${reg.data} às ${reg.horario_agendado}`);
    if (recebidoInicial > 0) await registrar(t, id, "recebimento", Math.min(recebidoInicial, reg.valor_centavos), reg.forma_pagamento === "A combinar" ? "Outro" : reg.forma_pagamento, hoje(), "Registrado ao agendar");
    return id;
  });
}
// ---------- 11.8 — encaixe: atendimento sem agendamento, registrado já concluído ----------
const HORA = /^([01]\d|2[0-3]):[0-5]\d$/;
export const FORMAS_RECEBIMENTO = ["Pix", "Dinheiro", "Débito", "Crédito", "Transferência", "Outro"];
/** Validação comum (criar e editar). Horários reais são opcionais; se os dois vierem, o término é depois do início. A data
 *  é a do serviço (já aconteceu): não pode ser futura. */
function validarEncaixe(d, { clienteNova = false } = {}) {
  if (!d.cliente_id && !clienteNova) return "Selecione uma cliente cadastrada ou cadastre uma nova.";
  const ed = validarData(d.data, "operacao", { comFaixa: false }); if (ed) return ed;
  if (d.data > hoje()) return "O encaixe registra um serviço que já aconteceu: a data não pode ser futura.";
  if ((d.servico || "").trim().length < 2) return "Informe o serviço realizado.";
  if (!(Number.isInteger(d.valor_centavos) && d.valor_centavos >= 0)) return "Informe um valor válido.";
  for (const k of ["inicio_real", "fim_real"]) if (d[k] && !HORA.test(d[k])) return "Informe horários válidos (00:00–23:59).";
  if (d.fim_real && !d.inicio_real) return "Informe o horário de início junto com o de término.";
  if (d.inicio_real && d.fim_real && d.fim_real <= d.inicio_real) return "O término precisa ser depois do início.";
  return null;
}
const duracaoReal = (i, f) => (i && f ? min(f) - min(i) : null);
/** Registra um ENCAIXE já concluído numa única transação: cliente nova (se houver), o atendimento — que já nasce
 *  "Realizado", origem "encaixe", horario_agendado = marcador técnico, horários reais em inicio_real/fim_real — e SOMENTE
 *  os pagamentos informados (pelo módulo financeiro, com as regras de sempre). Nenhum agendamento é criado; nenhum
 *  recebimento é inventado. pagamentos: [{ valor_centavos, forma, data }]. Devolve o id. */
export async function registrarEncaixe(d, { novaCliente = null, pagamentos = [] } = {}) {
  exigir("agenda.gravar");
  if (!Array.isArray(pagamentos)) throw new Error("Pagamentos inválidos.");
  if (pagamentos.length) exigir("pagamentos.gravar");
  if (novaCliente) { exigir("clientes.gravar"); const ec = validarCliente(novaCliente); if (ec) throw new Error(ec); }
  const erro = validarEncaixe(d, { clienteNova: !!novaCliente }); if (erro) throw new Error(erro);
  for (const p of pagamentos) {
    if (!p || !(Number.isInteger(p.valor_centavos) && p.valor_centavos > 0)) throw new Error("Cada pagamento precisa de um valor maior que zero.");
    if (!FORMAS_RECEBIMENTO.includes(p.forma)) throw new Error("Selecione a forma de cada pagamento.");
    if (p.data && p.data > hoje()) throw new Error("O encaixe registra só pagamentos já recebidos: a data do recebimento não pode ser futura.");
  }
  if (pagamentos.reduce((s, p) => s + p.valor_centavos, 0) > d.valor_centavos) throw new Error("Os pagamentos somam mais que o valor do serviço.");
  return transacao(["atendimentos", "pagamentos", "servicos", "clientes", "auditoria"], "readwrite", async (t) => {
    const ef = validarData(d.data, "operacao"); if (ef) throw new Error(ef);
    const cliente_id = novaCliente ? await gravarCliente(t, novaCliente) : d.cliente_id;
    if (!novaCliente && !(await t.clientes.get(cliente_id))) throw new Error("Cliente não encontrada.");
    const sv = (await t.servicos.todos()).find((s) => s.nome.toLowerCase() === d.servico.trim().toLowerCase());
    const inicio_real = d.inicio_real || null, fim_real = d.fim_real || null, primeira = pagamentos[0];
    const formaRegistro = primeira ? (FORMAS.includes(primeira.forma) ? primeira.forma : "A combinar") : "A combinar";
    const id = await t.atendimentos.adicionar({ cliente_id, data: d.data, horario_agendado: MARCADOR_ENCAIXE, duracao_min: duracaoReal(inicio_real, fim_real) || sv?.duracao_min || 60,
      servico: d.servico.trim(), servico_id: sv?.id ?? null, valor_centavos: d.valor_centavos, forma_pagamento: formaRegistro, observacoes: "", origem: "encaixe", inicio_real, fim_real,
      status_atendimento: "Realizado", status_pagamento: "Pendente", valor_recebido_centavos: 0, criado_em: agora(), atualizado_em: agora() });
    await auditar(t, "criacao", "atendimento", id, `Atendimento registrado (encaixe, já concluído): ${d.servico.trim()} em ${d.data}${inicio_real ? ` ${inicio_real}${fim_real ? "–" + fim_real : ""}` : ""}`);
    for (const p of pagamentos) await registrar(t, id, "recebimento", p.valor_centavos, p.forma, p.data || d.data, "Registrado com o encaixe");
    await recalcular(t, id);
    return id;
  });
}
/** Edita os dados de um ENCAIXE (cliente, serviço, valor, data e horários reais), com a versão lida conferida na
 *  transação. Não mexe em situação, origem, marcador, observações nem pagamentos (pagamentos: tela de pagamento). */
export async function editarEncaixe(d, { versaoLida = null } = {}) {
  exigir("agenda.gravar");
  const erro = validarEncaixe(d); if (erro) throw new Error(erro);
  return transacao(["atendimentos", "pagamentos", "servicos", "clientes", "auditoria"], "readwrite", async (t) => {
    const atual = await t.atendimentos.get(d.id); conferirVersao("atendimentos", atual, versaoLida);
    if (!atual) throw new Error("Atendimento não encontrado.");
    if (!ehEncaixe(atual)) throw new Error("Este atendimento veio de um agendamento: use «Editar / remarcar». Nada foi salvo.");
    if (atual.data !== d.data) { const ef = validarData(d.data, "operacao"); if (ef) throw new Error(ef); }
    if (!(await t.clientes.get(d.cliente_id))) throw new Error("Cliente não encontrada.");
    if (d.valor_centavos < (atual.valor_recebido_centavos || 0)) throw new Error("O valor não pode ser menor que o já recebido. Registre um estorno antes, se for o caso.");
    const sv = (await t.servicos.todos()).find((s) => s.nome.toLowerCase() === d.servico.trim().toLowerCase());
    const inicio_real = d.inicio_real || null, fim_real = d.fim_real || null;
    await t.atendimentos.salvar({ ...atual, cliente_id: d.cliente_id, data: d.data, servico: d.servico.trim(), servico_id: sv?.id ?? null, valor_centavos: d.valor_centavos,
      inicio_real, fim_real, duracao_min: duracaoReal(inicio_real, fim_real) || atual.duracao_min || 60, atualizado_em: agora() });
    await recalcular(t, atual.id);
    await auditar(t, "edicao", "atendimento", atual.id, `Encaixe editado: ${d.servico.trim()} em ${d.data}`);
    return atual.id;
  });
}
/** 11.6 — observações do atendimento REALIZADO (registradas depois de Concluir). Grava SOMENTE "observacoes" numa
 *  transação, com auditoria na mesma transação. Mesma autorização de concluir (agenda.gravar ou agenda.andamento; sem
 *  permissão nova). versaoLida (obrigatória) = versão do registro devolvido por mudarStatus(); se o atendimento mudou
 *  depois (outra aba), CONFLITO_EDICAO e nada é gravado. Texto idêntico ao gravado: nada muda e não há auditoria. */
export const LIMITE_OBSERVACOES = 2000;
export async function registrarObservacoes(id, texto, { versaoLida } = {}) {
  if (!pode("agenda.gravar") && !pode("agenda.andamento")) throw new Error("Seu perfil não tem permissão para esta ação.");
  if (!Number.isInteger(id) || id <= 0) throw new Error("Atendimento inválido.");
  if (typeof texto !== "string") throw new Error("Observações inválidas.");
  if (texto.length > LIMITE_OBSERVACOES) throw new Error(`As observações podem ter até ${LIMITE_OBSERVACOES} caracteres. Nada foi salvo.`);
  if (typeof versaoLida !== "string" || !versaoLida) throw new Error("Abra o atendimento de novo para registrar as observações. Nada foi salvo.");
  return transacao(["atendimentos", "auditoria"], "readwrite", async (t) => {
    const a = await t.atendimentos.get(id); if (!a) throw new Error("Atendimento não encontrado.");
    conferirVersao("atendimentos", a, versaoLida); // alterado em outra aba? nada é gravado
    if (a.status_atendimento !== "Realizado") throw new Error("Observações só podem ser registradas em atendimento realizado. Nada foi salvo.");
    const anterior = typeof a.observacoes === "string" ? a.observacoes : "";
    if (anterior === texto) return id; // sem mudança: sem gravação nem auditoria
    await t.atendimentos.salvar({ ...a, observacoes: texto });
    await auditar(t, "edicao", "atendimento", id, "Observações do atendimento registradas", "observacoes", anterior, texto);
    return id;
  });
}
export async function mudarStatus(id, novo) {
  if (!pode("agenda.gravar") && !pode("agenda.andamento")) throw new Error("Seu perfil não tem permissão para esta ação.");
  if (!STATUS.includes(novo)) throw new Error("Situação inválida.");
  return transacao(["atendimentos", "pagamentos", "auditoria"], "readwrite", async (t) => {
    const a = await t.atendimentos.get(id); if (!a || a.status_atendimento === novo) return a;
    if (!pode("agenda.gravar") && !["Em atendimento", "Realizado"].includes(novo)) throw new Error("Seu perfil só pode atualizar o andamento (iniciar/concluir).");
    if (!LIBERA.includes(novo) && LIBERA.includes(a.status_atendimento)) { const c = conflito(await t.atendimentos.todos(), a.data, a.horario_agendado, a.duracao_min, a.id); if (c) throw new Error("Este horário já foi ocupado por outro atendimento; remarque antes de reativar."); }
    const ant = a.status_atendimento; a.status_atendimento = novo; a.atualizado_em = agora();
    if (novo === "Cancelado" && (a.valor_recebido_centavos || 0) <= 0) a.status_pagamento = "Cancelado";
    await t.atendimentos.salvar(a); await recalcular(t, id);
    await auditar(t, "status", "atendimento", id, `Situação: ${ant} → ${novo}`, "status_atendimento", ant, novo);
    return a;
  });
}
