// 11.5 (B3) em Chromium: a importação de clientes por CSV confere os telefones de novo DENTRO da transação. O que
// mudou entre a prévia e a confirmação (outra aba cadastrou a mesma cliente) não vira duplicata: a linha é ignorada
// com o motivo e as demais são importadas.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { semNavegador, versaoAtual, servidor, navegador, abrir, configurarAdmin, entrar, semear, limpar, DADOS } from "./_ambiente.js";

let dir, srv, nav;
before(async () => { if (semNavegador) return; dir = versaoAtual(); srv = await servidor(dir); nav = await navegador(); });
after(async () => { if (semNavegador) return; await nav.close(); await srv.fechar(); limpar(dir); });
const T = (nome, fn) => test(nome, { skip: semNavegador }, fn);

async function preparar() {
  const ctx = await nav.newContext({ timezoneId: "America/Sao_Paulo", locale: "pt-BR" }), page = await ctx.newPage();
  await abrir(page, srv.url); await configurarAdmin(page); await semear(page); return { ctx, page };
}
const importar = (page, validos) => page.evaluate(async (v) => (await import("./js/data/backup.js")).importarClientes(v), validos);
const telefones = (page) => page.evaluate(async () => (await (await import("./js/data/database.js")).ler("clientes")).map((c) => c.telefone.replace(/\D/g, "")));
const auditoriasCSV = (page) => page.evaluate(async () => (await (await import("./js/data/database.js")).ler("auditoria")).filter((a) => /^Cliente importada de CSV/.test(a.resumo)).length);
const item = (linha, nome, telefone) => ({ linha, nome, telefone, data_nascimento: null, observacoes: "" });

T("B3: lote sem problemas — tudo importado, nenhuma ignorada", async () => {
  const { ctx, page } = await preparar();
  const r = await importar(page, [item(2, "Ana CSV", "(11) 90000-0001"), item(3, "Bia CSV", "(11) 90000-0002")]);
  assert.deepEqual(r, { importadas: 2, ignoradas: [] }); assert.equal(await auditoriasCSV(page), 2);
  await ctx.close();
});

T("B3: telefone cadastrado depois da prévia, repetido no lote, curto ou vazio — ignorado com motivo, o resto segue", async () => {
  const { ctx, page } = await preparar();
  const r = await importar(page, [item(2, "Já Existe", DADOS.telefone), item(3, "Nova Um", "(11) 90000-0003"), item(4, "Repetida", "11 90000-0003"),
    item(5, "Curto", "1234567"), item(6, "Vazio", ""), item(7, "Nova Dois", "(11) 90000-0004")]);
  assert.equal(r.importadas, 2);
  assert.deepEqual(r.ignoradas, [{ linha: 2, nome: "Já Existe", motivo: "telefone já cadastrado" }, { linha: 4, nome: "Repetida", motivo: "telefone repetido no arquivo" },
    { linha: 5, nome: "Curto", motivo: "telefone ausente ou inválido" }, { linha: 6, nome: "Vazio", motivo: "telefone ausente ou inválido" }]);
  const tels = await telefones(page); assert.equal(tels.filter((t) => t === DADOS.telefone.replace(/\D/g, "")).length, 1, "sem duplicata do telefone já cadastrado");
  assert.equal(tels.filter((t) => t === "11900000003").length, 1); assert.equal(await auditoriasCSV(page), 2, "auditoria só das importadas");
  await ctx.close();
});

T("B3: data de nascimento inválida continua recusando o lote inteiro (regra 11.4)", async () => {
  const { ctx, page } = await preparar();
  const r = await page.evaluate(async () => { try { await (await import("./js/data/backup.js")).importarClientes([{ linha: 2, nome: "Data Ruim", telefone: "(11) 90000-0009", data_nascimento: "2026-02-30", observacoes: "" }]); return "gravou"; } catch (e) { return e.message; } });
  assert.match(r, /nada foi importado/); assert.equal(await auditoriasCSV(page), 0);
  await ctx.close();
});

T("B3: pela tela, com outra aba cadastrando a mesma cliente entre a prévia e a confirmação", async () => {
  const { ctx, page } = await preparar();
  await page.evaluate(() => { location.hash = "#/dados"; }); await page.waitForSelector("#analisar");
  await page.setInputFiles("#arq", { name: "c.csv", mimeType: "text/csv", buffer: Buffer.from("nome;telefone\nCliente Corrida;(11) 93333-0001\nCliente Livre;(11) 93333-0002\n") });
  await page.click("#analisar"); await page.waitForSelector("#ok-csv");
  const B = await ctx.newPage(); await abrir(B, srv.url); await entrar(B);
  await B.evaluate(async () => (await import("./js/data/clientes.js")).salvar({ nome: "Cliente Corrida (outra aba)", telefone: "(11) 93333-0001" }));
  await page.click("#ok-csv"); await page.waitForURL(/#\/clientes$/);
  const textos = await page.$$eval("#alertas .alert", (l) => l.map((e) => e.textContent));
  assert.ok(textos.includes("1 importada, 1 ignorada."), textos.join(" | ")); // 11.13.0 (B9, H6): singular com 1
  assert.ok(textos.some((t) => t === "Ignoradas: linha 2 (Cliente Corrida): telefone já cadastrado."), textos.join(" | "));
  const tels = await telefones(page); assert.equal(tels.filter((t) => t === "11933330001").length, 1, "sem duplicata"); assert.equal(tels.filter((t) => t === "11933330002").length, 1);
  await ctx.close();
});
