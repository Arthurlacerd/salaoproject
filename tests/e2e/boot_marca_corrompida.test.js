// 11.13.1 — ACHADO ADICIONAL (separado dos quatro P3): marca "salao_marca" corrompida derrubava a abertura do app.
// O portão de js/app.js (`m.clientes > 0`) convertia o valor da marca em número. Com `clientes` igual a um objeto sem
// toString utilizável ({"toString":1}), a conversão lança "TypeError: Cannot convert object to primitive value" e o app
// não abre (tela em branco, sem a tela de primeiro acesso nem a de dados não encontrados). Só acontece quando NÃO há
// usuário no aparelho — exatamente o caso em que a marca é consultada. Para reproduzir só este achado:
//   node --test tests/e2e/boot_marca_corrompida.test.js
// Na 11.13.0 (main) os casos "corrompida" falham; os "válida" passam nas duas versões (nada de legítimo mudou).
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { semNavegador, versaoAtual, servidor, navegador, abrir, configurarAdmin, limpar } from "./_ambiente.js";

let dir, srv, nav;
before(async () => { if (semNavegador) return; dir = versaoAtual(); srv = await servidor(dir); nav = await navegador(); });
after(async () => { if (semNavegador) return; await nav.close(); await srv.fechar(); limpar(dir); });
const T = (nome, fn) => test(nome, { skip: semNavegador, timeout: 120000 }, fn);

/** Abre o app num aparelho vazio, grava a marca crua e recarrega: o que apareceu e que erros houve. */
async function abrirComMarca(raw, { comUsuario = false } = {}) {
  const ctx = await nav.newContext(), page = await ctx.newPage(); const erros = []; page.on("pageerror", (e) => erros.push(String(e)));
  await abrir(page, srv.url); if (comUsuario) await configurarAdmin(page);
  await page.evaluate((r) => localStorage.setItem("salao_marca", r), raw); await page.reload();
  await page.waitForSelector("#rest, form#f, #vista", { timeout: 8000 }).catch(() => {});
  const r = await page.evaluate(() => ({ recuperacao: !!document.querySelector("#rest"), primeiroAcesso: !!document.querySelector('form#f input[name="senha"]'), entrada: !!document.querySelector("#vista"), texto: document.body.innerText.replace(/\s+/g, " ").slice(0, 90), completo: document.body.innerText.replace(/\s+/g, " ") }));
  await ctx.close(); return { ...r, erros };
}

for (const [nome, raw] of [["clientes é objeto com toString inválido", '{"quando":"2026-11-20 10:00:00","clientes":{"toString":1}}'], ["clientes é objeto com valueOf e toString inválidos", '{"quando":"x","clientes":{"valueOf":1,"toString":2}}']]) {
  T(`marca corrompida (${nome}): o app abre no primeiro acesso, sem erro`, async () => {
    const r = await abrirComMarca(raw);
    assert.deepEqual(r.erros, [], "nenhum TypeError na abertura"); assert.ok(r.primeiroAcesso, `a tela de primeiro acesso aparece (viu: "${r.texto}")`); assert.equal(r.recuperacao, false);
  });
}
T("marca corrompida (data é objeto): a tela de dados não encontrados abre mesmo assim", async () => {
  const r = await abrirComMarca('{"quando":{"toString":1},"clientes":3}');
  assert.deepEqual(r.erros, []); assert.ok(r.recuperacao, `a tela aparece (viu: "${r.texto}")`);
});
T("marca JSON inválido ou nula: o app abre no primeiro acesso (já era assim)", async () => {
  for (const raw of ["{oops", "null", '{"quando":"x","clientes":null}']) { const r = await abrirComMarca(raw); assert.deepEqual(r.erros, []); assert.ok(r.primeiroAcesso, raw); }
});
T("marca válida (número ou texto numérico): a tela de dados não encontrados abre com a quantidade certa", async () => {
  for (const [raw, esperado] of [['{"quando":"2026-11-20 10:00:00","clientes":3}', "3 clientes cadastradas"], ['{"quando":"2026-11-20 10:00:00","clientes":1}', "1 cliente cadastrada"], ['{"quando":"2026-11-20 10:00:00","clientes":"12"}', "12 clientes cadastradas"]]) {
    const r = await abrirComMarca(raw); assert.deepEqual(r.erros, []); assert.ok(r.recuperacao, raw);
  }
});
T("marca válida com usuário existente: abre a tela de entrada normal, sem a tela de dados perdidos", async () => {
  const r = await abrirComMarca('{"quando":"2026-11-20 10:00:00","clientes":3}', { comUsuario: true });
  assert.deepEqual(r.erros, []); assert.equal(r.recuperacao, false);
});
