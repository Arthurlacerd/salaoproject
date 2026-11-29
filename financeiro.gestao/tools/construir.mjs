#!/usr/bin/env node
// Build e validação do PWA FINANCEIRO.GESTÃO (só Node, sem dependências). O "build" não transforma código: os
// arquivos do repositório são os arquivos publicados. Ele GERA e CONFERE os metadados de publicação em js/versao.js
// e reprova o que quebraria a instalação, o modo offline, a atualização ou a segurança.
//
// Uso:
//   node tools/construir.mjs               gera "arquivos" e "integridade" em js/versao.js e valida tudo
//   node tools/construir.mjs --verificar   só confere (CI/PR): falha se js/versao.js estiver desatualizado
//   node tools/construir.mjs --raiz <dir>  valida outra cópia do app      --quieto   só mostra erros
//   node tools/construir.mjs --relatorio <arquivo.md>                      grava um relatório
// Saída: 0 = aprovado; 1 = há problemas (listados); 2 = erro de uso.
// O build NUNCA toca em dados financeiros: só lê os arquivos do app e, no modo de geração, reescreve js/versao.js.
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync, existsSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

export const PASTAS_APP = ["css", "js", "assets"];
export const RAIZ_APP = ["index.html", "manifest.webmanifest", "sw.js"];
const FORA_DO_CACHE = new Set(["sw.js"]); // o navegador busca o service worker por conta própria
const SEM_HASH = new Set(["js/versao.js"]); // não pode conter o próprio hash: o SW confere o conteúdo inteiro
const RE_VERSAO = /^(?<cab>[\s\S]*?)globalThis\.FINANCEIRO_VERSAO\s*=\s*(?<json>\{[\s\S]*\})\s*;?\s*$/;

const sha256 = (buf) => createHash("sha256").update(buf).digest("hex");
const posix = (p) => p.split(path.sep).join("/");

export function descobrir(raiz) {
  const achados = RAIZ_APP.filter((f) => existsSync(path.join(raiz, f)));
  const andar = (dir) => {
    for (const nome of readdirSync(path.join(raiz, dir)).sort()) {
      if (nome.startsWith(".")) continue;
      const rel = dir ? `${dir}/${nome}` : nome;
      if (statSync(path.join(raiz, rel)).isDirectory()) andar(rel); else achados.push(rel);
    }
  };
  for (const p of PASTAS_APP) if (existsSync(path.join(raiz, p))) andar(p);
  return [...new Set(achados)].sort();
}

export function lerVersao(raiz) {
  const txt = readFileSync(path.join(raiz, "js/versao.js"), "utf8");
  const m = RE_VERSAO.exec(txt);
  if (!m) throw new Error("js/versao.js fora do formato esperado (globalThis.FINANCEIRO_VERSAO = {...};)");
  return { txt, cab: m.groups.cab, dados: JSON.parse(m.groups.json) };
}
export const serializar = (cab, dados) => cab + "globalThis.FINANCEIRO_VERSAO = " + JSON.stringify(dados, null, 2) + ";\n";

function pngDims(arq) {
  const b = readFileSync(arq);
  if (b.length < 24 || !b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return null;
  return [b.readUInt32BE(16), b.readUInt32BE(20)];
}
const semComentarios = (t) => t.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'\\])\/\/[^\n]*/g, "$1");

/** Arquivos locais que `rel` carrega. */
export function referencias(raiz, rel) {
  const txt = readFileSync(path.join(raiz, rel), "utf8");
  if (rel.endsWith(".html")) return [...txt.matchAll(/(?:href|src)="([^"#]+)"/g)].map((m) => m[1]);
  if (rel.endsWith(".css")) return [...txt.matchAll(/url\(\s*['"]?([^'")]+)['"]?\s*\)/g)].map((m) => m[1]).filter((u) => !u.startsWith("data:"));
  if (rel.endsWith(".js")) {
    const t = semComentarios(txt);
    return [
      ...[...t.matchAll(/^\s*(?:import|export)\s[^;]*?from\s+"([^"]+)"/gm)].map((m) => m[1]),
      ...[...t.matchAll(/^\s*import\s+"([^"]+)"/gm)].map((m) => m[1]),
      ...[...t.matchAll(/import\(\s*"([^"]+)"\s*\)/g)].map((m) => m[1]),
      ...[...t.matchAll(/importScripts\(\s*"([^"]+)"\s*\)/g)].map((m) => m[1]),
    ];
  }
  return [];
}

function checarReferencias(raiz, arquivos, cache, r) {
  for (const f of arquivos) {
    if (!/\.(html|js|css)$/.test(f)) continue;
    for (const ref of referencias(raiz, f)) {
      if (ref.startsWith("/") || /^[a-z][a-z0-9+.-]*:/i.test(ref)) { r.erro(`${f}: caminho absoluto ou externo “${ref}” (quebra em subpasta e offline; o app não depende de serviços externos)`); continue; }
      const alvo = path.posix.normalize(path.posix.join(path.posix.dirname(f), ref.split(/[?#]/)[0]));
      if (!existsSync(path.join(raiz, alvo))) r.erro(`${f}: referencia “${ref}”, que não existe`);
      else if (!cache.has(alvo) && alvo !== "sw.js") r.erro(`${f}: referencia “${ref}”, que não está na lista de cache (quebraria offline)`);
    }
  }
}

function checarManifest(raiz, r) {
  let m;
  try { m = JSON.parse(readFileSync(path.join(raiz, "manifest.webmanifest"), "utf8")); } catch (e) { r.erro(`manifest.webmanifest inválido: ${e.message}`); return; }
  for (const c of ["name", "short_name", "start_url", "scope", "display", "icons"]) if (!m[c]) r.erro(`manifest: falta “${c}”`);
  if (m.short_name && m.short_name.length > 12) r.erro(`manifest: short_name com ${m.short_name.length} caracteres (o Android corta acima de 12)`);
  if (m.display && !["standalone", "fullscreen", "minimal-ui"].includes(m.display)) r.erro("manifest: display não abre como aplicativo");
  const base = "https://exemplo.invalid/repo/app/manifest.webmanifest";
  const escopo = new URL(m.scope || "./", base).href, inicio = new URL(m.start_url || "", base).href;
  if (escopo !== "https://exemplo.invalid/repo/app/") r.erro('manifest: scope deve ser a pasta do app ("./")');
  if (!inicio.startsWith(escopo)) r.erro("manifest: start_url fora do scope");
  if ("id" in m) r.erro("manifest: não use “id” — a identidade do app instalado é a pasta do app (start_url sem #) e não pode mudar");
  const tem = { a192: false, a512: false, mask: false };
  for (const ic of m.icons || []) {
    const arq = path.join(raiz, ic.src || "");
    if (!ic.src || ic.src.startsWith("/") || !existsSync(arq)) { r.erro(`manifest: ícone “${ic.src}” não existe`); continue; }
    const d = pngDims(arq);
    if (!d) { r.erro(`manifest: ${ic.src} não é PNG válido`); continue; }
    if (`${d[0]}x${d[1]}` !== String(ic.sizes)) r.erro(`manifest: ${ic.src} tem ${d[0]}x${d[1]}, mas declara ${ic.sizes}`);
    const fins = String(ic.purpose || "any").split(/\s+/);
    if (d[0] >= 192 && fins.includes("any")) tem.a192 = true;
    if (d[0] >= 512 && fins.includes("any")) tem.a512 = true;
    if (fins.includes("maskable")) tem.mask = true;
  }
  if (!tem.a192) r.erro("manifest: falta ícone 192x192 (any)");
  if (!tem.a512) r.erro("manifest: falta ícone 512x512 (any)");
  if (!tem.mask) r.aviso("manifest: falta ícone adaptável (maskable)");
  const at = path.join(raiz, "assets/icons/apple-touch-icon.png");
  if (existsSync(at) && String(pngDims(at)) !== "180,180") r.aviso("apple-touch-icon.png não tem 180x180");
  r.certo(`manifest: ${m.name} · ${m.display} · scope ${m.scope} · start_url ${m.start_url} · sem id`);
}

function checarIndex(raiz, r) {
  const html = readFileSync(path.join(raiz, "index.html"), "utf8");
  if (!html.includes('<meta name="aplicativo" content="financeiro.gestao">')) r.erro("index.html: falta a marca <meta name=\"aplicativo\" content=\"financeiro.gestao\"> (usada pelo service worker e pela autocorreção)");
  const csp = /http-equiv="Content-Security-Policy"\s+content="([^"]+)"/.exec(html);
  if (!csp) r.erro("index.html: falta a Content-Security-Policy");
  else {
    if (/unsafe-inline|unsafe-eval/.test(csp[1])) r.erro("index.html: a CSP não pode ter unsafe-inline/unsafe-eval");
    for (const d of ["default-src 'self'", "script-src 'self'", "connect-src 'self'", "object-src 'none'"]) if (!csp[1].includes(d)) r.erro(`index.html: a CSP precisa de ${d}`);
  }
  if (/<script(?![^>]*\bsrc=)[^>]*>/.test(html)) r.erro("index.html: script embutido (inline) não é permitido");
  if (/\sstyle="/.test(html) || /<style[\s>]/.test(html)) r.erro("index.html: estilo embutido (inline) não é permitido");
  if (!r.erros.some((e) => e.startsWith("index.html"))) r.certo("index.html: marca do app, CSP estrita, sem script/estilo embutido");
}

function checarSW(raiz, r) {
  const c = semComentarios(readFileSync(path.join(raiz, "sw.js"), "utf8"));
  const regras = [
    [c.includes('importScripts("js/versao.js")'), "sw.js precisa carregar js/versao.js (fonte única da versão)"],
    [/PREFIXO\s*=\s*"financeiro-gestao-v"/.test(c) && c.includes("CACHE = PREFIXO + V.versao"), 'sw.js: o cache precisa se chamar "financeiro-gestao-v<versão>"'],
    [c.includes("V.integridade"), "sw.js precisa conferir o SHA-256 de cada arquivo"],
    [!/indexedDB|deleteDatabase/.test(c), "sw.js NÃO pode acessar o IndexedDB"],
    [!/localStorage|sessionStorage/.test(c), "sw.js não pode usar localStorage/sessionStorage"],
    [c.includes('c.match("index.html")') && c.includes('r.mode === "navigate"'), "sw.js precisa responder navegações offline com o index.html"],
    [c.includes("u.pathname.startsWith(RAIZ)"), "sw.js só pode responder pedidos dentro da pasta do app (convive com outro app na mesma origem)"],
    [[...c.matchAll(/caches\.delete\(([^)]*)\)/g)].every((m) => m[1].trim() === "CACHE"), "sw.js só pode apagar o cache da PRÓPRIA instalação (nunca versões antigas nem caches de outro app)"],
    [!/caches\.keys\(\)/.test(c), "sw.js não deve percorrer os caches da origem (outro app usa a mesma origem)"],
  ];
  for (const [ok, msg] of regras) if (!ok) r.erro(msg);
  for (const m of c.matchAll(/skipWaiting\(/g)) if (!c.slice(Math.max(0, m.index - 120), m.index).includes("pular-espera")) r.erro("sw.js: skipWaiting fora do pedido da página (atualizaria sem a cópia de segurança)");
  if (!r.erros.some((e) => e.startsWith("sw.js"))) r.certo("sw.js: cache por versão, SHA-256, fallback offline, escopo próprio, sem IndexedDB, ativação só a pedido, sem apagar versões");
}

async function checarVersao(raiz, dados, r) {
  if (!/^\d+\.\d+\.\d+$/.test(dados.versao || "")) r.erro(`versao.js: versão “${dados.versao}” não é MAJOR.MINOR.PATCH`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dados.data || "")) r.erro("versao.js: data precisa ser AAAA-MM-DD");
  if (!Array.isArray(dados.alteracoes) || !dados.alteracoes.length) r.erro("versao.js: lista “alteracoes” vazia");
  const M = await import(pathToFileURL(path.join(raiz, "js/data/migracoes.js")).href + `?t=${Date.now()}`);
  const nums = M.MIGRACOES.map((m) => m.versao);
  if (nums.some((n, i) => n !== i + 1)) r.erro(`migracoes.js: migrações precisam ser numeradas 1..N, em ordem e sem buracos (achadas ${nums.join(",")})`);
  if (dados.banco !== M.versaoNativa()) r.erro(`versao.js: banco=${dados.banco}, mas migracoes.js define a versão nativa ${M.versaoNativa()} (mudar a estrutura exige migração)`);
  if (dados.schema !== M.versaoLogica()) r.erro(`versao.js: schema=${dados.schema}, mas migracoes.js define ${M.versaoLogica()}`);
  const fonte = semComentarios(readFileSync(path.join(raiz, "js/data/migracoes.js"), "utf8"));
  if (/deleteObjectStore|deleteIndex|deleteDatabase|\.clear\(\)|limpar\(\)/.test(fonte)) r.erro("migracoes.js: migração destrutiva (apagar loja, índice, banco ou dados) não é permitida");
  const log = path.join(raiz, "docs/CHANGELOG.md");
  if (!existsSync(log) || !readFileSync(log, "utf8").includes(`## ${dados.versao}`)) r.aviso(`docs/CHANGELOG.md sem a seção "## ${dados.versao}"`);
  if (!r.erros.some((e) => /^(versao|migracoes)\.js/.test(e))) r.certo(`versão ${dados.versao} (${dados.data}) · banco nativo v${dados.banco} · schema v${dados.schema} · ${nums.length} migração(ões)`);
}

export async function construir({ raiz, verificar = false }) {
  const r = { erros: [], avisos: [], ok: [], erro(m) { this.erros.push(m); }, aviso(m) { this.avisos.push(m); }, certo(m) { this.ok.push(m); } };
  let v;
  try { v = lerVersao(raiz); } catch (e) { r.erro(`js/versao.js: ${e.message}`); return r; }
  const achados = descobrir(raiz);
  for (const f of RAIZ_APP) if (!achados.includes(f)) r.erro(`${f} não existe`);
  const arquivos = achados.filter((f) => !FORA_DO_CACHE.has(f));
  const novos = { ...v.dados, arquivos, integridade: Object.fromEntries(arquivos.filter((f) => !SEM_HASH.has(f)).map((f) => [f, sha256(readFileSync(path.join(raiz, f)))])) };
  const txt = serializar(v.cab, novos);
  if (verificar) {
    const faltando = arquivos.filter((f) => !(v.dados.arquivos || []).includes(f)), sobrando = (v.dados.arquivos || []).filter((f) => !arquivos.includes(f));
    if (faltando.length) r.erro("arquivos do app fora da lista de cache: " + faltando.join(", "));
    if (sobrando.length) r.erro("lista de cache cita arquivos que não existem: " + sobrando.join(", "));
    if (txt !== v.txt) {
      const mudou = Object.keys(novos.integridade).filter((f) => (v.dados.integridade || {})[f] !== novos.integridade[f]);
      r.erro("js/versao.js desatualizado (rode: node tools/construir.mjs)" + (mudou.length ? ` — hash diferente: ${mudou.join(", ")}` : ""));
    }
  } else if (txt !== v.txt) writeFileSync(path.join(raiz, "js/versao.js"), txt);
  if (!r.erros.length) r.certo(`lista de cache: ${arquivos.length} arquivos; SHA-256 de ${Object.keys(novos.integridade).length}`);
  checarReferencias(raiz, achados, new Set(arquivos), r);
  checarManifest(raiz, r);
  checarIndex(raiz, r);
  checarSW(raiz, r);
  await checarVersao(raiz, novos, r);
  const bytes = achados.reduce((t, f) => t + statSync(path.join(raiz, f)).size, 0);
  r.medidas = { versao: novos.versao, arquivos: achados.length, bytes };
  return r;
}

function markdown(r, verificar) {
  const l = [`# Build — FINANCEIRO.GESTÃO ${r.medidas ? r.medidas.versao : "?"}`, "", `Modo: ${verificar ? "verificação" : "geração"} · **${r.erros.length ? "REPROVADO" : "APROVADO"}** (${r.erros.length} erro(s), ${r.avisos.length} aviso(s))`, ""];
  for (const [t, xs] of [["Erros", r.erros], ["Avisos", r.avisos], ["Conferido", r.ok]]) if (xs.length) l.push(`## ${t}`, "", ...xs.map((x) => `- ${x}`), "");
  if (r.medidas) l.push(`Arquivos do app: ${r.medidas.arquivos} · ${(r.medidas.bytes / 1024).toFixed(1)} KB`);
  return l.join("\n");
}

async function principal(argv) {
  const a = { verificar: argv.includes("--verificar"), quieto: argv.includes("--quieto"), raiz: path.resolve(path.dirname(fileURLToPath(import.meta.url)), ".."), relatorio: null };
  const i = argv.indexOf("--raiz"); if (i >= 0) { if (!argv[i + 1]) { console.error("--raiz precisa de uma pasta"); return 2; } a.raiz = path.resolve(argv[i + 1]); }
  const j = argv.indexOf("--relatorio"); if (j >= 0) a.relatorio = argv[j + 1];
  if (!existsSync(a.raiz)) { console.error(`pasta inexistente: ${a.raiz}`); return 2; }
  const r = await construir(a);
  const texto = markdown(r, a.verificar);
  if (a.relatorio) writeFileSync(a.relatorio, texto + "\n");
  if (!a.quieto || r.erros.length) console.log(texto);
  return r.erros.length ? 1 : 0;
}

if (process.argv[1] && posix(path.resolve(process.argv[1])) === posix(fileURLToPath(import.meta.url))) process.exitCode = await principal(process.argv.slice(2));
