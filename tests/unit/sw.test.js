import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, existsSync } from "node:fs";
import { ler, arq, versaoDe } from "./_app.js";

const V = versaoDe(), sw = ler("sw.js");
const codigo = sw.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'\\])\/\/[^\n]*/g, "$1"); // sem comentários

test("service worker: carrega a versão de js/versao.js e usa cache salao-static-v<versão>", () => {
  assert.match(codigo, /importScripts\("js\/versao\.js"\)/);
  assert.match(codigo, /PREFIXO = "salao-static-v", CACHE = PREFIXO \+ V\.versao/);
  assert.match(V.versao, /^\d+\.\d+\.\d+$/); assert.equal(V.versao, JSON.parse(ler("package.json")).version, "js/versao.js e package.json com a mesma versão");
});
test("service worker: todos os arquivos do cache existem e não há arquivo do app fora da lista", () => {
  for (const f of ["index.html", "sw.js", ...V.arquivos]) assert.ok(existsSync(arq(f)), `listado mas inexistente: ${f}`);
  assert.equal(new Set(V.arquivos).size, V.arquivos.length, "lista com repetição");
});
test("service worker: integridade — SHA-256 de cada arquivo confere (exceto versao.js, conferido por conteúdo)", () => {
  const esperados = ["index.html", "sw.js", ...V.arquivos].filter((f) => f !== "js/versao.js");
  assert.deepEqual(Object.keys(V.integridade).sort(), esperados.sort());
  for (const [f, h] of Object.entries(V.integridade)) assert.equal(createHash("sha256").update(readFileSync(arq(f))).digest("hex"), h, `hash de ${f}`);
  assert.match(codigo, /V\.integridade && V\.integridade\[u\]/);
  assert.match(codigo, /JSON\.stringify\(v\) !== JSON\.stringify\(V\)/, "versao.js deve ser conferido por conteúdo");
});
test("service worker: nunca acessa nem apaga o IndexedDB", () => {
  assert.doesNotMatch(codigo, /indexedDB|deleteDatabase|IDB/);
});
test("service worker: fallback offline de navegação para index.html e ativação só a pedido da página", () => {
  assert.match(codigo, /r\.mode === "navigate" \? await c\.match\("index\.html"\)/);
  assert.match(codigo, /if \(d === "pular-espera"\) \{ self\.skipWaiting\(\)/);
  assert.equal((codigo.match(/skipWaiting\(/g) || []).length, 1);
});
test("service worker: respostas do cache com Cache-Control no-cache (o cache de memória não mistura versões)", () => {
  assert.match(codigo, /h\.set\("Cache-Control", "no-cache"\)/); assert.match(codigo, /return hit \? semReuso\(hit\) : fetch\(r\)/);
});
test("service worker: versão fixada só se compatível; ?recuperar=1 desafixa", () => {
  assert.match(codigo, /Number\(v\.banco\) === Number\(V\.banco\) && Number\(v\.schema \|\| 0\) >= Number\(V\.schema \|\| 0\)/);
  assert.match(codigo, /u\.searchParams\.has\("recuperar"\)/);
});
test("service worker: retorno só para versão >= a mínima segura (mesma da página, comparação numérica); ?recuperar=1 não depende disso", async () => {
  const { VERSAO_MINIMA_RETORNO } = await import("../../js/data/manutencao.js");
  const minima = codigo.match(/const VERSAO_MINIMA_RETORNO = "([^"]+)"/); assert.ok(minima, "constante no sw.js"); assert.equal(minima[1], VERSAO_MINIMA_RETORNO, "sw.js e manutencao.js com o mesmo valor");
  assert.match(codigo, /function compativel\(v\) \{[^\n]*&& seguraParaRetorno\(v\)/, "compativel() exige a versão segura (vale para fixar e para servir um pino)");
  const linha = (re) => { const m = codigo.match(re); assert.ok(m, String(re)); return m[0]; };
  const segura = new Function(`${linha(/const vnum = [^\n]*/)}\n${linha(/const maior = [^\n]*/)}\n${linha(/const VERSAO_MINIMA_RETORNO = [^\n]*/)}\n${linha(/function seguraParaRetorno\(v\) [^\n]*/)}\nreturn seguraParaRetorno;`)();
  for (const versao of ["11.3.0", "11.3.1", "11.10.0", "12.0.0"]) assert.equal(segura({ versao }), true, versao);
  for (const versao of ["11.2.0", "11.1.0", "11.2.99", "10.99.99", "9.9.9", "11.3", "11.3.0-beta", "x", "", undefined]) assert.equal(segura({ versao }), false, String(versao));
  assert.equal(segura(null), false);
  // emergência: desafixa e serve a versão atual sem consultar compativel()
  assert.match(codigo, /if \(emergencia\) await desafixar\(\);\s*const fix = emergencia \? null : await fixada\(\)/);
});
test("11.5.1 service worker: versões anteriores à 11.5.1 só são fixadas pelo retorno que conferiu as configurações; pino sem a marca não é servido", async () => {
  const { VERSAO_CONFIG_SEGURA } = await import("../../js/data/manutencao.js");
  const c = codigo.match(/const VERSAO_CONFIG_SEGURA = "([^"]+)"/); assert.ok(c, "constante no sw.js"); assert.equal(c[1], VERSAO_CONFIG_SEGURA, "sw.js e manutencao.js com o mesmo valor");
  const linha = (re) => { const m = codigo.match(re); assert.ok(m, String(re)); return m[0]; };
  const exige = new Function(`${linha(/const vnum = [^\n]*/)}\n${linha(/const maior = [^\n]*/)}\n${linha(/const VERSAO_CONFIG_SEGURA = [^\n]*/)}\n${linha(/const exigeConferencia = [^\n]*/)}\nreturn exigeConferencia;`)();
  for (const v of ["11.3.0", "11.4.0", "11.5.0"]) assert.equal(exige(v), true, v);
  for (const v of ["11.5.1", "11.5.2", "11.6.0", "11.10.0", "12.0.0"]) assert.equal(exige(v), false, v);
  const fixar = codigo.slice(codigo.indexOf('d.tipo === "fixar-versao"'), codigo.indexOf('d.tipo === "desafixar"'));
  assert.ok(fixar.indexOf("configuracoesConferidas !== true") >= 0 && fixar.indexOf("configuracoesConferidas !== true") < fixar.indexOf('put("fixada"'), "recusa antes de gravar o pino");
  assert.match(codigo, /async function fixada\(\) \{[\s\S]*?if \(exigeConferencia\(versao\) && !\(await conferida\(versao\)\)\) \{ await desafixar\(\); return null; \}/, "pino sem conferência é desafixado em vez de servido");
  assert.match(codigo, /async function desafixar\(\) \{[^\n]*delete\("fixada-conferida"\)/, "desafixar remove também a marca");
  assert.doesNotMatch(codigo, /indexedDB/i, "continua sem tocar no IndexedDB");
  assert.match(ler("js/data/manutencao.js"), /await normalizarConfiguracoes\([^)]*\);[^\n]*\n\s*await prepararAtualizacao\("pre_retorno_versao"\); const r = await swMsg\(\{ tipo: "fixar-versao", versao, configuracoesConferidas: true \}\)/, "a página normaliza antes de pedir o pino");
});
test("service worker: instalação grava só depois de validar TODOS os arquivos (sem versão parcial)", () => {
  const i = codigo.indexOf('addEventListener("install"'), trecho = codigo.slice(i, codigo.indexOf('addEventListener("activate"'));
  assert.ok(trecho.indexOf("prontos.push") < trecho.indexOf("c.put"), "precisa validar tudo antes de gravar");
  assert.match(trecho, /catch \(err\) \{\s*if \(\(await textoMeta\("instalando"\)\) === V\.versao\) \{ await caches\.delete\(CACHE\)/, "na falha, só apaga o cache criado por esta instalação");
  assert.match(trecho, /caches\.has\(CACHE\)\) && \(await textoMeta\("instalando"\)\) !== V\.versao/, "versão já instalada nunca é sobrescrita");
});
