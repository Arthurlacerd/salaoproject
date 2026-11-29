// Ambiente dos testes de navegador: servidor estático que imita o GitHub Pages (app em /salaoproject/financeiro.gestao/,
// Cache-Control max-age=600, Salão.gestão opcional em /salaoproject/) + Chromium via Playwright.
// Cada teste usa um perfil de navegador NOVO e descartável: nenhum dado real é lido ou alterado.
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { execFileSync } from "node:child_process";
import { cpSync, mkdtempSync, mkdirSync, readFileSync, existsSync, rmSync, writeFileSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const RAIZ_APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
export const RAIZ_REPO = path.resolve(RAIZ_APP, "..");
export const SAIDA = path.join(RAIZ_APP, "tests/e2e/saida"); // capturas e medidas (ignorado pelo git)
export const BASE = "/salaoproject/financeiro.gestao/";
export const BASE_SALAO = "/salaoproject/";
const ARQ_APP = ["index.html", "manifest.webmanifest", "sw.js", "css", "js", "assets"];
const ARQ_SALAO = ["index.html", "manifest.webmanifest", "sw.js", "css", "js", "icons", "fonts"];

let pw = null; try { pw = createRequire(import.meta.url)("playwright"); } catch (_) { /* sem navegador */ }
/** Motivo para pular os testes de navegador, ou false. Sem Playwright, eles aparecem como IGNORADOS (não aprovados). */
export const semNavegador = pw ? false : "Playwright não disponível (veja o README › Testes)";
export const salaoDisponivel = existsSync(path.join(RAIZ_REPO, "sw.js")) && existsSync(path.join(RAIZ_REPO, "js/versao.js")) && readFileSync(path.join(RAIZ_REPO, "js/versao.js"), "utf8").includes("SALAO_VERSAO");

export const VERSAO = JSON.parse(readFileSync(path.join(RAIZ_APP, "js/versao.js"), "utf8").match(/FINANCEIRO_VERSAO\s*=\s*(\{[\s\S]*\})\s*;?\s*$/)[1]).versao;

const temporaria = (prefixo) => mkdtempSync(path.join(tmpdir(), prefixo));
/** Cópia dos arquivos do app da árvore de trabalho (a versão em teste). */
export function copiaDoApp() {
  const d = temporaria("financeiro-app-");
  for (const f of ARQ_APP) cpSync(path.join(RAIZ_APP, f), path.join(d, f), { recursive: true });
  cpSync(path.join(RAIZ_APP, "docs"), path.join(d, "docs"), { recursive: true });
  cpSync(path.join(RAIZ_APP, "package.json"), path.join(d, "package.json"));
  return d;
}
/** Cópia do Salão.gestão (raiz do repositório), para os testes de convivência. */
export function copiaDoSalao() {
  if (!salaoDisponivel) return null;
  const d = temporaria("salao-app-");
  for (const f of ARQ_SALAO) if (existsSync(path.join(RAIZ_REPO, f))) cpSync(path.join(RAIZ_REPO, f), path.join(d, f), { recursive: true });
  return d;
}
/** Gera, numa cópia, uma versão nova do app (muda versão/alterações e roda o build de verdade). */
export function novaVersao(dir, versao, alteracao = "Versão de teste") {
  const arq = path.join(dir, "js/versao.js");
  const txt = readFileSync(arq, "utf8").replace(/"versao": "[^"]+"/, `"versao": "${versao}"`).replace(/"alteracoes": \[/, `"alteracoes": [\n    ${JSON.stringify(alteracao)},`);
  writeFileSync(arq, txt);
  const log = path.join(dir, "docs/CHANGELOG.md");
  writeFileSync(log, readFileSync(log, "utf8") + `\n## ${versao}\n\n${alteracao}\n`);
  execFileSync(process.execPath, [path.join(RAIZ_APP, "tools/construir.mjs"), "--raiz", dir, "--quieto"], { stdio: "pipe" });
  return dir;
}
export const limpar = (...ds) => ds.forEach((d) => d && rmSync(d, { recursive: true, force: true }));

const TIPOS = { html: "text/html; charset=utf-8", js: "text/javascript; charset=utf-8", css: "text/css; charset=utf-8", webmanifest: "application/manifest+json", png: "image/png", svg: "image/svg+xml", woff: "font/woff", json: "application/json" };
function servirDe(raiz, rel, res, sobre) {
  if (rel === "" || rel.endsWith("/")) rel += "index.html";
  let corpo = sobre && sobre.has(rel) ? sobre.get(rel) : null;
  if (corpo == null && raiz) {
    const f = path.resolve(raiz, rel);
    if (f.startsWith(raiz + path.sep) && existsSync(f) && statSync(f).isFile()) corpo = readFileSync(f);
  }
  if (corpo == null) { res.writeHead(404, { "Content-Type": "text/html" }).end("<h1>404</h1>"); return; }
  res.writeHead(200, { "Content-Type": TIPOS[rel.split(".").pop()] || "application/octet-stream", "Cache-Control": "max-age=600" }).end(corpo);
}
/** Servidor estático: publicar(dir) troca a versão servida; sobrepor(rel, bytes) simula CDN desatualizada. */
export function servidor({ app, salao = null }) {
  let raizApp = app; const sobre = new Map(), log = [];
  const srv = createServer((req, res) => {
    const u = new URL(req.url, "http://x"), p = decodeURIComponent(u.pathname);
    log.push(p);
    if (p.startsWith(BASE)) return servirDe(raizApp, p.slice(BASE.length), res, sobre);
    if (p.startsWith(BASE_SALAO) && salao) return servirDe(salao, p.slice(BASE_SALAO.length), res, null);
    res.writeHead(404, { "Content-Type": "text/html" }).end("<h1>404</h1>");
  });
  return new Promise((ok) => srv.listen(0, "127.0.0.1", () => {
    const origem = `http://127.0.0.1:${srv.address().port}`;
    ok({ url: origem + BASE, urlSalao: origem + BASE_SALAO, origem, log, publicar(d) { raizApp = d; }, sobrepor(rel, bytes) { if (bytes == null) sobre.delete(rel); else sobre.set(rel, bytes); }, fechar: () => new Promise((f) => srv.close(f)) });
  }));
}

export const navegador = () => pw.chromium.launch();
/** Perfil persistente (para "fechar e reabrir o navegador"). */
export const navegadorPersistente = (dir, opcoes = {}) => pw.chromium.launchPersistentContext(dir, { viewport: { width: 390, height: 844 }, ...opcoes });
export const pastaPerfil = () => temporaria("financeiro-perfil-");

/** Espera a tela `nome` terminar de desenhar (e, se `depoisDe` vier, um desenho mais novo que ele). */
export async function esperarTela(page, nome, depoisDe = null) {
  await page.waitForFunction(([n, g]) => { const c = document.getElementById("conteudo"); return c && c.dataset.tela === n && !c.hasAttribute("aria-busy") && (g == null || Number(c.dataset.geracao) > g); }, [nome, depoisDe], { timeout: 20000 });
}
export const geracao = (page) => page.evaluate(() => Number(document.getElementById("conteudo")?.dataset.geracao || 0));
/** Abre o app e espera o service worker DESTE app controlar a página. */
export async function abrirApp(page, url, { tela = "inicio" } = {}) {
  await page.goto(url);
  await page.waitForFunction(() => document.documentElement.dataset.pronto === "1", null, { timeout: 30000 });
  await page.waitForFunction(() => navigator.serviceWorker.controller && navigator.serviceWorker.controller.scriptURL.endsWith("/financeiro.gestao/sw.js"), null, { timeout: 30000 });
  if (tela) await esperarTela(page, tela);
}
export async function irPara(page, hash, tela) {
  const g = await geracao(page);
  await page.evaluate((h) => { if (location.hash === h) dispatchEvent(new HashChangeEvent("hashchange")); else location.hash = h; }, hash);
  await esperarTela(page, tela, g);
}
/** Espera uma condição ASSÍNCRONA na página (consulta repetida). page.waitForFunction não espera Promises. */
export async function esperarAte(page, fn, arg = null, { timeout = 30000, intervalo = 200 } = {}) {
  const fim = Date.now() + timeout;
  for (;;) {
    const r = await page.evaluate(fn, arg);
    if (r) return r;
    if (Date.now() > fim) throw new Error("Tempo esgotado esperando a condição na página");
    await new Promise((ok) => setTimeout(ok, intervalo));
  }
}
export const caches = (page) => page.evaluate(async () => (await caches.keys()).sort());
export const bancos = (page) => page.evaluate(async () => (await indexedDB.databases()).map((d) => `${d.name}@${d.version}`).sort());

/** "Impressão digital" dos dados: checksum de todas as tabelas exportadas + contagens. Prova que nada mudou. */
export async function impressao(page) {
  return page.evaluate(async () => {
    const B = await import("./js/data/backup.js");
    const b = await B.gerarBackup();
    return { checksum: b.backup.integridade.checksum, contagem: b.backup.contagem };
  });
}

/** Dados realistas (inventados) gravados pelas funções do próprio app. `hoje` = "AAAA-MM-DD". */
export async function semearDemo(page) {
  return page.evaluate(async () => {
    const Cat = await import("./js/data/categorias.js"), Rec = await import("./js/data/receitas.js"), Desp = await import("./js/data/despesas.js");
    const Orc = await import("./js/data/orcamentos.js"), Met = await import("./js/data/metas.js"), D = await import("./js/nucleo/datas.js");
    const cats = await Cat.listar(), id = (n) => cats.find((c) => c.nome === n).id;
    const hoje = D.hojeISO(), mes = D.mesFinanceiro(hoje, 1), dia = (m, d) => D.montarData(m.ano, m.mes, Math.min(d, D.diasNoMes(m.ano, m.mes)));
    const ate = (m, d) => { const x = dia(m, d); return x <= hoje ? x : hoje; };
    for (let k = 5; k >= 1; k--) { // meses anteriores: salário e despesas variadas
      const m = D.somarMeses(mes, -k);
      await Rec.criar({ descricao: "Salário", valor: 500000, categoriaId: id("Salário"), data: dia(m, 5), tipo: "recebida", recorrente: true, observacao: "" });
      if (k % 2) await Rec.criar({ descricao: "Freelance site", valor: 60000 + k * 15000, categoriaId: id("Freelance"), data: dia(m, 18), tipo: "recebida", recorrente: false, observacao: "" });
      for (const [n, v, d] of [["Moradia", 150000, 10], ["Mercado", 90000 + k * 4100, 12], ["Alimentação", 52000 + k * 3300, 20], ["Contas", 41000 + k * 900, 15], ["Gasolina", 26000 + k * 1200, 8], ["Lazer", 18000 + (k % 3) * 9000, 22]]) {
        await Desp.criar({ descricao: n, valor: v, categoriaId: id(n), data: dia(m, d), tipo: n === "Moradia" ? "fixa" : "variavel", recorrente: n === "Moradia", observacao: "" });
      }
    }
    await Rec.criar({ descricao: "Salário", valor: 500000, categoriaId: id("Salário"), data: ate(mes, 5), tipo: "recebida", recorrente: true, observacao: "" });
    await Rec.criar({ descricao: "Freelance logotipo", valor: 80000, categoriaId: id("Freelance"), data: ate(mes, 18), tipo: "recebida", recorrente: false, observacao: "" });
    await Rec.criar({ descricao: "Venda de bicicleta", valor: 45000, categoriaId: id("Renda extra"), data: dia(mes, 28), tipo: "prevista", recorrente: false, observacao: "" });
    for (const [n, v] of [["Alimentação", 90000], ["Mercado", 110000], ["Gasolina", 29000], ["Moradia", 150000], ["Contas", 45000], ["Lazer", 30000], ["Saúde", 20000]]) {
      await Orc.definir({ ano: mes.ano, mes: mes.mes, categoriaId: id(n), limite: v });
    }
    const gastos = [["Posto Ipiranga", 15000, "Gasolina", 3], ["Posto Shell", 15000, "Gasolina", 17], ["Aluguel", 150000, "Moradia", 10], ["Supermercado", 61230, "Mercado", 6], ["Feira", 9870, "Mercado", 13], ["Supermercado", 26900, "Mercado", 20],
      ["Restaurante", 8990, "Alimentação", 2], ["Almoço trabalho", 3500, "Alimentação", 9], ["Pizza", 7450, "Alimentação", 16], ["Padaria", 2380, "Alimentação", 21], ["Luz", 21237, "Contas", 11], ["Internet", 11990, "Contas", 11], ["Celular", 6990, "Contas", 14],
      ["Cinema", 6800, "Lazer", 7], ["Show", 20000, "Lazer", 19], ["Presente aniversário", 18990, "Compras", 23]];
    for (const [desc, v, n, d] of gastos) await Desp.criar({ descricao: desc, valor: v, categoriaId: id(n), data: ate(mes, d), tipo: n === "Moradia" ? "fixa" : "variavel", recorrente: n === "Moradia" || n === "Contas", observacao: "" });
    await Met.criar({ nome: "Reserva de emergência", valorObjetivo: 600000, valorInicial: 180000, dataInicio: dia(D.somarMeses(mes, -5), 1), dataObjetivo: dia(D.somarMeses(mes, 7), 28), categoria: "reserva", observacao: "" });
    await Met.criar({ nome: "Viagem de férias", valorObjetivo: 400000, valorInicial: 50000, dataInicio: dia(D.somarMeses(mes, -2), 1), dataObjetivo: dia(D.somarMeses(mes, 8), 15), categoria: "viagem", observacao: "" });
    await Met.criar({ nome: "Computador novo", valorObjetivo: 350000, valorInicial: 80000, dataInicio: dia(D.somarMeses(mes, -1), 1), dataObjetivo: null, categoria: "compra", observacao: "" });
    return { mes: D.chaveMes(mes) };
  });
}

export function gravarSaida(nome, dados) {
  mkdirSync(SAIDA, { recursive: true });
  const f = path.join(SAIDA, nome);
  if (Buffer.isBuffer(dados)) writeFileSync(f, dados); else writeFileSync(f, typeof dados === "string" ? dados : JSON.stringify(dados, null, 2));
  return f;
}
/** Texto visível normalizado (espaços não separáveis do Intl viram espaço comum). */
export const textoDe = (page, sel) => page.$eval(sel, (el) => el.textContent.replace(/[  ]/g, " ").replace(/\s+/g, " ").trim());
