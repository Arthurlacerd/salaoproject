// 11.10.6 (B5): as cores do tema escuro nascem num ÚNICO bloco de tokens html[data-theme="dark"] em css/ds11.css
// (seção 12); as regras escuras de css/style.css, css/style8.css e css/ds11.css só consomem tokens.
// Análise estática do CSS (sem navegador): seletores, declarações e valores, sem comentários.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const ARQUIVOS = ["css/style.css", "css/style8.css", "css/ds11.css"];
const BLOCO = 'html[data-theme="dark"]';
/** Regras { arquivo, seletor, corpo } (regras dentro de @media incluídas), sem comentários. */
function regras(arquivo, texto = readFileSync(path.join(RAIZ, arquivo), "utf8")) {
  const css = texto.replace(/\/\*[\s\S]*?\*\//g, ""), out = [], re = /([^{}]+)\{([^{}]*)\}/g; let m;
  while ((m = re.exec(css))) out.push({ arquivo, seletor: m[1].trim().replace(/\s+/g, " "), corpo: m[2] });
  return out;
}
const escuras = (rs) => rs.filter((r) => r.seletor.includes(BLOCO));
/** Valores fixos de cor numa declaração: #hex, rgb()/rgba()/hsl()/hsla() e nomes (white/black). As imagens SVG em
 *  data: URI não podem usar var() e ficam de fora (o traço é o mesmo valor de --color-text). */
const fixos = (corpo) => (corpo.replace(/url\([^)]*\)/g, "url(…)").match(/#[0-9a-fA-F]{3,8}\b|\b(rgba?|hsla?)\(|\b(white|black)\b/g) || []);
const todas = ARQUIVOS.flatMap((f) => regras(f));

test("um único bloco de tokens do tema escuro, em css/ds11.css", () => {
  const blocos = todas.filter((r) => r.seletor === BLOCO);
  assert.deepEqual(blocos.map((r) => r.arquivo), ["css/ds11.css"], "bloco html[data-theme=\"dark\"] fora do ds11.css ou repetido");
  // nenhuma outra regra do escuro define tokens (variáveis CSS)
  const outras = escuras(todas).filter((r) => r.seletor !== BLOCO && /(^|;)\s*--[\w-]+\s*:/.test(r.corpo));
  assert.deepEqual(outras.map((r) => `${r.arquivo}: ${r.seletor}`), []);
});

test("nenhuma cor fixa nas regras do tema escuro (style8.css, style.css e ds11.css): só tokens", () => {
  const achados = escuras(todas).filter((r) => r.seletor !== BLOCO).flatMap((r) => fixos(r.corpo).map((v) => `${r.arquivo}: ${r.seletor.slice(0, 80)} → ${v}`));
  assert.deepEqual(achados, []);
});

test("o bloco central define os tokens que as regras escuras consomem (nenhum var() do escuro sem definição)", () => {
  const bloco = todas.find((r) => r.seletor === BLOCO).corpo, definidos = new Set([...bloco.matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1]));
  // tokens definidos no claro (:root) também valem no escuro
  for (const r of todas) if (r.seletor === ":root") for (const m of r.corpo.matchAll(/(--[\w-]+)\s*:/g)) definidos.add(m[1]);
  for (const v of ["--accent", "--accent-dark"]) definidos.add(v); // definidos também pelo app (cor principal configurável)
  const usados = escuras(todas).flatMap((r) => [...r.corpo.matchAll(/var\((--[\w-]+)/g)].map((m) => `${m[1]} (${r.arquivo}: ${r.seletor.slice(0, 60)})`));
  assert.deepEqual(usados.filter((u) => !definidos.has(u.split(" ")[0])), []);
  // os papéis próprios do escuro e o coral do B4 continuam centralizados
  for (const t of ["--color-field", "--color-field-border", "--color-control", "--color-surface-raised", "--color-neutral", "--color-text-secondary", "--color-link", "--color-link-danger", "--color-on-accent", "--color-title-accent", "--color-icon-accent", "--color-active-border"]) assert.ok(definidos.has(t), t);
});

test("B4 preservado: o perigo do escuro é o coral #ff8a5c, token próprio, distinto do rosa dos links", () => {
  const bloco = todas.find((r) => r.seletor === BLOCO).corpo, valor = (t) => (bloco.match(new RegExp(t + "\\s*:\\s*([^;]+);")) || [])[1]?.trim();
  assert.equal(valor("--color-link-danger"), "#ff8a5c");
  assert.equal(valor("--color-link"), "#ffb3c4");
  const perigo = escuras(todas).find((r) => /\.text-link\.text-link-danger/.test(r.seletor));
  assert.match(perigo.corpo, /color:\s*var\(--color-link-danger\)/);
  // o token global --state-bad não é usado pelo perigo no escuro
  assert.doesNotMatch(perigo.corpo, /--state-bad/);
});

test("a varredura reconhece valores fixos e ignora data: URI (controle do próprio teste)", () => {
  const rs = regras("x.css", `html[data-theme="dark"] .a { color: #fff; } html[data-theme="dark"] .b { background: rgba(0,0,0,.5); }
    html[data-theme="dark"] .c { background-image: url("data:image/svg+xml,%3Csvg stroke='%23f4edeb'%3E"); color: var(--x); }
    @media (max-width: 10px) { html[data-theme="dark"] .d { border-color: white; } } .e { color: #000; }`);
  assert.deepEqual(escuras(rs).map((r) => fixos(r.corpo).length), [1, 1, 0, 1]);
});
