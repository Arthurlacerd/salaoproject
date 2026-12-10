// 11.10.3 — Fase 1 da auditoria UX/UI, bloco B3 (R3, R4, H5, A7). Regressão, em Chromium, do reflow com dados
// realistas (nomes e valores longos, dia com 6 atendimentos) nas 10 larguras da auditoria:
//  - nenhuma rolagem horizontal da página nas rotas cobertas;
//  - nenhum texto passando da borda de campos, atalhos (tiles) e indicadores (KPIs);
//  - nenhuma palavra partida no meio nesses componentes (antes: "PENDÊNCI AS", "ANIVERSÁ RIOS", "atualizaçã o");
//  - Agenda › Pendências: o texto explicativo com o mesmo recuo do título e o contador na linha do título.
// Capturas em tests/e2e/saida/telas/ (fora do git) para revisão visual.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { mkdirSync } from "node:fs";
import { semNavegador, versaoAtual, servidor, navegador, abrir, configurarAdmin, limpar, gravarSaida, SAIDA } from "./_ambiente.js";

const LARGURAS = [320, 375, 390, 430, 760, 768, 1024, 1280, 1440, 1920];
const ROTAS = ["hoje", "agenda", "atendimentos", "atendimento/novo", "financeiro", "financeiro?aba=recebimentos", "financeiro?aba=pendencias", "painel", "manutencao", "config"];
const HOJE = "2026-12-10";
let dir, srv, nav, ctx, page; const resultado = [];
const T = (nome, fn) => test(nome, { skip: semNavegador }, fn);

/** Dados realistas (mesmos da auditoria): 8 clientes, 7 serviços, dia com 6 atendimentos, pendências e despesas. */
async function semearRico(p) {
  await p.evaluate(async (h) => {
    const Cli = await import("./js/data/clientes.js"), Ag = await import("./js/data/agenda.js"), Fin = await import("./js/data/financeiro.js"), Srv = await import("./js/data/servicos.js"), U = await import("./js/data/usuarios.js");
    const servs = [["Corte feminino","Cabelo",60,9000],["Coloração completa","Cabelo",120,22000],["Escova modelada","Cabelo",45,6000],["Manicure","Unhas",40,3500],["Pedicure","Unhas",50,4500],["Design de sobrancelhas","Estética",30,4000],["Hidratação profunda","Cabelo",60,12000]];
    for (const [nome,categoria,duracao_min,preco_centavos] of servs) await Srv.salvar({ nome, categoria, duracao_min, preco_centavos, ativo: true });
    const cl = [["Ana Paula Ferreira","(11) 98877-1122","1990-12-10"],["Beatriz Santos","(11) 97766-2233",null],["Carla Mendes de Oliveira Albuquerque","(11) 96655-3344","1985-03-02"],["Daniela Rocha","(11) 95544-4455",null],["Eduarda Lima","(11) 94433-5566","1999-07-21"],["Fernanda Costa","(11) 93322-6677",null],["Gabriela Martins","(11) 92211-7788",null],["Helena Souza","(11) 91100-8899",null]];
    const ids = []; for (const [nome, telefone, data_nascimento] of cl) ids.push(await Cli.salvar({ nome, telefone, data_nascimento }));
    const novo = (c, d, hr, srv, v, dur = 60) => Ag.salvar({ cliente_id: ids[c], data: d, horario_agendado: hr, duracao_min: dur, servico: srv, valor_centavos: v, forma_pagamento: "Pix" });
    const st = async (id, ...ss) => { for (const s of ss) await Ag.mudarStatus(id, s); };
    // hoje
    let a = await novo(0, h, "08:00", "Coloração completa", 120000, 120); await st(a, "Confirmado", "Em atendimento", "Realizado"); await Fin.registrarPagamento(a, "recebimento", 120000, "Pix", h);
    a = await novo(1, h, "10:30", "Coloração completa", 22000, 90); await st(a, "Confirmado", "Em atendimento", "Realizado"); await Fin.registrarPagamento(a, "recebimento", 10000, "Crédito", h);
    a = await novo(2, h, "13:00", "Corte feminino", 9000); await st(a, "Confirmado");
    a = await novo(3, h, "14:00", "Manicure", 3500, 40); await st(a, "Confirmado", "Em atendimento");
    a = await novo(4, h, "15:30", "Escova modelada", 6000, 45);
    a = await novo(5, h, "16:30", "Design de sobrancelhas", 4000, 30); await st(a, "Confirmado");
    a = await novo(6, h, "18:00", "Hidratação profunda", 12000); await st(a, "Cancelado");
    // passados
    a = await novo(7, "2026-12-08", "09:00", "Pedicure", 4500); // agendado passado → pendência agenda
    a = await novo(1, "2026-12-09", "11:00", "Manicure", 3500); await st(a, "Confirmado");
    a = await novo(2, "2026-12-05", "10:00", "Corte feminino", 9000); await st(a, "Confirmado", "Em atendimento", "Realizado");
    a = await novo(3, "2026-12-03", "15:00", "Coloração completa", 22000, 120); await st(a, "Confirmado", "Em atendimento", "Realizado"); await Fin.registrarPagamento(a, "recebimento", 22000, "Débito", "2026-12-03");
    a = await novo(4, "2026-11-28", "14:00", "Hidratação profunda", 12000); await st(a, "Falta");
    a = await novo(0, "2026-11-20", "10:00", "Escova modelada", 6000); await st(a, "Confirmado", "Em atendimento", "Realizado"); await Fin.registrarPagamento(a, "recebimento", 6000, "Dinheiro", "2026-11-20");
    a = await novo(5, "2026-10-15", "10:00", "Corte feminino", 9000); await st(a, "Confirmado", "Em atendimento", "Realizado"); await Fin.registrarPagamento(a, "recebimento", 9000, "Pix", "2026-10-15");
    // futuros
    a = await novo(6, "2026-12-11", "09:00", "Manicure", 3500); a = await novo(7, "2026-12-12", "14:00", "Coloração completa", 22000, 120); await st(a, "Confirmado");
    a = await novo(2, "2026-12-15", "10:00", "Pedicure", 4500);
    for (const [descricao, categoria, data, v] of [["Produtos de coloração","Produtos e materiais",h,48000],["Aluguel dezembro","Aluguel","2026-12-05",250000],["Conta de energia","Água e energia","2026-12-02",31000],["Impulsionamento Instagram","Marketing","2026-11-25",15000]]) await Fin.salvarDespesa({ descricao, categoria, data, valor_centavos: v, forma_pagamento: "Pix" });
    await U.criar({ nome: "Joana Recepção", usuario: "joana", perfil: "recepcao", senha: "senha-de-teste-123" });
  }, HOJE);
}

before(async () => {
  if (semNavegador) return;
  dir = versaoAtual(); srv = await servidor(dir); nav = await navegador();
  ctx = await nav.newContext({ viewport: { width: 390, height: 844 }, timezoneId: "America/Sao_Paulo", locale: "pt-BR" });
  page = await ctx.newPage(); await page.clock.setFixedTime(new Date(HOJE + "T14:20:00-03:00"));
  await abrir(page, srv.url); await configurarAdmin(page); await semearRico(page);
  mkdirSync(path.join(SAIDA, "telas"), { recursive: true });
});
after(async () => { if (semNavegador) return; gravarSaida("fase1_b3_reflow.json", resultado); await nav.close(); await srv.fechar(); limpar(dir); });

async function ir(rota) {
  await page.evaluate(() => { location.hash = "#/neutra-b3"; }); await page.waitForSelector("#vista .empty-state", { timeout: 15000 });
  await page.evaluate(() => document.querySelectorAll("#vista > *").forEach((e) => e.setAttribute("data-anterior", "")));
  await page.goto(srv.url + "#/" + rota); await page.waitForSelector("#vista > *:not(.skeleton):not([data-anterior])", { timeout: 15000 });
  await page.addStyleTag({ content: "*,*::before,*::after{transition:none!important;animation:none!important}" }); await page.waitForTimeout(100);
}
/** Campos, atalhos e indicadores: texto maior que a caixa, filho saindo da caixa do pai e palavra partida em duas linhas. */
const medir = () => page.evaluate(() => {
  const COMP = ".field, .finance-date-range label, .qa, .kpi, .today-card, .stat-card, .mini-stats > div, .finance-compare, .appt, .settings-theme-option";
  const vis = (e) => e.getClientRects().length > 0 && getComputedStyle(e).visibility !== "hidden";
  const nome = (e) => e.tagName.toLowerCase() + (typeof e.className === "string" && e.className.trim() ? "." + e.className.trim().split(/\s+/).join(".") : "");
  const comps = [...document.querySelectorAll("#vista " + COMP.split(", ").join(", #vista "))].filter(vis);
  const vaza = [], quebradas = [];
  for (const c of comps) for (const e of [c, ...c.querySelectorAll("*")]) {
    if (!vis(e) || e.closest("svg")) continue; const cs = getComputedStyle(e), txt = (e.value || e.textContent || "").trim().slice(0, 30);
    if (!e.matches("select") && cs.overflowX === "visible" && e.clientWidth > 0 && e.scrollWidth > e.clientWidth + 1) vaza.push(`${nome(e)} «${txt}» ${e.scrollWidth}>${e.clientWidth}`);
    const p = e.parentElement; if (e !== c && p) { const r = e.getBoundingClientRect(), pr = p.getBoundingClientRect(), pc = getComputedStyle(p);
      if (r.width > 0 && pc.overflowX === "visible" && !["absolute", "fixed"].includes(cs.position) && r.right > pr.right - parseFloat(pc.borderRightWidth) + 1) vaza.push(`${nome(e)} «${txt}» sai de ${nome(p)}`); }
  }
  for (const c of comps) { const tw = document.createTreeWalker(c, NodeFilter.SHOW_TEXT);
    for (let n; (n = tw.nextNode());) { if (!n.parentElement || !vis(n.parentElement)) continue; const re = /[\p{L}\p{N}][\p{L}\p{N}.,$]*[\p{L}\p{N}]/gu;
      for (let m; (m = re.exec(n.textContent));) { if (m[0].length < 3) continue; const r = document.createRange(); r.setStart(n, m.index); r.setEnd(n, m.index + m[0].length);
        if (new Set([...r.getClientRects()].filter((x) => x.width > 0).map((x) => Math.round(x.top / 4))).size > 1) quebradas.push(`${m[0]} em ${nome(n.parentElement)}`); } } }
  return { rolagem: document.documentElement.scrollWidth - document.documentElement.clientWidth, vaza: [...new Set(vaza)], quebradas: [...new Set(quebradas)] };
});

for (const w of LARGURAS) T(`B3 ${w}px: sem rolagem, sem texto fora de campos/atalhos/KPIs e sem palavra partida (${ROTAS.length} rotas)`, async () => {
  await page.setViewportSize({ width: w, height: w < 768 ? 844 : 900 }); const falhas = [];
  for (const r of ROTAS) {
    await ir(r); const m = await medir(); resultado.push({ largura: w, rota: r, ...m });
    if (m.rolagem > 1) falhas.push(`${r}: rolagem horizontal +${m.rolagem}px`);
    for (const v of m.vaza) falhas.push(`${r}: ${v}`); for (const q of m.quebradas) falhas.push(`${r}: palavra partida ${q}`);
    if ([320, 390, 768, 1024].includes(w) && ["hoje", "atendimentos", "financeiro", "manutencao"].includes(r)) await page.screenshot({ path: path.join(SAIDA, "telas", `fase1-b3-${w}-${r}.png`), fullPage: true });
  }
  assert.deepEqual(falhas, []);
});

T("B3 Agenda › Pendências: texto com o recuo do título e contador na mesma linha (320, 390 e 1280 px)", async () => {
  for (const w of [320, 390, 1280]) {
    await page.setViewportSize({ width: w, height: 900 }); await ir("agenda");
    const m = await page.evaluate(() => { const s = document.querySelector("[data-pendencias]"); if (!s) return null;
      const h = s.querySelector(".panel-heading h2").getBoundingClientRect(), c = s.querySelector(".panel-heading .muted").getBoundingClientRect(), r = document.createRange(); r.selectNodeContents(s.querySelector(":scope > p"));
      return { recuoTexto: Math.round(r.getBoundingClientRect().left - s.getBoundingClientRect().left), recuoTitulo: Math.round(h.left - s.getBoundingClientRect().left), mesmaLinha: c.top < h.bottom && c.bottom > h.top }; });
    assert.ok(m, `${w}px: bloco de pendências ausente (os dados de teste têm agendamentos passados sem conclusão)`);
    assert.ok(Math.abs(m.recuoTexto - m.recuoTitulo) <= 2, `${w}px: texto com recuo ${m.recuoTexto}px, título ${m.recuoTitulo}px`);
    assert.ok(m.mesmaLinha, `${w}px: contador fora da linha do título`);
  }
});
