// 11.10.6 — Fase 1 da auditoria UX/UI, bloco B5: tema escuro unificado em tokens.
// No Chromium, com as cores COMPUTADAS:
//  1. cada componente do escuro pinta com o token do bloco central (o token resolvido no <html> é igual à cor do
//     elemento) — se um token sumir, a cor cai no valor inicial e o teste aponta qual;
//  2. B4 preservado: .text-link-danger no escuro = --color-link-danger (coral), ≥ 4,5:1 sobre o fundo real e a ≥ 25°
//     de matiz do rosa dos links; no claro continua --state-bad;
//  3. o claro não recebe tokens do escuro.
// A comparação completa antes × depois (todas as propriedades, 22 rotas, estados) é tools/visual/comparar_tema.mjs.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { semNavegador, versaoAtual, servidor, navegador, abrir, configurarAdmin, limpar, gravarSaida } from "./_ambiente.js";

const HOJE = "2026-12-10";
let dir, srv, nav, ctx, page; const resultado = [];
const T = (nome, fn) => test(nome, { skip: semNavegador }, fn);

before(async () => {
  if (semNavegador) return;
  dir = versaoAtual(); srv = await servidor(dir); nav = await navegador();
  ctx = await nav.newContext({ viewport: { width: 1280, height: 900 }, timezoneId: "America/Sao_Paulo", locale: "pt-BR" });
  page = await ctx.newPage(); await page.clock.setFixedTime(new Date(HOJE + "T14:20:00-03:00"));
  await abrir(page, srv.url); await configurarAdmin(page);
  await page.evaluate(async (h) => {
    const Cli = await import("./js/data/clientes.js"), Ag = await import("./js/data/agenda.js"), Srv = await import("./js/data/servicos.js");
    await Srv.salvar({ nome: "Corte feminino", categoria: "Cabelo", duracao_min: 60, preco_centavos: 9000, ativo: true });
    const c1 = await Cli.salvar({ nome: "Ana Paula Ferreira", telefone: "(11) 98877-1122", data_nascimento: null }), c2 = await Cli.salvar({ nome: "Beatriz Santos", telefone: "(11) 97766-2233", data_nascimento: null });
    await Ag.salvar({ cliente_id: c1, data: h, horario_agendado: "16:00", duracao_min: 60, servico: "Corte feminino", valor_centavos: 9000, forma_pagamento: "Pix" });
    const x = await Ag.salvar({ cliente_id: c2, data: h, horario_agendado: "17:30", duracao_min: 60, servico: "Corte feminino", valor_centavos: 9000, forma_pagamento: "Pix" }); await Ag.mudarStatus(x, "Cancelado");
  }, HOJE);
});
after(async () => { if (semNavegador) return; gravarSaida("fase1_b5_tema_escuro.json", resultado); await nav.close(); await srv.fechar(); limpar(dir); });

const tema = (t) => page.evaluate(async (v) => { const D = await import("./js/data/database.js"); await D.definirConfig("tema", v); }, t);
async function ir(rota) {
  await page.evaluate(() => { location.hash = "#/neutra-b5"; }); await page.waitForSelector("#vista .empty-state", { timeout: 15000 });
  await page.evaluate(() => document.querySelectorAll("#vista > *").forEach((e) => e.setAttribute("data-anterior", "")));
  await page.goto(srv.url + "#/" + rota); await page.waitForSelector("#vista > *:not(.skeleton):not([data-anterior])", { timeout: 15000 });
  await page.addStyleTag({ content: "*,*::before,*::after{transition:none!important;animation:none!important}" });
}
/** Lê [cor do elemento, cor do token resolvido no <html>] para cada [seletor, propriedade, token]. */
const ligar = (casos) => page.evaluate((cs) => {
  const sonda = document.createElement("i"); document.documentElement.appendChild(sonda);
  const resolver = (token) => { sonda.style.color = `var(${token})`; return getComputedStyle(sonda).color; }; // todos os tokens aqui são cores
  const r = cs.map(([sel, prop, token]) => { const e = document.querySelector(sel); return { sel, prop, token, el: e ? getComputedStyle(e).getPropertyValue(prop) : null, tk: resolver(token), definido: getComputedStyle(document.documentElement).getPropertyValue(token).trim() !== "" }; });
  sonda.remove(); return r;
}, casos);

// [rota, seletor, propriedade computada, token]
const CASOS = [
  ["config", "#vista input[type=text], #vista input:not([type])", "background-color", "--color-field"],
  ["config", "#vista input[type=text], #vista input:not([type])", "border-top-color", "--color-field-border"],
  ["usuarios", "#vista select", "background-color", "--color-field"],
  ["config", ".settings-card-heading h2", "color", "--color-title-accent"],
  ["config", ".settings-access-icon", "color", "--color-icon-accent"],
  ["usuarios", "th", "background-color", "--color-surface-raised"],
  ["usuarios", ".field", "color", "--color-text-secondary"],
  ["servicos", "button.text-link:not(.text-link-danger)", "color", "--color-link"],
  ["servicos", ".text-link.text-link-danger", "color", "--color-link-danger"],
  ["agenda", ".segmented", "background-color", "--color-field"],
  ["agenda", ".segmented a:not(.active)", "color", "--color-text-secondary"],
  ["agenda", ".segmented a.active", "border-top-color", "--color-active-border"],
  ["hoje", ".badge-at-cancelado", "background-color", "--color-neutral"],
  ["hoje", ".badge-at-cancelado", "color", "--color-text-secondary"],
  ["hoje", ".act-btn:not(.act-primary)", "background-color", "--color-control"],
  ["hoje", ".act-btn:not(.act-primary)", "border-top-color", "--color-field-border"],
  ["hoje", ".act-primary", "color", "--color-on-accent"],
  ["hoje", ".sidebar .nav-link:not(.active)", "color", "--color-text-secondary"],
  ["hoje", "#vista a.text-link", "color", "--color-link"],
  ["painel", ".chip:not(.active)", "background-color", "--color-control"],
];

for (const w of [1280, 390]) {
  T(`B5 escuro ${w}px: cada componente usa o token do bloco central (inputs, tabela, links, segmentado, selos, ações, chips, Configurações)`, async () => {
    await tema("escuro"); await page.setViewportSize({ width: w, height: w < 768 ? 844 : 900 }); const falhas = [];
    for (const rota of [...new Set(CASOS.map((c) => c[0]))]) {
      await ir(rota);
      for (const r of await ligar(CASOS.filter((c) => c[0] === rota).map((c) => c.slice(1)))) {
        resultado.push({ w, rota, ...r });
        if (!r.definido) falhas.push(`${rota} ${r.token}: token não definido no escuro`);
        else if (r.el == null) falhas.push(`${rota} ${r.sel}: elemento não encontrado`);
        else if (r.el !== r.tk) falhas.push(`${rota} ${r.sel} ${r.prop}: ${r.el} ≠ ${r.token} (${r.tk})`);
      }
    }
    assert.deepEqual(falhas, []);
  });
}

/** Contraste WCAG e matiz, com a cor do texto composta sobre o fundo opaco real. */
const medirPerigo = () => page.evaluate(() => {
  const cor = (s) => { const v = s.match(/[\d.]+/g).map(Number); return [v[0] / 255, v[1] / 255, v[2] / 255, v[3] ?? 1]; };
  const fundo = (e) => { for (let x = e; x; x = x.parentElement) { const b = cor(getComputedStyle(x).backgroundColor); if (b[3] >= 0.999) return b; } return cor(getComputedStyle(document.documentElement).backgroundColor); };
  const lum = (c) => c.slice(0, 3).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
  const razao = (a, b) => { const x = lum(a), y = lum(b); return Math.round(((Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)) * 100) / 100; };
  const matiz = (c) => { const [r, g, b] = c, mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn; if (!d) return 0; const h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; return (h * 60 + 360) % 360; };
  const p = document.querySelector(".text-link.text-link-danger"), l = document.querySelector("button.text-link:not(.text-link-danger)");
  const cp = cor(getComputedStyle(p).color), cl = cor(getComputedStyle(l).color), x = Math.abs(matiz(cp) - matiz(cl)) % 360;
  return { perigo: getComputedStyle(p).color, link: getComputedStyle(l).color, contraste: razao(cp, fundo(p)), distanciaMatiz: Math.round(Math.min(x, 360 - x)) };
});

T("B4 preservado no escuro: Desativar em coral (rgb(255, 138, 92)), ≥ 4,5:1 e ≥ 25° de matiz do link", async () => {
  await tema("escuro"); await page.setViewportSize({ width: 1280, height: 900 }); await ir("servicos");
  const m = await medirPerigo(); resultado.push({ tema: "escuro", ...m });
  assert.equal(m.perigo, "rgb(255, 138, 92)"); assert.equal(m.link, "rgb(255, 179, 196)");
  assert.ok(m.contraste >= 4.5, `contraste ${m.contraste}:1`); assert.ok(m.distanciaMatiz >= 25, `matiz a ${m.distanciaMatiz}°`);
});

T("tema claro: sem tokens do escuro; perigo continua --state-bad (rgb(162, 40, 58)) e o link continua --accent-dark", async () => {
  await tema("claro"); await page.setViewportSize({ width: 1280, height: 900 }); await ir("servicos");
  const r = await page.evaluate(() => { const cs = getComputedStyle(document.documentElement);
    return { escuro: ["--color-field", "--color-link", "--color-link-danger", "--color-neutral", "--color-text-secondary", "--color-active-border"].filter((t) => cs.getPropertyValue(t).trim() !== ""), colorScheme: cs.colorScheme,
      perigo: getComputedStyle(document.querySelector(".text-link.text-link-danger")).color }; });
  resultado.push({ tema: "claro", ...r });
  assert.deepEqual(r.escuro, [], "tokens do escuro definidos no claro"); assert.notEqual(r.colorScheme, "dark");
  assert.equal(r.perigo, "rgb(162, 40, 58)");
  const m = await medirPerigo(); assert.ok(m.contraste >= 4.5, `claro: perigo ${m.contraste}:1`);
  await ir("config"); // o campo do claro não recebe o fundo de campo do escuro
  assert.notEqual(await page.evaluate(() => getComputedStyle(document.querySelector("#vista input")).backgroundColor), "rgb(31, 27, 25)");
});
