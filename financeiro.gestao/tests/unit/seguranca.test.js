// Segurança e privacidade estáticas: nada de HTML montado como texto, eval, armazenamento inseguro, chamadas a
// serviços externos, rastreamento ou analytics. Roda sem navegador (também no CI).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { descobrir } from "../../tools/construir.mjs";

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const arquivos = descobrir(RAIZ).filter((f) => /\.(js|html|css|webmanifest|svg)$/.test(f));
const ler = (f) => readFileSync(path.join(RAIZ, f), "utf8");
const semComentarios = (t) => t.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'\\])\/\/[^\n]*/g, "$1");
const codigo = Object.fromEntries(arquivos.filter((f) => f.endsWith(".js")).map((f) => [f, semComentarios(ler(f))]));

test("nenhum HTML montado a partir de texto (innerHTML, outerHTML, insertAdjacentHTML, document.write)", () => {
  for (const [f, c] of Object.entries(codigo)) assert.ok(!/\b(innerHTML|outerHTML|insertAdjacentHTML|document\.write)\b/.test(c), f);
});

test("nenhum eval, new Function nem timer com texto", () => {
  for (const [f, c] of Object.entries(codigo)) assert.ok(!/\beval\s*\(|new\s+Function\s*\(|set(Timeout|Interval)\s*\(\s*["'`]/.test(c), f);
});

test("dados nunca no localStorage; sessionStorage só para a trava de recarga do shell", () => {
  for (const [f, c] of Object.entries(codigo)) {
    assert.ok(!/localStorage/.test(c), `${f} usa localStorage`);
    for (const m of c.matchAll(/sessionStorage\.\w+\(([^)]*)\)/g)) assert.match(m[1], /^"financeiro_recarga_shell"/, `${f}: sessionStorage só com a chave financeiro_recarga_shell`);
  }
});

test("nenhuma chamada a serviço externo, rastreamento ou analytics; só endereços relativos", () => {
  for (const f of arquivos) {
    const t = f.endsWith(".js") ? codigo[f] : ler(f);
    for (const m of t.matchAll(/https?:\/\/[^\s"'`)]+/g)) assert.equal(m[0], "http://www.w3.org/2000/svg", `${f}: endereço externo ${m[0]}`); // só o namespace XML do SVG
    assert.ok(!/gtag|google-analytics|googletagmanager|sendBeacon|XMLHttpRequest|WebSocket|EventSource|navigator\.geolocation/i.test(t), `${f}: rastreamento/rede`);
  }
  const usamFetch = Object.entries(codigo).filter(([, c]) => /\bfetch\s*\(/.test(c)).map(([f]) => f);
  assert.deepEqual(usamFetch, ["sw.js"], "só o service worker busca arquivos (do próprio app)");
});

test("eventos nunca como atributo de texto; a construção de DOM recusa isso", () => {
  const dom = ler("js/ui/dom.js");
  assert.match(dom, /typeof v !== "function"\) throw new TypeError/);
  for (const [f, c] of Object.entries(codigo)) assert.ok(!/setAttribute\(\s*["']on/i.test(c) && !/setAttribute\(\s*["']style["']/.test(c), f);
});

test("index.html: CSP estrita, sem script ou estilo embutido", () => {
  const html = ler("index.html");
  const csp = /http-equiv="Content-Security-Policy"\s+content="([^"]+)"/.exec(html)[1];
  for (const d of ["default-src 'self'", "script-src 'self'", "style-src 'self'", "connect-src 'self'", "object-src 'none'", "base-uri 'none'", "form-action 'none'"]) assert.ok(csp.includes(d), d);
  assert.ok(!/unsafe-inline|unsafe-eval/.test(csp));
  assert.ok(!/<script(?![^>]*\bsrc=)[^>]*>/.test(html) && !/\sstyle="/.test(html) && !/<style[\s>]/.test(html));
});
