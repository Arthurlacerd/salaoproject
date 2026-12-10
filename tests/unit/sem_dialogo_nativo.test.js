// 11.10.5 (B4/CP3): o app usa o diálogo padrão (js/ui/util.js: confirmar/comparar/pedir), nunca os diálogos nativos
// do navegador (window.confirm, alert, prompt), que fogem do visual e do comportamento de foco do app.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const arquivos = (d) => readdirSync(d).flatMap((n) => { const p = path.join(d, n); return statSync(p).isDirectory() ? arquivos(p) : p.endsWith(".js") ? [p] : []; });
const semComentarios = (s) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`\\])\/\/.*$/gm, "$1");

test("nenhuma chamada a window.confirm, confirm(), alert() ou prompt() no código do app (js/ e sw.js)", () => {
  const achados = [];
  for (const f of [...arquivos(path.join(RAIZ, "js")), path.join(RAIZ, "sw.js")]) {
    const linhas = semComentarios(readFileSync(f, "utf8")).split("\n");
    linhas.forEach((l, i) => { if (/(^|[^\w.$])(window\.|globalThis\.|self\.)?(confirm|alert|prompt)\s*\(/.test(l) || /\b(window|globalThis|self)\.(confirm|alert|prompt)\b/.test(l)) achados.push(`${path.relative(RAIZ, f)}:${i + 1}: ${l.trim().slice(0, 120)}`); });
  }
  assert.deepEqual(achados, []);
});

test("a varredura reconhece as formas proibidas (controle do próprio teste)", () => {
  const re = (l) => /(^|[^\w.$])(window\.|globalThis\.|self\.)?(confirm|alert|prompt)\s*\(/.test(l) || /\b(window|globalThis|self)\.(confirm|alert|prompt)\b/.test(l);
  for (const l of ['if (!window.confirm("x")) return;', 'confirm("x")', "alert(1)", "const f = window.prompt;"]) assert.ok(re(l), l);
  for (const l of ['await confirmar("x")', "U.alertar()", 'modal({ ok: "Confirmar" })', "obj.confirm(1)"]) assert.ok(!re(l), l);
});
