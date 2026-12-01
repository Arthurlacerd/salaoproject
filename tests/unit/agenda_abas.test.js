// 11.8.0: regras puras das abas Agendamentos × Atendimentos, da origem (agendamento | encaixe) e do horário exibido.
import { test } from "node:test";
import assert from "node:assert/strict";
import { classificar, naAbaAgendamentos, naAbaAtendimentos, ehEncaixe, origemDe, horarioTexto, chaveOrdem, filtrarAtendimentos, MARCADOR_ENCAIXE } from "../../js/data/agenda_abas.js";
import { tabelasValidas, analisar } from "./_fixtures.js";

const HOJE = "2026-12-01";
const at = (o) => ({ id: 1, cliente_id: 1, data: HOJE, horario_agendado: "10:00", servico: "Corte", valor_centavos: 5000, valor_recebido_centavos: 0, status_atendimento: "Agendado", status_pagamento: "Pendente", ...o });

test("classificação: futuros e de hoje aguardando/confirmados são compromissos; passados são pendência (nunca realizados sozinhos)", () => {
  assert.equal(classificar(at({ status_atendimento: "Agendado" }), HOJE), "compromisso");
  assert.equal(classificar(at({ status_atendimento: "Confirmado", data: "2026-12-15" }), HOJE), "compromisso");
  assert.equal(classificar(at({ status_atendimento: "Agendado", data: "2026-11-30" }), HOJE), "pendencia");
  assert.equal(classificar(at({ status_atendimento: "Confirmado", data: "2025-01-01" }), HOJE), "pendencia");
  assert.equal(classificar(at({ status_atendimento: "A classificar", data: "2027-01-01" }), HOJE), "pendencia", "situação antiga sempre pede decisão");
  assert.equal(classificar(at({ status_atendimento: "Inventada" }), HOJE), "pendencia", "desconhecida nunca some");
});
test("classificação: em atendimento e realizado vão para Atendimentos; cancelado e falta ficam no histórico de agendamentos", () => {
  assert.equal(classificar(at({ status_atendimento: "Em atendimento", data: "2026-11-20" }), HOJE), "andamento");
  assert.equal(classificar(at({ status_atendimento: "Realizado" }), HOJE), "realizado");
  assert.equal(classificar(at({ status_atendimento: "Cancelado" }), HOJE), "cancelado");
  assert.equal(classificar(at({ status_atendimento: "Falta" }), HOJE), "falta");
  for (const st of ["Agendado", "Confirmado", "A classificar", "Cancelado", "Falta"]) { assert.equal(naAbaAgendamentos(at({ status_atendimento: st }), HOJE), true, st); assert.equal(naAbaAtendimentos(at({ status_atendimento: st }), HOJE), false, st); }
  for (const st of ["Em atendimento", "Realizado"]) { assert.equal(naAbaAtendimentos(at({ status_atendimento: st }), HOJE), true, st); assert.equal(naAbaAgendamentos(at({ status_atendimento: st }), HOJE), false, st); }
});
test("origem: encaixe só pela origem; sem o campo = agendamento; agendamento às 00:00 continua agendamento", () => {
  assert.equal(origemDe(at({})), "agendamento", "registro antigo sem origem");
  assert.equal(origemDe(at({ origem: "agendamento" })), "agendamento");
  assert.equal(ehEncaixe(at({ origem: "encaixe", horario_agendado: MARCADOR_ENCAIXE })), true);
  const meiaNoite = at({ horario_agendado: "00:00", status_atendimento: "Confirmado", data: "2026-12-02" });
  assert.equal(ehEncaixe(meiaNoite), false); assert.equal(classificar(meiaNoite, HOJE), "compromisso"); assert.equal(horarioTexto(meiaNoite, "01:00"), "00:00–01:00");
  assert.equal(MARCADOR_ENCAIXE, "00:00");
});
test("horário exibido: encaixe mostra o horário real e nunca o marcador 00:00", () => {
  const e = (o) => at({ origem: "encaixe", horario_agendado: "00:00", status_atendimento: "Realizado", ...o });
  assert.equal(horarioTexto(e({ inicio_real: "14:10", fim_real: "15:05" }), "01:00"), "14:10–15:05");
  assert.equal(horarioTexto(e({ inicio_real: "14:10", fim_real: null })), "14:10");
  assert.equal(horarioTexto(e({ inicio_real: null, fim_real: null }), "01:00"), "horário não informado");
  assert.ok(!horarioTexto(e({}), "01:00").includes("00:00"));
  assert.equal(horarioTexto(at({}), "11:00"), "10:00–11:00");
});
test("ordem: agendamento pelo horário planejado; encaixe pelo início real (sem horário: fim do dia), nunca pelo marcador", () => {
  const l = [at({ id: 1, horario_agendado: "10:00" }), at({ id: 2, origem: "encaixe", horario_agendado: "00:00", inicio_real: "09:00" }), at({ id: 3, origem: "encaixe", horario_agendado: "00:00", inicio_real: null }), at({ id: 4, horario_agendado: "08:00" })];
  assert.deepEqual(l.sort((x, y) => chaveOrdem(x).localeCompare(chaveOrdem(y))).map((a) => a.id), [4, 2, 1, 3]);
});
test("filtros da aba Atendimentos: situação, período, cliente, serviço (sem acento), origem e pagamento; em andamento antigo nunca some", () => {
  const l = [at({ id: 1, status_atendimento: "Realizado", data: "2026-11-25", servico: "Escova Progressiva", status_pagamento: "Pago" }),
    at({ id: 2, status_atendimento: "Realizado", data: "2026-10-01", origem: "encaixe", horario_agendado: "00:00", inicio_real: "09:00", cliente_id: 2, status_pagamento: "Parcial" }),
    at({ id: 3, status_atendimento: "Em atendimento", data: "2026-09-01" }), at({ id: 4, status_atendimento: "Agendado" }), at({ id: 5, status_atendimento: "Cancelado" })];
  const ids = (f) => filtrarAtendimentos(l, { hoje: HOJE, ...f }).map((a) => a.id);
  assert.deepEqual(ids({}), [1, 2, 3], "agendados e cancelados nunca aparecem em Atendimentos; mais recentes primeiro");
  assert.deepEqual(ids({ situacao: "andamento" }), [3]); assert.deepEqual(ids({ situacao: "realizados" }), [1, 2]);
  assert.deepEqual(ids({ de: "2026-11-01", ate: "2026-11-30" }), [1, 3], "período vale para realizados; em andamento aparece sempre");
  assert.deepEqual(ids({ cliente: 2 }), [2]); assert.deepEqual(ids({ servico: "escova progressiva" }), [1]); assert.deepEqual(ids({ servico: "ÉSCOVA" }), [1]);
  assert.deepEqual(ids({ origem: "encaixe" }), [2]); assert.deepEqual(ids({ origem: "agendamento" }), [1, 3]); assert.deepEqual(ids({ pagamento: "Parcial" }), [2]);
});
test("backup: origem/inicio_real/fim_real são opcionais validados; registro antigo sem eles continua válido; valor inválido é recusado", async () => {
  const base = tabelasValidas();
  assert.equal((await analisar(base)).ok, true, "backup antigo (sem os campos novos)");
  const comEncaixe = tabelasValidas(); comEncaixe.atendimentos.push({ ...comEncaixe.atendimentos[0], id: 2, origem: "encaixe", horario_agendado: "00:00", inicio_real: "14:00", fim_real: null, status_atendimento: "Realizado" });
  assert.equal((await analisar(comEncaixe)).ok, true, "encaixe com marcador e horários reais");
  for (const [k, v] of [["origem", "outra"], ["inicio_real", "25:00"], ["fim_real", "x"]]) {
    const t = tabelasValidas(); t.atendimentos[0][k] = v; assert.equal((await analisar(t)).ok, false, `${k}=${v}`);
  }
});
