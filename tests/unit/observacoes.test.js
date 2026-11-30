// 11.6.0: Ag.registrarObservacoes recusa, ANTES de abrir o banco, toda entrada inválida e quem não pode concluir
// atendimento; e o modal de texto multilinha não muda os modais de uma linha. (O caminho com IndexedDB — gravação,
// versão, situação, auditoria e sessão — é coberto em tests/e2e/observacoes_atendimento.test.js.)
import { test } from "node:test";
import assert from "node:assert/strict";
import * as D from "../../js/data/database.js";
import * as Ag from "../../js/data/agenda.js";

const tentar = async (...args) => { try { await Ag.registrarObservacoes(...args); return "gravou"; } catch (e) { return e.message; } };
const comPerfil = async (perfil, fn) => { const antes = D.sessao.usuario; D.sessao.usuario = perfil ? { id: 1, perfil } : null; try { return await fn(); } finally { D.sessao.usuario = antes; } };

test("registrarObservacoes: identificador, texto, limite de 2000 e versão lida são exigidos (nada chega ao banco)", async () => {
  await comPerfil("admin", async () => {
    for (const id of ["1", 0, -1, 1.5, NaN, null, undefined, {}]) assert.equal(await tentar(id, "x", { versaoLida: "v" }), "Atendimento inválido.", String(id));
    for (const texto of [5, null, undefined, {}, ["x"], true]) assert.equal(await tentar(1, texto, { versaoLida: "v" }), "Observações inválidas.", String(texto));
    assert.match(await tentar(1, "x".repeat(2001), { versaoLida: "v" }), /até 2000 caracteres\. Nada foi salvo/);
    for (const op of [undefined, {}, { versaoLida: null }, { versaoLida: "" }, { versaoLida: 7 }]) assert.match(await tentar(1, "x", op), /Abra o atendimento de novo/, JSON.stringify(op));
  });
  assert.equal(Ag.LIMITE_OBSERVACOES, 2000);
});
test("registrarObservacoes: mesma autorização de concluir — funcionário (agenda.andamento) e recepção passam da checagem; sem sessão ou perfil desconhecido, não", async () => {
  for (const perfil of [null, "inexistente"]) assert.equal(await comPerfil(perfil, () => tentar(1, "x", { versaoLida: "v" })), "Seu perfil não tem permissão para esta ação.", String(perfil));
  // com permissão, a recusa só vem depois (aqui: identificador inválido) — a permissão não bloqueou
  for (const perfil of ["admin", "recepcao", "funcionario"]) assert.equal(await comPerfil(perfil, () => tentar("x", "y", { versaoLida: "v" })), "Atendimento inválido.", perfil);
});
