// 11.8.0 — Agendamentos × Atendimentos. Funções PURAS (sem banco), fonte única das regras de origem, classificação e
// filtros das duas abas. Um registro de atendimento é um só (mesmo id e histórico); a aba em que aparece depende só da
// situação, da data e da origem.
//
// Origem: campo "origem" — "agendamento" | "encaixe". Registro antigo SEM o campo = agendamento. O encaixe é identificado
// SÓ pela origem (nunca pelo horário): um agendamento legítimo às 00:00 continua sendo agendamento.
// Encaixe: atendimento sem agendamento, registrado já concluído. Por compatibilidade com o formato de backup (todo
// atendimento precisa de "horario_agendado" válido nas versões 11.3–11.7), ele grava horario_agendado = MARCADOR_ENCAIXE
// apenas como marcador técnico; os horários reais ficam em "inicio_real" e "fim_real". O marcador nunca é exibido nem usado
// em conflito, horários livres, ordenação de agendamentos ou contagem de compromissos.

export const ORIGENS = ["agendamento", "encaixe"];
export const MARCADOR_ENCAIXE = "00:00";
export const ehEncaixe = (a) => !!a && a.origem === "encaixe";
export const origemDe = (a) => (ehEncaixe(a) ? "encaixe" : "agendamento");

export const COMPROMISSO = ["Agendado", "Confirmado"]; // ainda vai acontecer
export const SEM_CLASSIFICACAO = "A classificar"; // situação antiga, sempre pendente de decisão
export const ENCERRADO_SEM_ATENDIMENTO = ["Cancelado", "Falta"];

/** Em que lugar o registro aparece:
 *  "compromisso" (Agendamentos: hoje ou futuro, aguardando ou confirmado) · "pendencia" (Agendamentos: data passada ainda
 *  aguardando/confirmada, ou "A classificar" — nunca vira realizado sozinho) · "cancelado" / "falta" (histórico de
 *  agendamentos) · "andamento" (Atendimentos: em atendimento) · "realizado" (Atendimentos: histórico). */
export function classificar(a, hoje) {
  const st = a && a.status_atendimento;
  if (st === "Realizado") return "realizado";
  if (st === "Em atendimento") return "andamento";
  if (st === "Cancelado") return "cancelado";
  if (st === "Falta") return "falta";
  if (st === SEM_CLASSIFICACAO) return "pendencia";
  if (COMPROMISSO.includes(st)) return ehEncaixe(a) ? "pendencia" /* não deveria existir: nunca some, pede decisão */ : (a.data < hoje ? "pendencia" : "compromisso");
  return "pendencia"; // situação desconhecida: nunca some — aparece para decisão
}
export const naAbaAgendamentos = (a, hoje) => ["compromisso", "pendencia", "cancelado", "falta"].includes(classificar(a, hoje));
export const naAbaAtendimentos = (a, hoje) => ["andamento", "realizado"].includes(classificar(a, hoje));

/** Horário para mostrar: agendamento → planejado (início–fim); encaixe → real, quando informado (nunca o marcador). */
export function horarioTexto(a, fimPlanejado = "") {
  if (!ehEncaixe(a)) return fimPlanejado ? `${a.horario_agendado}–${fimPlanejado}` : String(a.horario_agendado || "");
  if (a.inicio_real) return a.fim_real ? `${a.inicio_real}–${a.fim_real}` : a.inicio_real;
  return "horário não informado";
}
/** Chave de ordem cronológica: agendamento pelo horário planejado; encaixe pelo início real (sem horário: fim do dia). */
export const chaveOrdem = (a) => a.data + " " + (ehEncaixe(a) ? (a.inicio_real || "99:99") : a.horario_agendado);

/** Filtros da aba Atendimentos (todos opcionais). situacao: "andamento" | "realizados" | "" · de/ate: AAAA-MM-DD ·
 *  cliente: id · servico: texto (sem acento/maiúsculas) · origem: "agendamento" | "encaixe" · pagamento: status_pagamento. */
export function filtrarAtendimentos(lista, { hoje, situacao = "", de = "", ate = "", cliente = 0, servico = "", origem = "", pagamento = "" } = {}) {
  const norm = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  const ns = norm(servico).trim();
  return lista.filter((a) => {
    const c = classificar(a, hoje);
    if (!["andamento", "realizado"].includes(c)) return false;
    if (situacao === "andamento" && c !== "andamento") return false;
    if (situacao === "realizados" && c !== "realizado") return false;
    if (c === "realizado" && ((de && a.data < de) || (ate && a.data > ate))) return false; // em andamento aparece sempre
    if (cliente && a.cliente_id !== cliente) return false;
    if (ns && !norm(a.servico).includes(ns)) return false;
    if (origem && origemDe(a) !== origem) return false;
    if (pagamento && a.status_pagamento !== pagamento) return false;
    return true;
  }).sort((x, y) => chaveOrdem(y).localeCompare(chaveOrdem(x))); // mais recentes primeiro
}
