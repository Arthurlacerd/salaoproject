// 11.10.4 — Fase 1 da auditoria UX/UI, bloco B1 (AC7 e AC8): contraste no tema escuro com a cor principal padrão
// (#a85e70), medido nas cores COMPUTADAS pelo Chromium (com transparências compostas sobre o fundo real):
//  AC7 (texto ≥ 4,5:1, WCAG 1.4.3): link "Pular para o conteúdo" focado, legenda "GESTÃO DO SALÃO", tipo da ação na
//      Auditoria, aba ativa do Financeiro e item ativo do segmentado da Agenda (normal e com o mouse em cima);
//      ícone da busca: pixels reais do ícone ≥ 3:1 contra o fundo do campo (WCAG 1.4.11), nos dois temas.
//  AC8 (indicador ≥ 3:1, WCAG 1.4.11): item ativo do menu lateral, da barra inferior, do segmentado e das abas —
//      preenchimento OU borda do item ativo contra o fundo do contêiner.
//  Os mesmos limites valem no tema claro (que o B1 não altera).
// Capturas em tests/e2e/saida/telas/ (fora do git).
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { mkdirSync } from "node:fs";
import { semNavegador, versaoAtual, servidor, navegador, abrir, configurarAdmin, limpar, gravarSaida, SAIDA } from "./_ambiente.js";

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
  ctx = await nav.newContext({ viewport: { width: 1280, height: 900 }, timezoneId: "America/Sao_Paulo", locale: "pt-BR" });
  page = await ctx.newPage(); await page.clock.setFixedTime(new Date(HOJE + "T14:20:00-03:00"));
  await abrir(page, srv.url); await configurarAdmin(page); await semearRico(page);
  mkdirSync(path.join(SAIDA, "telas"), { recursive: true });
});
after(async () => { if (semNavegador) return; gravarSaida("fase1_b1_contraste.json", resultado); await nav.close(); await srv.fechar(); limpar(dir); });

const tema = (t) => page.evaluate(async (v) => { const D = await import("./js/data/database.js"); await D.definirConfig("tema", v); }, t);
async function ir(rota) {
  await page.evaluate(() => { location.hash = "#/neutra-b1"; }); await page.waitForSelector("#vista .empty-state", { timeout: 15000 });
  await page.evaluate(() => document.querySelectorAll("#vista > *").forEach((e) => e.setAttribute("data-anterior", "")));
  await page.goto(srv.url + "#/" + rota); await page.waitForSelector("#vista > *:not(.skeleton):not([data-anterior])", { timeout: 15000 });
  await page.addStyleTag({ content: "*,*::before,*::after{transition:none!important;animation:none!important}" });
}
/** Funções de cor no navegador: cor composta (alfa) sobre o fundo real e razão de contraste WCAG. */
const LIB = `window.__c = (() => {
  const cor = (s) => { let m = s.match(/^rgba?\\(([^)]+)\\)/); if (m) { const v = m[1].split(/[ ,/]+/).filter(Boolean).map(Number); return [v[0]/255, v[1]/255, v[2]/255, v[3] ?? 1]; }
    m = s.match(/^color\\(srgb ([^)]+)\\)/); if (m) { const v = m[1].split(/[ /]+/).filter(Boolean).map(Number); return [v[0], v[1], v[2], v[3] ?? 1]; }
    if (s === "transparent") return [0,0,0,0]; throw new Error("cor? " + s); };
  const sobre = (f, b) => { const a = f[3] + b[3] * (1 - f[3]); if (!a) return [0,0,0,0]; return [0,1,2].map((i) => (f[i]*f[3] + b[i]*b[3]*(1-f[3])) / a).concat(a); };
  const fundo = (e) => { const pilha = []; for (let x = e; x; x = x.parentElement) { const b = cor(getComputedStyle(x).backgroundColor); if (b[3] > 0) pilha.push(b); if (b[3] >= 0.999) break; }
    let r = [1,1,1,1]; if (!pilha.length || pilha[pilha.length-1][3] < 0.999) { const h = cor(getComputedStyle(document.documentElement).backgroundColor); r = h[3] >= .999 ? h : [1,1,1,1]; }
    for (let i = pilha.length - 1; i >= 0; i--) r = sobre(pilha[i], r); return r; };
  const lum = (c) => c.slice(0,3).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
  const razao = (a, b) => { const x = lum(a), y = lum(b); return Math.round(((Math.max(x,y)+.05)/(Math.min(x,y)+.05))*100)/100; };
  const hex = (c) => "#" + c.slice(0,3).map((v) => Math.round(v*255).toString(16).padStart(2,"0")).join("");
  const texto = (e) => { const bg = fundo(e), fg = sobre(cor(getComputedStyle(e).color), bg); return { r: razao(fg, bg), fg: hex(fg), bg: hex(bg) }; };
  // indicador: preenchimento e borda do elemento contra o fundo do contêiner (pai)
  const indicador = (e, ref) => { const p = ref || e.parentElement, bp = fundo(p), be = fundo(e), cs = getComputedStyle(e);
    const borda = sobre(cor(cs.borderTopColor), bp), bw = parseFloat(cs.borderTopWidth);
    return { preenchimento: razao(be, bp), borda: bw > 0 ? razao(borda, bp) : 0, larguraBorda: bw, fundo: hex(be), fundoPai: hex(bp), corBorda: hex(borda) }; };
  return { cor, fundo, razao, texto, indicador, hex, lum, sobre };
})();`;
const medir = (fn) => page.evaluate(LIB + ";(" + fn.toString() + ")()");
const texto = (sel) => page.evaluate(LIB + ";(s => { const e = document.querySelector(s); return e ? __c.texto(e) : null; })(" + JSON.stringify(sel) + ")");
const indicador = (sel, ref) => page.evaluate(LIB + ";(([s, r]) => { const e = document.querySelector(s); return e ? __c.indicador(e, r ? document.querySelector(r) : null) : null; })(" + JSON.stringify([sel, ref]) + ")");
/** Ícone da busca: captura a área do ícone e mede, pixel a pixel, o maior contraste contra o fundo computado do campo. */
async function lupa() {
  const sel = ".appbar .global-search input", bb = await page.locator(sel).first().boundingBox();
  const png = (await page.screenshot({ clip: { x: bb.x + 10, y: bb.y + bb.height / 2 - 12, width: 28, height: 24 } })).toString("base64");
  return page.evaluate(LIB + `;(async ([png, sel]) => { const img = await createImageBitmap(await (await fetch("data:image/png;base64," + png)).blob());
    const cv = new OffscreenCanvas(img.width, img.height), g = cv.getContext("2d"); g.drawImage(img, 0, 0); const d = g.getImageData(0, 0, img.width, img.height).data;
    const bg = __c.fundo(document.querySelector(sel)); let max = 0, n = 0;
    for (let i = 0; i < d.length; i += 4) { const r = __c.razao([d[i]/255, d[i+1]/255, d[i+2]/255, 1], bg); if (r > max) max = r; if (r >= 3) n++; }
    return { max, pixels: n }; })(` + JSON.stringify([png, sel]) + ")");
}
function conferir(falhas, nome, v, min) { resultado.push({ nome, v, min }); if (v == null) falhas.push(`${nome}: elemento não encontrado`); else if (v < min) falhas.push(`${nome}: ${v}:1 (mínimo ${min}:1)`); }
const melhor = (i) => i && Math.max(i.preenchimento, i.borda);

for (const t of ["escuro", "claro"]) {
  T(`B1 ${t} 1280px: link de salto focado, legenda da marca, lupa e menu lateral ativo (texto e indicador)`, async () => {
    await tema(t); await page.setViewportSize({ width: 1280, height: 900 }); await ir("hoje"); const f = [];
    await page.focus(".skip-link"); conferir(f, `${t} skip-link :focus`, (await texto(".skip-link")).r, 4.5);
    await page.screenshot({ path: path.join(SAIDA, "telas", `fase1-b1-${t}-1280-salto.png`), clip: { x: 0, y: 0, width: 640, height: 140 } });
    await page.evaluate(() => document.activeElement.blur());
    conferir(f, `${t} brand-caption`, (await texto(".sidebar .brand-caption"))?.r, 4.5);
    const l = await lupa(); conferir(f, `${t} lupa (maior contraste de pixel)`, Math.round(l.max * 100) / 100, 3);
    assert.ok(l.pixels >= 20, `${t}: lupa com só ${l.pixels} pixels ≥ 3:1 (ícone ausente?)`);
    conferir(f, `${t} menu lateral ativo: texto`, (await texto(".sidebar .nav-link.active"))?.r, 4.5);
    conferir(f, `${t} menu lateral ativo: indicador`, melhor(await indicador(".sidebar .nav-link.active", ".sidebar")), 3);
    await page.hover(".sidebar .nav-link.active"); conferir(f, `${t} menu lateral ativo :hover: texto`, (await texto(".sidebar .nav-link.active"))?.r, 4.5);
    await page.hover(".sidebar .nav-link:not(.active)"); conferir(f, `${t} menu lateral inativo :hover: texto`, (await texto(".sidebar .nav-link:not(.active):hover"))?.r, 4.5);
    await page.screenshot({ path: path.join(SAIDA, "telas", `fase1-b1-${t}-1280-hoje.png`) });
    assert.deepEqual(f, []);
  });
  T(`B1 ${t} 390px: link de salto, lupa e barra inferior ativa (texto e indicador)`, async () => {
    await tema(t); await page.setViewportSize({ width: 390, height: 844 }); await ir("hoje"); const f = [];
    await page.focus(".skip-link"); conferir(f, `${t} 390 skip-link :focus`, (await texto(".skip-link")).r, 4.5); await page.evaluate(() => document.activeElement.blur());
    const l = await lupa(); conferir(f, `${t} 390 lupa`, Math.round(l.max * 100) / 100, 3);
    conferir(f, `${t} barra inferior ativa: texto`, (await texto(".bottom-nav .nav-link.active"))?.r, 4.5);
    conferir(f, `${t} barra inferior ativa: indicador`, melhor(await indicador(".bottom-nav .nav-link.active", ".bottom-nav")), 3);
    assert.deepEqual(f, []);
  });
  for (const w of [1280, 390]) {
    T(`B1 ${t} ${w}px: segmentado da Agenda e abas do Financeiro — ativo, inativo e :hover`, async () => {
      await tema(t); await page.setViewportSize({ width: w, height: w < 768 ? 844 : 900 }); const f = [];
      await ir("agenda");
      conferir(f, `${t} ${w} segmentado ativo: texto`, (await texto(".segmented a.active"))?.r, 4.5);
      conferir(f, `${t} ${w} segmentado ativo: indicador`, melhor(await indicador(".segmented a.active")), 3);
      conferir(f, `${t} ${w} segmentado inativo: texto`, (await texto(".segmented a:not(.active)"))?.r, 4.5);
      await page.hover(".segmented a:not(.active)"); conferir(f, `${t} ${w} segmentado inativo :hover: texto`, (await texto(".segmented a:not(.active)"))?.r, 4.5);
      await page.hover(".segmented a.active"); conferir(f, `${t} ${w} segmentado ativo :hover: texto`, (await texto(".segmented a.active"))?.r, 4.5);
      await page.screenshot({ path: path.join(SAIDA, "telas", `fase1-b1-${t}-${w}-agenda.png`) });
      await ir("financeiro");
      conferir(f, `${t} ${w} aba ativa: texto`, (await texto(".tabs a.active"))?.r, 4.5);
      conferir(f, `${t} ${w} aba ativa: indicador`, melhor(await indicador(".tabs a.active", ".tabs")), 3);
      conferir(f, `${t} ${w} aba inativa: texto`, (await texto(".tabs a:not(.active)"))?.r, 4.5);
      await page.hover(".tabs a:not(.active)"); conferir(f, `${t} ${w} aba inativa :hover: texto`, (await texto(".tabs a:not(.active)"))?.r, 4.5);
      await page.hover(".tabs a.active"); conferir(f, `${t} ${w} aba ativa :hover: texto`, (await texto(".tabs a.active"))?.r, 4.5);
      await page.screenshot({ path: path.join(SAIDA, "telas", `fase1-b1-${t}-${w}-financeiro.png`) });
      assert.deepEqual(f, []);
    });
  }
  T(`B1 ${t} 1280 e 390px: tipo da ação na Auditoria`, async () => {
    await tema(t); const f = [];
    for (const w of [1280, 390]) { await page.setViewportSize({ width: w, height: w < 768 ? 844 : 900 }); await ir("auditoria");
      conferir(f, `${t} ${w} audit-act`, (await texto(".audit-act"))?.r, 4.5); }
    await page.screenshot({ path: path.join(SAIDA, "telas", `fase1-b1-${t}-390-auditoria.png`) });
    assert.deepEqual(f, []);
  });
}
