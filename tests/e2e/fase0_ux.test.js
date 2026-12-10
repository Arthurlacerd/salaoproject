// 11.10.1 — Fase 0 da auditoria UX/UI. Regressão de dois defeitos, em Chromium:
//  C1: no celular (≤ 760 px) as tabelas responsivas viram cartões e TODOS os valores ficam dentro da área visível
//      (antes, a regra antiga `.table-wrap table { min-width: 560px }` empurrava os valores para fora, numa rolagem
//      interna que o teste responsivo da página não via). No desktop a tabela continua tabela, com cabeçalho.
//  AC1: no tema escuro, contraste ≥ 4,5:1 (WCAG 2.2 1.4.3) nos elementos que estavam reprovados: item ativo do menu
//      lateral e da barra inferior; selo de data e subtítulo do topo de Hoje; badges Confirmado e
//      Parcial. Também ficam protegidos o item ativo da folha "Mais" e a tag VIP (já passavam). No tema claro, os mesmos
//      elementos continuam ≥ 4,5:1.
// Capturas em tests/e2e/saida/telas/ (fora do git) para revisão visual.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { mkdirSync } from "node:fs";
import { semNavegador, versaoAtual, servidor, navegador, abrir, configurarAdmin, limpar, SAIDA } from "./_ambiente.js";

let dir, srv, nav, ctx, page;
const T = (nome, fn) => test(nome, { skip: semNavegador }, fn);
const HOJE = "2026-12-10";

/** Dados que fazem aparecer todos os elementos verificados: um atendimento Confirmado e um Parcial hoje, uma cliente VIP
 *  (≥ R$ 1.000 recebidos), recebimentos no ano, uma despesa e um serviço. Gravados pelas funções do próprio app. */
async function semearFase0(p, hoje) {
  await p.evaluate(async (h) => {
    const Cli = await import("./js/data/clientes.js"), Ag = await import("./js/data/agenda.js"), Fin = await import("./js/data/financeiro.js"), Srv = await import("./js/data/servicos.js");
    await Srv.salvar({ nome: "Coloração completa", categoria: "Cabelo", duracao_min: 120, preco_centavos: 22000, ativo: true });
    const a = await Cli.salvar({ nome: "Ana Paula Ferreira Teste", telefone: "(11) 98877-1122" });
    const b = await Cli.salvar({ nome: "Beatriz Santos Teste", telefone: "(11) 97766-2233" });
    const novo = (cid, hora, valor) => Ag.salvar({ cliente_id: cid, data: h, horario_agendado: hora, duracao_min: 60, servico: "Coloração completa", valor_centavos: valor, forma_pagamento: "Pix" });
    const vip = await novo(a, "08:00", 120000); for (const s of ["Confirmado", "Em atendimento", "Realizado"]) await Ag.mudarStatus(vip, s);
    await Fin.registrarPagamento(vip, "recebimento", 120000, "Pix", h);
    const parcial = await novo(b, "10:00", 22000); for (const s of ["Confirmado", "Em atendimento", "Realizado"]) await Ag.mudarStatus(parcial, s);
    await Fin.registrarPagamento(parcial, "recebimento", 5000, "Crédito", h);
    const conf = await novo(b, "21:00", 9000); await Ag.mudarStatus(conf, "Confirmado");
    await Fin.salvarDespesa({ descricao: "Produtos de coloração", categoria: "Produtos e materiais", data: h, valor_centavos: 4800, forma_pagamento: "Pix" });
  }, hoje);
}
const tema = (t) => page.evaluate(async (v) => { const D = await import("./js/data/database.js"); await D.definirConfig("tema", v); }, t);
async function ir(rota) { // passa por uma rota neutra e marca o conteúdo: só vale a tela desenhada DEPOIS da navegação
  await page.evaluate(() => { location.hash = "#/fase0-neutra"; }); await page.waitForSelector("#vista .empty-state", { timeout: 15000 });
  await page.evaluate(() => document.querySelectorAll("#vista > *").forEach((e) => e.setAttribute("data-anterior", "")));
  await page.goto(srv.url + "#/" + rota); await page.waitForSelector("#vista > *:not(.skeleton):not([data-anterior])", { timeout: 15000 });
  await page.addStyleTag({ content: "*,*::before,*::after{transition:none!important;animation:none!important}" }); // leitura sem transição
}

before(async () => {
  if (semNavegador) return;
  dir = versaoAtual(); srv = await servidor(dir); nav = await navegador();
  ctx = await nav.newContext({ viewport: { width: 390, height: 844 }, timezoneId: "America/Sao_Paulo", locale: "pt-BR" });
  page = await ctx.newPage(); await page.clock.setFixedTime(new Date(HOJE + "T12:00:00-03:00"));
  await abrir(page, srv.url); await configurarAdmin(page); await semearFase0(page, HOJE);
  mkdirSync(path.join(SAIDA, "telas"), { recursive: true });
});
after(async () => { if (semNavegador) return; await nav.close(); await srv.fechar(); limpar(dir); });

// ----------------------------------------------------------------- C1 -----------------------------------------------
const TABELAS = ["clientes", "servicos", "despesas", "usuarios", "financeiro?p=ano&aba=recebimentos"];
/** Para cada tabela responsiva: rolagem interna do contêiner e células (rótulo + valor) fora da área visível. */
const medirTabelas = () => page.evaluate(() => [...document.querySelectorAll("#vista .table-wrap")].map((w) => {
  const t = w.querySelector("table.responsive-table"), cw = w.getBoundingClientRect(), vw = document.documentElement.clientWidth;
  const fora = t ? [...t.querySelectorAll("tbody td")].filter((td) => td.textContent.trim()).filter((td) => {
    const r = td.getBoundingClientRect(); return r.right > Math.min(cw.right, vw) + 1 || r.left < Math.max(cw.left, 0) - 1;
  }).map((td) => `${td.dataset.label || "ações"}="${td.textContent.trim().slice(0, 24)}"`) : [];
  return { responsiva: !!t, linhas: t ? t.querySelectorAll("tbody tr").length : 0, rolagemInterna: w.scrollWidth - w.clientWidth, cabecalhoVisivel: !!t && getComputedStyle(t.querySelector("thead")).display !== "none", fora };
}));

for (const largura of [320, 375, 390, 430, 699, 760]) T(`C1 ${largura}px: valores das tabelas responsivas visíveis, sem rolagem interna`, async () => {
  await tema("claro"); await page.setViewportSize({ width: largura, height: 844 }); const falhas = [];
  for (const r of TABELAS) {
    await ir(r); const ts = await medirTabelas();
    assert.ok(ts.some((t) => t.responsiva && t.linhas > 0), `${r}: nenhuma tabela responsiva com linhas (dados de teste?)`);
    for (const t of ts.filter((x) => x.responsiva)) {
      if (t.rolagemInterna > 1) falhas.push(`${r}: rolagem interna de ${t.rolagemInterna}px`);
      if (t.fora.length) falhas.push(`${r}: fora da área visível: ${t.fora.slice(0, 4).join(", ")}`);
      if (t.cabecalhoVisivel) falhas.push(`${r}: cabeçalho da tabela visível no modo cartão`);
    }
    if (largura === 390) await page.screenshot({ path: path.join(SAIDA, "telas", `fase0-${largura}-${r.split("?")[0]}.png`), fullPage: true });
  }
  assert.deepEqual(falhas, []);
});
T("C1 1280px: no desktop a tabela continua tabela (cabeçalho visível)", async () => {
  await tema("claro"); await page.setViewportSize({ width: 1280, height: 900 });
  for (const r of TABELAS) { await ir(r); for (const t of (await medirTabelas()).filter((x) => x.responsiva)) {
    assert.equal(t.cabecalhoVisivel, true, `${r}: cabeçalho escondido no desktop`); } } // no desktop a rolagem própria da tabela larga continua permitida
});

// ----------------------------------------------------------------- AC1 ----------------------------------------------
/** Contraste WCAG entre a cor do texto e o primeiro fundo opaco (o próprio elemento ou um ancestral). Aceita rgb()/rgba()
 *  e color(srgb …), que é como o Chromium devolve cores vindas de color-mix(). */
const contrastes = (seletores) => page.evaluate((sels) => {
  const cor = (s) => { let m = s.match(/^rgba?\(([^)]+)\)/); if (m) { const v = m[1].split(/[ ,/]+/).filter(Boolean).map(Number); return { c: v.slice(0, 3).map((x) => x / 255), a: v[3] ?? 1 }; }
    m = s.match(/^color\(srgb ([^)]+)\)/); if (m) { const v = m[1].split(/[ /]+/).filter(Boolean).map(Number); return { c: v.slice(0, 3), a: v[3] ?? 1 }; } throw new Error("cor não reconhecida: " + s); };
  const lum = ({ c }) => c.map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
  const fundo = (e) => { for (let x = e; x; x = x.parentElement) { const b = cor(getComputedStyle(x).backgroundColor); if (b.a >= 0.99) return b; } return cor(getComputedStyle(document.documentElement).backgroundColor); };
  const out = {}; for (const s of sels) { const e = document.querySelector(s); if (!e) { out[s] = null; continue; }
    const a = lum(cor(getComputedStyle(e).color)), b = lum(fundo(e)); out[s] = Math.round(((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)) * 100) / 100; }
  return out;
}, seletores);
const HOJE_SEL = [".dash-hero .eyebrow", ".dash-hero .muted", ".badge-at-confirmado", ".badge-pg-parcial"];
async function verificar(t, largura, rota, sels, extra) {
  await tema(t); await page.setViewportSize({ width: largura, height: largura < 768 ? 844 : 900 }); await ir(rota);
  if (extra) await extra();
  const r = await contrastes(sels), falhas = [];
  for (const [s, v] of Object.entries(r)) { if (v == null) falhas.push(`${s}: elemento não encontrado`); else if (v < 4.5) falhas.push(`${s}: ${v}:1`); }
  await page.screenshot({ path: path.join(SAIDA, "telas", `fase0-${t}-${largura}-${rota.replace(/\W+/g, "_")}.png`) });
  assert.deepEqual(falhas, [], `${t} ${largura}px #/${rota}: contraste abaixo de 4,5:1`);
}
for (const t of ["escuro", "claro"]) {
  T(`AC1 ${t} 1280px: menu lateral ativo, topo de Hoje e badges com contraste ≥ 4,5:1`, () => verificar(t, 1280, "hoje", [".sidebar .nav-link.active", ...HOJE_SEL]));
  T(`AC1 ${t} 390px: barra inferior ativa, topo de Hoje e badges com contraste ≥ 4,5:1`, () => verificar(t, 390, "hoje", [".bottom-nav .nav-link.active", ...HOJE_SEL]));
  T(`AC1 ${t} 390px: item ativo da folha "Mais" com contraste ≥ 4,5:1`, () => verificar(t, 390, "clientes", ["#folha-mais .sheet-grid .nav-link.active"], async () => { await page.click("#abrir-mais"); await page.waitForSelector("#folha-mais:not([hidden])"); }));
  T(`AC1 ${t} 1280px: tag VIP com contraste ≥ 4,5:1`, () => verificar(t, 1280, "clientes", [".tag-vip"]));
}
