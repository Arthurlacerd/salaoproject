// Comportamento do service worker, executado no Node com cache e rede simulados (sem navegador):
// instalação tudo-ou-nada conferida por SHA-256, versão já instalada nunca sobrescrita, ativação sem apagar caches,
// escopo restrito à pasta do app (convive com o Salão.gestão) e "pular-espera" só a pedido.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const ESCOPO = "https://exemplo.test/salaoproject/financeiro.gestao/";

function caches() {
  const lojas = new Map(), apagados = [];
  const chave = (r) => new URL(typeof r === "string" ? r : r.url, ESCOPO).href;
  const abrir = (n) => { if (!lojas.has(n)) lojas.set(n, new Map()); const m = lojas.get(n);
    return { put: async (r, resp) => { m.set(chave(r), resp); }, match: async (r) => { const x = m.get(chave(r).split("?")[0]); return x ? x.clone() : undefined; }, keys: async () => [...m.keys()], delete: async (r) => m.delete(chave(r)) }; };
  return { lojas, apagados, api: { open: async (n) => abrir(n), has: async (n) => lojas.has(n), delete: async (n) => { apagados.push(n); return lojas.delete(n); }, keys: async () => [...lojas.keys()] } };
}

function carregarSW({ adulterar = null } = {}) {
  const c = caches(), ouvintes = {}, contagem = { skip: 0, claim: 0, rede: [] };
  const servir = async (req) => {
    const u = new URL(typeof req === "string" ? req : req.url, ESCOPO);
    contagem.rede.push(u.pathname);
    const rel = u.pathname.slice(new URL(ESCOPO).pathname.length) || "index.html";
    let corpo; try { corpo = readFileSync(path.join(RAIZ, rel)); } catch (_) { return new Response("404", { status: 404 }); }
    if (adulterar === rel) corpo = Buffer.concat([corpo, Buffer.from("\n// outra publicação\n")]);
    return new Response(corpo, { status: 200 });
  };
  const ctx = {
    console, URL, Request: class extends Request { constructor(u, o) { super(typeof u === "string" ? new URL(u, ESCOPO) : u, o); } }, Response, Headers, TextDecoder, TextEncoder, crypto: globalThis.crypto, caches: c.api, fetch: servir,
    location: new URL(ESCOPO + "sw.js"),
    addEventListener: (t, f) => { ouvintes[t] = f; },
    skipWaiting: () => { contagem.skip++; }, clients: { claim: async () => { contagem.claim++; } },
    importScripts: (u) => vm.runInContext(readFileSync(path.join(RAIZ, u), "utf8"), ctx),
  };
  ctx.self = ctx; ctx.globalThis = ctx;
  vm.createContext(ctx);
  vm.runInContext(readFileSync(path.join(RAIZ, "sw.js"), "utf8"), ctx);
  const disparar = async (tipo, extra = {}) => { let p = null, resposta; const ev = { ...extra, waitUntil: (x) => { p = x; }, respondWith: (x) => { resposta = x; } }; ouvintes[tipo](ev); if (p) await p; return resposta; };
  return { c, ctx, contagem, disparar, V: ctx.FINANCEIRO_VERSAO };
}

test("instalação baixa e confere cada arquivo (SHA-256) e grava a versão completa", async () => {
  const s = carregarSW();
  await s.disparar("install");
  const cache = s.c.lojas.get("financeiro-gestao-v" + s.V.versao);
  assert.ok(cache, "cache da versão criado");
  assert.equal(cache.size, new Set(["index.html", ...s.V.arquivos]).size);
  assert.ok(s.c.apagados.every((n) => n === "financeiro-gestao-v" + s.V.versao), `só pode apagar o próprio cache (resto de tentativa interrompida): ${s.c.apagados}`);
});

test("um único arquivo divergente faz a versão inteira ser recusada: nada gravado e o motivo guardado", async () => {
  const s = carregarSW({ adulterar: "js/router.js" });
  await assert.rejects(s.disparar("install"), /router\.js não confere/);
  assert.ok(!s.c.lojas.has("financeiro-gestao-v" + s.V.versao), "nenhum cache parcial");
  const meta = s.c.lojas.get("financeiro-gestao-meta");
  const erro = await meta.get(new URL("erro-instalacao", ESCOPO).href).json();
  assert.equal(erro.versao, s.V.versao);
});

test("versão já instalada nunca é sobrescrita: conteúdo diferente com o mesmo número é recusado", async () => {
  const s = carregarSW();
  await s.disparar("install");
  const antes = [...s.c.lojas.get("financeiro-gestao-v" + s.V.versao).keys()];
  const s2 = carregarSW({ adulterar: "css/style.css" });
  s2.c.lojas.set("financeiro-gestao-v" + s2.V.versao, s.c.lojas.get("financeiro-gestao-v" + s.V.versao)); // mesmo aparelho
  await assert.rejects(s2.disparar("install"));
  assert.deepEqual([...s2.c.lojas.get("financeiro-gestao-v" + s2.V.versao).keys()], antes, "a versão instalada continua intacta");
});

test("ativação assume as páginas e NÃO apaga nenhum cache (nem versões antigas nem os do Salão)", async () => {
  const s = carregarSW();
  for (const n of ["financeiro-gestao-v0.9.0", "salao-static-v11.4.0", "salao-meta"]) s.c.lojas.set(n, new Map());
  await s.disparar("activate");
  assert.equal(s.contagem.claim, 1);
  assert.deepEqual(s.c.apagados, []);
});

test("só responde pedidos GET da pasta do app; fora dela (Salão) e POST seguem direto para a rede", async () => {
  const s = carregarSW();
  await s.disparar("install");
  const pedido = (url, extra = {}) => ({ request: { method: "GET", url, mode: "no-cors", cache: "default", ...extra } });
  assert.equal(await s.disparar("fetch", pedido("https://exemplo.test/salaoproject/index.html", { mode: "navigate" })), undefined, "navegação do Salão não é interceptada");
  assert.equal(await s.disparar("fetch", pedido(ESCOPO + "js/app.js", { method: "POST" })), undefined);
  assert.equal(await s.disparar("fetch", pedido("https://outro.test/x.js")), undefined);
  const r = await (await s.disparar("fetch", pedido(ESCOPO + "?origem=atalho", { mode: "navigate" })));
  assert.match(await r.text(), /content="financeiro\.gestao"/, "navegação dentro da pasta (offline) recebe o index.html");
  assert.equal(r.headers.get("Cache-Control"), "no-cache");
});

test("'pular-espera' só quando a página pede", async () => {
  const s = carregarSW();
  await s.disparar("message", { data: { tipo: "estado" }, ports: [{ postMessage() {} }] });
  assert.equal(s.contagem.skip, 0);
  await s.disparar("message", { data: "pular-espera", ports: [] });
  assert.equal(s.contagem.skip, 1);
});
