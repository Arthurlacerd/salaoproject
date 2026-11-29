// Validação dos registros (a mesma usada na gravação pela interface e na restauração de backup).
import { test } from "node:test";
import assert from "node:assert/strict";
import { validarReceita, validarDespesa, validarOrcamento, validarMeta, validarCategoria, validarConfig, validarRelacoes, normalizarTexto, chaveNome, exigirValido, ErroValidacao } from "../../js/nucleo/validacao.js";
import { dadosValidos } from "./_dados.js";

test("o conjunto sintético é válido registro a registro e nas relações", () => {
  const d = dadosValidos();
  assert.deepEqual(d.receitas.flatMap(validarReceita), []);
  assert.deepEqual(d.despesas.flatMap(validarDespesa), []);
  assert.deepEqual(d.orcamentos.flatMap(validarOrcamento), []);
  assert.deepEqual(d.metas.flatMap(validarMeta), []);
  assert.deepEqual(d.categorias.flatMap(validarCategoria), []);
  assert.deepEqual(d.configuracoes.flatMap(validarConfig), []);
  assert.deepEqual(validarRelacoes(d), []);
});

test("orçamento: limite zero é permitido, negativo e fracionado não; período inválido recusado", () => {
  const o = dadosValidos().orcamentos[0];
  assert.deepEqual(validarOrcamento({ ...o, limite: 0 }), []);
  assert.ok(validarOrcamento({ ...o, limite: -1 }).length);
  assert.ok(validarOrcamento({ ...o, limite: 290.5 }).length);
  assert.ok(validarOrcamento({ ...o, mes: 13 }).length);
  assert.ok(validarOrcamento({ ...o, ano: 1969 }).length);
});

test("meta: data objetivo antes do início, status e categoria fora da lista", () => {
  const m = dadosValidos().metas[0];
  assert.match(validarMeta({ ...m, dataObjetivo: "2025-01-01" }).join(), /anterior/);
  assert.ok(validarMeta({ ...m, status: "talvez" }).length);
  assert.ok(validarMeta({ ...m, categoria: "carro" }).length);
  assert.deepEqual(validarMeta({ ...m, dataObjetivo: null }), []);
});

test("configurações: moeda, dia de início, alerta, saldo inicial (pode ser negativo) e lembrete", () => {
  assert.deepEqual(validarConfig({ chave: "saldoInicial", valor: -150000 }), []);
  for (const c of [{ chave: "moeda", valor: "BTC" }, { chave: "diaInicioMes", valor: 29 }, { chave: "diaInicioMes", valor: 0 }, { chave: "percentualAlerta", valor: 0 }, { chave: "saldoInicial", valor: 1.5 }, { chave: "lembreteBackupDias", valor: -1 }]) {
    assert.ok(validarConfig(c).length, JSON.stringify(c));
  }
});

test("textos: caracteres de controle removidos, quebras de linha só em observação, nomes comparados sem acento", () => {
  assert.equal(normalizarTexto("  Posto\u0000 Shell \n"), "Posto Shell");
  assert.equal(normalizarTexto("linha 1\r\nlinha 2", { multilinha: true }), "linha 1\nlinha 2");
  assert.equal(chaveNome(" Alimentação  Fora "), "alimentacao fora");
  const d = dadosValidos().despesas[0];
  assert.match(validarDespesa({ ...d, descricao: "a\nb" }).join(), /não permitidos/);
  assert.match(validarDespesa({ ...d, descricao: "x".repeat(81) }).join(), /mais de 80/);
  assert.match(validarDespesa({ ...d, descricao: " Posto" }).join(), /espaços/);
});

test("exigirValido lança ErroValidacao com a lista de problemas", () => {
  const d = { ...dadosValidos().despesas[0], valor: 0.5 };
  assert.throws(() => exigirValido("despesas", d, "Despesa"), (e) => e instanceof ErroValidacao && e.problemas.length === 1 && /valor/.test(e.message));
});
