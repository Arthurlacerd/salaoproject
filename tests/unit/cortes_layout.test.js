// 11.11.0 (B7/R2): os cortes de layout do app são três — celular até 699 px, tablet 700–1099 px, desktop a partir de
// 1100 px — em css/style.css, css/style8.css e css/ds11.css. Única exceção consciente: as tabelas responsivas viram
// cartões até 760 px desde a Fase 0 (C1), então as regras de tabela usam 760/761 px. Análise estática (sem navegador).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const ARQUIVOS = ["css/style.css", "css/style8.css", "css/ds11.css"];
/** Blocos @media { condição, seletores[] } de um arquivo, sem comentários. */
function medias(arquivo, texto = readFileSync(path.join(RAIZ, arquivo), "utf8")) {
  const css = texto.replace(/\/\*[\s\S]*?\*\//g, ""), out = [];
  for (let i = css.indexOf("@media"); i >= 0; i = css.indexOf("@media", i + 1)) {
    const abre = css.indexOf("{", i); let n = 1, j = abre + 1;
    for (; j < css.length && n; j++) { if (css[j] === "{") n++; else if (css[j] === "}") n--; }
    const corpo = css.slice(abre + 1, j - 1), seletores = [...corpo.matchAll(/([^{}]+)\{[^{}]*\}/g)].map((m) => m[1].trim().replace(/\s+/g, " "));
    out.push({ arquivo, condicao: css.slice(i + 6, abre).trim().replace(/\s+/g, " "), seletores });
  }
  return out;
}
const todas = ARQUIVOS.flatMap((f) => medias(f));
const larguras = (c) => [...c.matchAll(/(min|max)-width:\s*(\d+)px/g)].map((m) => `${m[1]}-width-${m[2]}`);
// seletor "de tabela": só tabelas responsivas, o contêiner de rolagem e o painel que o contém (sombra de rolagem)
const deTabela = (s) => s.split(/,(?![^(]*\))/).every((p) => /\.responsive-table|\.table-wrap/.test(p));

test("nenhum corte híbrido: 761/1100 como fim de faixa, 700 como fim do celular, 699 como início do tablet", () => {
  const ruins = todas.filter((m) => larguras(m.condicao).some((l) => ["max-width-1100", "max-width-700", "min-width-699", "max-width-761", "min-width-1099"].includes(l)));
  assert.deepEqual(ruins.map((m) => `${m.arquivo}: @media ${m.condicao}`), []);
});

test("celular/tablet/desktop: os limites de modo são só 699/700 e 1099/1100 (fora as tabelas)", () => {
  const MODO = new Set(["max-width-699", "min-width-700", "max-width-1099", "min-width-1100"]);
  // os demais números (1500, 1040, 960, 850, 720, 560, 480, 429/430, 420, 380, 360, 359) são ajustes de componente
  const COMPONENTE = /^(max|min)-width-(1500|1040|960|850|720|560|480|429|420|380|360|359)$/;
  const fora = todas.filter((m) => !m.seletores.every(deTabela)).flatMap((m) => larguras(m.condicao).filter((l) => !MODO.has(l) && !COMPONENTE.test(l)).map((l) => `${m.arquivo}: @media ${m.condicao} (${l})`));
  assert.deepEqual(fora, []);
});

test("760/761 px só em regras de tabela (modo cartão da Fase 0 e tabela compacta do tablet)", () => {
  const com760 = todas.filter((m) => /(max-width:\s*760px|min-width:\s*761px)/.test(m.condicao));
  assert.ok(com760.length >= 3, "as regras de tabela em 760/761 px existem (cartões e tablet)");
  const naoTabela = com760.flatMap((m) => m.seletores.filter((s) => !deTabela(s)).map((s) => `${m.arquivo}: @media ${m.condicao} → ${s}`));
  assert.deepEqual(naoTabela, []);
  // e o modo cartão continua até 760 px (C1): cabeçalho escondido e células em bloco
  const cartao = com760.find((m) => m.arquivo === "css/style8.css" && m.condicao.includes("max-width: 760px"));
  assert.ok(cartao && cartao.seletores.some((s) => s.includes(".responsive-table thead")), "style8.css: .responsive-table thead no bloco de 760 px");
});

test("auto-controle: o analisador acha os blocos de @media e reconhece um corte híbrido", () => {
  const m = medias("x.css", "/* c */ @media (min-width: 761px) and (max-width: 1100px) { .a { x: 1 } .b, .c { y: 2 } } @media (max-width: 760px) { .responsive-table td { z: 3 } }");
  assert.deepEqual(m.map((x) => [x.condicao, x.seletores]), [["(min-width: 761px) and (max-width: 1100px)", [".a", ".b, .c"]], ["(max-width: 760px)", [".responsive-table td"]]]);
  assert.deepEqual(larguras(m[0].condicao), ["min-width-761", "max-width-1100"]);
  assert.equal(deTabela(".panel:has(> .table-wrap:only-child)::before"), true);
  assert.equal(deTabela(".page-heading, .responsive-table td"), false);
});
