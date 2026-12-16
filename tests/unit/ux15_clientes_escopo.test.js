// 11.16.0 (UX-15): o cartão de Clientes clicável tem de ficar ISOLADO em Clientes. Teste estático:
//  • toda regra da seção 15.7 de css/ds11.css tem .cliente-card no seletor (ou é o liberador de overflow do .table-wrap que CONTÉM um .cliente-card);
//  • a seção usa só tokens do DS11 (sem cor solta, sem !important) e vem antes da seção 14 (que continua a última);
//  • no HTML, a classe cliente-card / cliente-card-link nasce em UM lugar só: a linha da lista de Clientes (js/ui/views.js); nenhuma outra tela a usa;
//  • nenhum JavaScript novo: nem js/app.js nem js/ui/*.js (fora views.js) mencionam a classe.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const css = readFileSync(path.join(RAIZ, "css/ds11.css"), "utf8");
const A = css.indexOf("/* 15.7 — UX-15"), B = css.indexOf("/* 14 ─ ELEVAÇÃO");
const secao = css.slice(A, B).replace(/\/\*[\s\S]*?\*\//g, "");
const regras = [...secao.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({ sel: m[1].trim(), decl: m[2].trim() })).filter((r) => !r.sel.startsWith("@"));

test("a seção 15.7 existe, vem antes da 14 e tem regras", () => { assert.ok(A > 0 && B > A, "15.7 antes da 14"); assert.ok(regras.length >= 12, `regras: ${regras.length}`); });
test("toda regra da 15.7 é de Clientes (.cliente-card) — nenhuma .responsive-table genérica", () => {
  const fora = []; for (const r of regras) for (const s of r.sel.split(/,(?![^(]*\))/).map((x) => x.trim())) if (!s.includes(".cliente-card")) fora.push(s);
  assert.deepEqual(fora, [], "seletores sem .cliente-card: " + fora.join(" | "));
});
test("a 15.7 usa só tokens: sem cor solta e sem !important", () => {
  assert.ok(!/!important/.test(secao)); assert.ok(!/#[0-9a-fA-F]{3,8}\b(?![\w-])/.test(secao)); assert.ok(!/\b(rgb|rgba|hsl|hsla)\(/.test(secao));
});
test("a classe cliente-card só existe na linha de Clientes (views.js) e em nenhum outro JavaScript", () => {
  const achados = []; const ler = (d) => { for (const e of readdirSync(path.join(RAIZ, d), { withFileTypes: true })) { const rel = path.join(d, e.name); if (e.isDirectory()) ler(rel); else if (rel.endsWith(".js") && !rel.endsWith("versao.js")) { const t = readFileSync(path.join(RAIZ, rel), "utf8"); const n = (t.match(/cliente-card/g) || []).length; if (n) achados.push([rel, n]); } } };
  ler("js"); assert.deepEqual(achados.map((x) => x[0]), ["js/ui/views.js"]);
  const v = readFileSync(path.join(RAIZ, "js/ui/views.js"), "utf8"); const linhas = v.split("\n").filter((l) => l.includes("cliente-card"));
  assert.equal(linhas.length, 1, "uma única linha de views.js"); assert.ok(/<tr class="cliente-card">/.test(linhas[0]) && /href="#\/cliente\/\$\{c\.id\}"/.test(linhas[0]), "é a linha da lista de Clientes");
});
