// 11.5 (B1): a versão de edição é o JSON canônico SÓ dos campos que a tela grava. Pagamento, situação e campos
// derivados não mudam a versão; qualquer campo editável muda; ausente e null contam igual; a ordem não importa.
import { test } from "node:test";
import assert from "node:assert/strict";
import { versaoDoRegistro, conferirVersao, CAMPOS_EDICAO, MSG_CONFLITO } from "../../js/data/concorrencia.js";

const at = { id: 7, cliente_id: 1, data: "2026-11-20", horario_agendado: "10:00", duracao_min: 60, servico: "Corte", servico_id: 3, valor_centavos: 9000, forma_pagamento: "Pix", observacoes: "" };
test("B1: pagamento, situação e campos derivados não mudam a versão do atendimento", () => {
  const v = versaoDoRegistro("atendimentos", at);
  assert.equal(versaoDoRegistro("atendimentos", { ...at, valor_recebido_centavos: 5000, status_pagamento: "Parcial", status_atendimento: "Realizado", atualizado_em: "x", cliente_nome: "Maria", fim: "11:00", saldo: 4000 }), v);
  assert.equal(versaoDoRegistro("atendimentos", Object.fromEntries(Object.entries(at).reverse())), v, "ordem das chaves não importa");
});
test("B1: cada campo editável muda a versão (das 4 entidades)", () => {
  const base = { clientes: { nome: "A", telefone: "1", data_nascimento: null, observacoes: "", preferencias: "" }, atendimentos: at,
    despesas: { descricao: "D", categoria: "Aluguel", data: "2026-11-01", valor_centavos: 100, forma_pagamento: "Pix", observacoes: "" },
    servicos: { nome: "S", categoria: "Cabelo", descricao: "", duracao_min: 60, preco_centavos: 100, ativo: 1 } };
  for (const [store, campos] of Object.entries(CAMPOS_EDICAO)) for (const k of campos) {
    assert.notEqual(versaoDoRegistro(store, { ...base[store], [k]: "mudou" }), versaoDoRegistro(store, base[store]), `${store}.${k}`);
  }
});
test("B1: ausente e null contam igual; conferirVersao recusa versão diferente e registro excluído, e não confere sem versão lida", () => {
  assert.equal(versaoDoRegistro("clientes", { nome: "A", telefone: "1" }), versaoDoRegistro("clientes", { nome: "A", telefone: "1", data_nascimento: null, observacoes: null, preferencias: null }));
  const c = { nome: "A", telefone: "1" }, v = versaoDoRegistro("clientes", c);
  assert.doesNotThrow(() => conferirVersao("clientes", c, v));
  assert.doesNotThrow(() => conferirVersao("clientes", { ...c, nome: "B" }, null));
  assert.throws(() => conferirVersao("clientes", { ...c, nome: "B" }, v), (e) => e.codigo === "CONFLITO_EDICAO" && e.message === MSG_CONFLITO);
  assert.throws(() => conferirVersao("clientes", undefined, v), (e) => e.codigo === "CONFLITO_EDICAO" && /excluído/.test(e.message));
});
