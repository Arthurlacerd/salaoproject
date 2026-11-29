// Migrações: numeradas, coerentes com js/versao.js, não destrutivas, idempotentes e com conversão de backup.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { MIGRACOES, versaoNativa, versaoLogica } from "../../js/data/migracoes.js";
import { CATEGORIAS_PADRAO, CONFIG_PADRAO } from "../../js/data/padroes.js";
import { LOJAS } from "../../js/data/database.js";

const versao = (() => { const g = {}; vm.runInNewContext(readFileSync(new URL("../../js/versao.js", import.meta.url), "utf8"), { globalThis: g }); return g.FINANCEIRO_VERSAO; })();

test("numeradas 1..N, sem buracos; banco/schema de versao.js conferem", () => {
  assert.deepEqual(MIGRACOES.map((m) => m.versao), MIGRACOES.map((_, i) => i + 1));
  assert.equal(versao.banco, versaoNativa());
  assert.equal(versao.schema, versaoLogica());
  for (const m of MIGRACOES) {
    assert.equal(typeof m.descricao, "string");
    assert.equal(typeof m.backup, "function", `migração ${m.versao} precisa saber converter backups antigos`);
  }
});

test("migração 1 cria todas as lojas e índices (e nada é apagado)", () => {
  const criadas = {}, apagadas = [];
  const loja = (nome) => ({ createIndex: (i, k, o) => { criadas[nome].push([i, JSON.stringify(k), !!(o && o.unique)]); } });
  const db = { createObjectStore: (n) => { criadas[n] = []; return loja(n); }, deleteObjectStore: (n) => apagadas.push(n) };
  MIGRACOES[0].estrutura(db, { objectStore: loja });
  assert.deepEqual(Object.keys(criadas).sort(), [...LOJAS].sort());
  assert.deepEqual(apagadas, []);
  assert.deepEqual(criadas.orcamentos.find((i) => i[0] === "mesCategoria"), ["mesCategoria", '["ano","mes","categoriaId"]', true], "um limite por categoria por mês");
  for (const l of ["receitas", "despesas"]) assert.ok(criadas[l].some((i) => i[0] === "data") && criadas[l].some((i) => i[0] === "categoriaId"));
});

test("dados da migração 1 são idempotentes: rodar duas vezes não duplica categorias nem muda configurações", async () => {
  const tabelas = { categorias: new Map(), configuracoes: new Map() };
  let seq = 0;
  const t = {
    categorias: { contar: async () => tabelas.categorias.size, adicionar: async (v) => { const id = ++seq; tabelas.categorias.set(id, { ...v, id }); return id; } },
    configuracoes: { obter: async (k) => tabelas.configuracoes.get(k), salvar: async (v) => { tabelas.configuracoes.set(v.chave, v); } },
  };
  await MIGRACOES[0].dados(t, { agora: "2026-11-29T12:00:00.000Z" });
  tabelas.configuracoes.set("moeda", { chave: "moeda", valor: "EUR" }); // o usuário mudou depois
  await MIGRACOES[0].dados(t, { agora: "2026-11-30T12:00:00.000Z" });
  assert.equal(tabelas.categorias.size, CATEGORIAS_PADRAO.length);
  assert.equal(tabelas.configuracoes.get("moeda").valor, "EUR", "não sobrescreve o que já existe");
  assert.deepEqual([...tabelas.configuracoes.keys()].sort(), Object.keys(CONFIG_PADRAO).sort());
  const tipos = [...tabelas.categorias.values()].reduce((a, c) => ({ ...a, [c.tipo]: (a[c.tipo] || 0) + 1 }), {});
  assert.deepEqual(tipos, { despesa: 11, receita: 5 });
});

test("o código de migrações não contém operações destrutivas", () => {
  const fonte = readFileSync(new URL("../../js/data/migracoes.js", import.meta.url), "utf8").replace(/\/\/[^\n]*/g, "");
  assert.ok(!/deleteObjectStore|deleteIndex|deleteDatabase|\.clear\(|limpar\(|remover\(/.test(fonte));
  const banco = readFileSync(new URL("../../js/data/database.js", import.meta.url), "utf8").replace(/\/\/[^\n]*/g, "");
  assert.ok(!/deleteDatabase\(/.test(banco), "o app nunca apaga o banco");
});
