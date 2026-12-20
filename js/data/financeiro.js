import { transacao, ler, agora, auditar, hoje, sessao, lerPorIndice, chaveSimples } from "./database.js";
import { exigir } from "./permissoes.js";
import { validarData, dataValida } from "./datas.js";
import { conferirVersao, erroConflito } from "./concorrencia.js";
import { agruparFinanceiro } from "./financeiro_analise.js";
export const FORMAS_DESP = ["Dinheiro", "Pix", "Débito", "Crédito", "Transferência", "Boleto", "Não informado"];
export const CATEGORIAS_DESP = ["Produtos e materiais", "Aluguel", "Água e energia", "Internet e telefone", "Manutenção", "Marketing", "Taxas e tarifas", "Equipamentos", "Outras despesas"];
export function statusPagamento(total, recebido, estorno, atual) {
  if (atual === "Cancelado" && recebido <= 0 && !estorno) return "Cancelado";
  if (recebido <= 0) return estorno ? "Estornado" : atual === "Não informado" ? "Não informado" : "Pendente";
  return total > 0 && recebido >= total ? "Pago" : "Parcial";
}
export async function recalcular(t, aid) { // dentro de uma transação que inclua atendimentos e pagamentos
  const a = await t.atendimentos.get(aid); const ps = await t.pagamentos.porIndice("atendimento_id", aid);
  const liq = ps.reduce((s, p) => s + (p.tipo === "recebimento" ? p.valor_centavos : -p.valor_centavos), 0);
  a.valor_recebido_centavos = Math.max(0, liq); a.status_pagamento = statusPagamento(a.valor_centavos, a.valor_recebido_centavos, ps.some((p) => p.tipo === "estorno"), a.status_pagamento);
  await t.atendimentos.salvar(a);
}
export async function registrar(t, aid, tipo, valor, forma, data, obs = "") {
  if (!["recebimento", "estorno"].includes(tipo)) throw new Error("Tipo de lançamento inválido.");
  if (!(valor > 0)) throw new Error("Informe um valor maior que zero.");
  const ed = validarData(data, "operacao", { nome: "data do lançamento" }); if (ed) throw new Error(ed); // 11.4: pagamento, estorno, receber saldo e recebido ao agendar
  const a = await t.atendimentos.get(aid); if (!a) throw new Error("Atendimento não encontrado.");
  const rec = a.valor_recebido_centavos || 0;
  if (tipo === "recebimento" && rec + valor > a.valor_centavos) throw new Error("O valor ultrapassa o que falta receber.");
  if (tipo === "estorno" && valor > rec) throw new Error("O estorno não pode ser maior que o valor recebido.");
  await t.pagamentos.adicionar({ atendimento_id: aid, tipo, valor_centavos: valor, forma_pagamento: forma, data, observacao: obs, criado_em: agora() });
  await recalcular(t, aid);
  await auditar(t, tipo === "estorno" ? "estorno" : "pagamento", "atendimento", aid, `${tipo === "estorno" ? "Estorno" : "Recebimento"} de ${(valor / 100).toFixed(2)} (${forma})`);
}
export async function registrarPagamento(aid, tipo, valor, forma, data, obs) {
  exigir("pagamentos.gravar");
  return transacao(["atendimentos", "pagamentos", "auditoria"], "readwrite", (t) => registrar(t, aid, tipo, valor, forma, data || hoje(), obs));
}
export async function receberSaldo(aid) {
  exigir("pagamentos.gravar");
  return transacao(["atendimentos", "pagamentos", "auditoria"], "readwrite", async (t) => { const a = await t.atendimentos.get(aid); const s = a.valor_centavos - (a.valor_recebido_centavos || 0); if (s > 0) await registrar(t, aid, "recebimento", s, a.forma_pagamento === "A combinar" ? "Outro" : a.forma_pagamento, hoje(), "Saldo recebido"); });
}
/** 11.4: corrige SOMENTE a data de um lançamento (recebimento ou estorno) cuja data gravada é inválida. Ação do
 *  administrador, com auditoria (valor anterior e novo). Valor, tipo, forma e atendimento nunca mudam. Lançamento com
 *  data válida é recusado: lançamentos financeiros válidos continuam sem edição. */
export async function corrigirDataLancamento(id, nova) {
  exigir("dados.gerir"); if (sessao.usuario?.perfil !== "admin") throw new Error("Só o administrador pode corrigir lançamentos.");
  const ef = validarData(nova, "operacao", { nome: "data do lançamento" }); if (ef) throw new Error(ef);
  return transacao(["pagamentos", "auditoria"], "readwrite", async (t) => {
    const p = await t.pagamentos.get(id); if (!p) throw new Error("Lançamento não encontrado.");
    if (dataValida(p.data)) throw new Error("Este lançamento já tem uma data válida: a correção só vale para datas inválidas.");
    await t.pagamentos.salvar({ ...p, data: nova });
    await auditar(t, "correcao", "pagamento", id, `Data inválida do ${p.tipo === "estorno" ? "estorno" : "recebimento"} de ${(p.valor_centavos / 100).toFixed(2)} (atendimento ${p.atendimento_id}) corrigida pelo administrador`, "data", p.data, nova);
  });
}
/** 11.18.0 (CMD-003): corrige a DATA de um RECEBIMENTO válido gravado com a data errada (ex.: a data do dia no lugar
 *  da data real do Pix). Só o administrador. Muda apenas `data` do lançamento: valor, tipo, forma, observação,
 *  atendimento e cliente ficam como estão. Os relatórios leem a data dos lançamentos, então passam a contar o
 *  recebimento no dia certo. Uma transação só (lançamento + auditoria com data anterior, data nova e motivo).
 *  - dataLida (obrigatória): a data que a tela mostrou; sem ela a chamada é recusada; se mudou em outra aba, nada é gravado (conflito de edição).
 *  - estornos não são corrigidos por aqui (fora do escopo inicial); recebimentos parciais sim, um por vez.
 *  - a nova data não pode ser futura nem deixar um estorno do mesmo atendimento antes do dinheiro que ele devolve. */
export const MOTIVO_MIN = 5, MOTIVO_MAX = 200;
export async function corrigirDataRecebimento(id, nova, { dataLida, motivo = "" } = {}) {
  exigir("dados.gerir"); if (sessao.usuario?.perfil !== "admin") throw new Error("Só o administrador pode corrigir lançamentos.");
  if (typeof dataLida !== "string" || !dataValida(dataLida)) throw new Error("Faltou a data que a tela mostrou (dataLida). Reabra o atendimento e tente de novo. Nada foi alterado.");
  const ef = validarData(nova, "operacao", { nome: "nova data do recebimento" }); if (ef) throw new Error(ef);
  if (nova > hoje()) throw new Error("A nova data do recebimento não pode ser depois de hoje.");
  const m = String(motivo || "").trim(); if (m.length < MOTIVO_MIN || m.length > MOTIVO_MAX) throw new Error(`Informe o motivo da correção (de ${MOTIVO_MIN} a ${MOTIVO_MAX} caracteres).`);
  return transacao(["pagamentos", "auditoria"], "readwrite", async (t) => {
    const p = await t.pagamentos.get(id); if (!p) throw erroConflito(true);
    if (p.data !== dataLida) throw erroConflito(false);
    if (p.tipo !== "recebimento") throw new Error("Só a data de recebimentos pode ser corrigida aqui. Estornos continuam sem correção.");
    if (!dataValida(p.data)) throw new Error("A data gravada é inválida: use a revisão de registros inválidos em Dados e backup.");
    if (p.data === nova) throw new Error("A nova data é igual à data gravada. Nada foi alterado.");
    const ps = (await t.pagamentos.porIndice("atendimento_id", p.atendimento_id)).map((x) => (x.id === id ? { ...x, data: nova } : x)).sort((a, b) => (a.data < b.data ? -1 : a.data > b.data ? 1 : a.id - b.id));
    let saldo = 0; for (const x of ps) { saldo += x.tipo === "recebimento" ? x.valor_centavos : -x.valor_centavos; if (saldo < 0) throw new Error("Com essa data, um estorno deste atendimento ficaria antes do recebimento que ele devolve. Nada foi alterado."); }
    await t.pagamentos.salvar({ ...p, data: nova }); // só a data muda
    await auditar(t, "correcao", "pagamento", id, `Data do recebimento de ${(p.valor_centavos / 100).toFixed(2)} (${p.forma_pagamento}, atendimento ${p.atendimento_id}) corrigida pelo administrador: ${p.data} → ${nova}. Motivo: ${m}`, "data", p.data, nova);
  });
}
export async function pagamentosDe(aid) { exigir("agenda.ler"); return (chaveSimples(aid) ? await lerPorIndice("pagamentos", "atendimento_id", aid) : await ler("pagamentos")).filter((p) => p.atendimento_id === aid) /* 11.4: índice atendimento_id */.sort((a, b) => a.id - b.id); }
// ---- despesas ----
export async function listarDespesas({ de, ate, categoria } = {}) { exigir("despesas.gravar"); return (await ler("despesas")).filter((d) => (!de || d.data >= de) && (!ate || d.data <= ate) && (!categoria || d.categoria === categoria)).sort((a, b) => b.data.localeCompare(a.data) || b.id - a.id); }
export async function salvarDespesa(d, { versaoLida = null } = {}) { // 11.5: versaoLida = versão que a tela de edição leu
  exigir("despesas.gravar");
  const desc = (d.descricao || "").trim();
  if (!desc || desc.length > 120) throw new Error("Informe uma descrição com até 120 caracteres.");
  if (!(d.valor_centavos > 0)) throw new Error("Informe um valor maior que zero.");
  { const ed = validarData(d.data, "operacao", { comFaixa: false }); if (ed) throw new Error(ed); } // 11.4: regra única (datas.js)
  if (!CATEGORIAS_DESP.includes(d.categoria)) throw new Error("Selecione uma categoria válida.");
  return transacao(["despesas", "auditoria"], "readwrite", async (t) => {
    const ant = d.id ? await t.despesas.get(d.id) : null;
    if (d.id) conferirVersao("despesas", ant, versaoLida); // 11.5 (B1)
    if (!ant || ant.data !== d.data) { const ef = validarData(d.data, "operacao"); if (ef) throw new Error(ef); } // faixa só quando a data é informada/alterada
    const reg = { descricao: desc, categoria: d.categoria, data: d.data, valor_centavos: d.valor_centavos, forma_pagamento: FORMAS_DESP.includes(d.forma_pagamento) ? d.forma_pagamento : "Não informado", observacoes: (d.observacoes || "").slice(0, 500) };
    if (d.id) { const a = ant; await t.despesas.salvar({ ...a, ...reg }); await auditar(t, "edicao", "despesa", d.id, `Despesa editada: ${desc}`); return d.id; }
    const id = await t.despesas.adicionar({ ...reg, criado_em: agora() }); await auditar(t, "criacao", "despesa", id, `Despesa criada: ${desc}`); return id;
  });
}
export async function excluirDespesa(id) { exigir("despesas.gravar"); return transacao(["despesas", "auditoria"], "readwrite", async (t) => { const d = await t.despesas.get(id); await t.despesas.apagar(id); await auditar(t, "exclusao", "despesa", id, `Despesa excluída: ${d?.descricao}`); }); }
// ---- métricas ----
export async function resumo(de, ate) {
  exigir("financeiro.ler");
  const [ats, ps, ds] = await Promise.all([ler("atendimentos"), ler("pagamentos"), ler("despesas")]);
  const pp = ps.filter((p) => p.data >= de && p.data <= ate);
  const recebido = pp.reduce((s, p) => s + (p.tipo === "recebimento" ? p.valor_centavos : -p.valor_centavos), 0);
  const porDia = {}, porForma = {};
  for (const p of pp) { const v = p.tipo === "recebimento" ? p.valor_centavos : -p.valor_centavos; porDia[p.data] = (porDia[p.data] || 0) + v; porForma[p.forma_pagamento] = (porForma[p.forma_pagamento] || 0) + v; }
  const periodo = ats.filter((a) => a.data >= de && a.data <= ate);
  const feitos = periodo.filter((a) => a.status_atendimento === "Realizado");
  const despesas = ds.filter((d) => d.data >= de && d.data <= ate).reduce((s, d) => s + d.valor_centavos, 0);
  const pend = ats.filter((a) => ["Realizado", "A classificar"].includes(a.status_atendimento) && ["Pendente", "Parcial"].includes(a.status_pagamento) && a.valor_centavos > (a.valor_recebido_centavos || 0));
  return { recebido, despesas, lucro: recebido - despesas, atendimentos: periodo.length, realizados: feitos.length, cancelados: periodo.filter((a) => a.status_atendimento === "Cancelado").length, faltas: periodo.filter((a) => a.status_atendimento === "Falta").length,
    ticket: feitos.length ? Math.round(feitos.reduce((s, a) => s + a.valor_centavos, 0) / feitos.length) : 0, pendentes: pend.length, aReceber: pend.reduce((s, a) => s + a.valor_centavos - (a.valor_recebido_centavos || 0), 0), porDia, porForma, pagamentos: pp };
}

/** 11.7.0: análise agregada sem criar ou alterar stores. A comparação usa a mesma leitura dos três conjuntos. */
export async function analise(de, ate, agrupamento = "dia", comparacao = null) {
  exigir("financeiro.ler");
  const [atendimentos, pagamentos, despesas] = await Promise.all([ler("atendimentos"), ler("pagamentos"), ler("despesas")]);
  const dados = { de, ate, agrupamento, atendimentos, pagamentos, despesas };
  const atual = agruparFinanceiro(dados);
  const anterior = comparacao && comparacao.de && comparacao.ate
    ? agruparFinanceiro({ ...dados, de: comparacao.de, ate: comparacao.ate })
    : null;
  return { ...atual, comparativo: anterior };
}
