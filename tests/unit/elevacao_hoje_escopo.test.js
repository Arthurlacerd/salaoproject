// 11.14.0 (B10, piloto na tela Hoje): o bloco "14 ─ ELEVAÇÃO" de css/ds11.css só pode valer na tela Hoje. Teste estático:
//  • toda regra da seção 14 começa pelo escopo da Hoje (body:has(#vista > .hoje-marca)), com ou sem o prefixo do tema escuro;
//  • a seção usa só os tokens do DS11: nenhuma cor solta (hex/rgb), nenhum !important, nenhuma propriedade nova (--x:), nenhuma @media;
//  • a seção 14 é a última do arquivo; o marcador .hoje-marca existe uma única vez no HTML (a tela Hoje) e em nenhum outro módulo.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const css = readFileSync(path.join(RAIZ, "css/ds11.css"), "utf8");
const INICIO = css.indexOf("/* 14 ─ ELEVAÇÃO"); const ESCOPO = "body:has(#vista > .hoje-marca)";
const secao = css.slice(INICIO).replace(/\/\*[\s\S]*?\*\//g, "");
/** Quebra "a, b:is(c, d), e" nas vírgulas de fora dos parênteses. */
function seletores(txt) { const r = []; let d = 0, atual = ""; for (const ch of txt) { if (ch === "(") d++; if (ch === ")") d--; if (ch === "," && d === 0) { r.push(atual.trim()); atual = ""; } else atual += ch; } r.push(atual.trim()); return r; }
const regras = [...secao.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({ sel: seletores(m[1]), decl: m[2].trim() }));

test("a seção 14 existe, é a última e tem regras", () => {
  assert.ok(INICIO > 0, "marcador da seção 14"); assert.ok(css.indexOf("/* 14 ─", INICIO + 10) === -1, "nenhuma seção depois da 14"); assert.ok(regras.length >= 25, `regras: ${regras.length}`);
});
test("toda regra da seção 14 vale só na tela Hoje", () => {
  const fora = []; for (const r of regras) for (const s of r.sel) if (!(s.startsWith(ESCOPO + " ") || s.startsWith(`html[data-theme="dark"] ${ESCOPO} `))) fora.push(s);
  assert.deepEqual(fora, [], "seletores sem o escopo da Hoje: " + fora.join(" | "));
});
test("a seção 14 usa só tokens: sem cor solta, sem !important, sem propriedade nova, sem @media", () => {
  assert.ok(!/@media|@container|@supports|@import/.test(secao), "sem at-rules");
  assert.ok(!/!important/.test(secao), "sem !important"); assert.ok(!/(^|[^\w-])--[\w-]+\s*:/.test(secao.replace(/var\(--[\w-]+\)/g, "")), "sem definir propriedades novas");
  assert.ok(!/#[0-9a-fA-F]{3,8}\b(?![\w-])/.test(secao.replace(/#vista/g, "")), "sem cor hex"); assert.ok(!/\b(rgb|rgba|hsl|hsla)\(/.test(secao), "sem rgb()/hsl()");
  const sombras = [...secao.matchAll(/box-shadow:\s*([^;}]+)/g)].map((m) => m[1].trim()); for (const v of sombras) assert.ok(v === "none" || v === "var(--shadow-sm)" || v === "var(--shadow-md)", `sombra fora dos tokens: ${v}`);
  const fontes = [...secao.matchAll(/font-size:\s*([^;}]+)/g)].map((m) => m[1].trim()); for (const v of fontes) assert.equal(v, "var(--fs-xs)", `tamanho de fonte fora do token: ${v}`);
});
test("a seção 14 só põe sombra md no cartão do próximo atendimento", () => {
  const md = regras.filter((r) => /box-shadow:\s*var\(--shadow-md\)/.test(r.decl)).flatMap((r) => r.sel);
  assert.deepEqual(md, [`${ESCOPO} .next-card`]);
});
test(".hoje-marca: uma única ocorrência no HTML da Hoje e nenhuma em outro módulo", () => {
  const acha = (d) => readdirSync(d).flatMap((n) => { const p = path.join(d, n); return statSync(p).isDirectory() ? acha(p) : p.endsWith(".js") ? [p] : []; });
  const com = acha(path.join(RAIZ, "js")).filter((f) => !f.endsWith("versao.js") && readFileSync(f, "utf8").includes("hoje-marca")).map((f) => path.relative(RAIZ, f));
  assert.deepEqual(com, ["js/ui/views.js"]);
  const v = readFileSync(path.join(RAIZ, "js/ui/views.js"), "utf8"); assert.equal(v.split('class="dash-hero hoje-marca"').length - 1, 1);
  assert.equal(v.split("dash-hero").length - 1 >= 1, true);
});
