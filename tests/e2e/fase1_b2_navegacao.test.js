// 11.10.2 — Fase 1 da auditoria UX/UI, bloco B2 (AC6). Regressão, em Chromium, do menu recolhido em trilho de ícones
// (700–1099 px sem o menu aberto, e desktop ≥ 1100 px recolhido pelo usuário):
//  - todo link do menu lateral tem nome acessível igual ao seu rótulo e dica (title); o botão Sair também;
//  - nenhum título de grupo ("Operação", "Financeiro", "Sistema") aparece cortado: no trilho viram separador;
//  - com o menu aberto (tablet) ou expandido (desktop) os títulos de grupo continuam visíveis e inteiros.
// Capturas em tests/e2e/saida/telas/ (fora do git) para revisão visual.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { mkdirSync } from "node:fs";
import { semNavegador, versaoAtual, servidor, navegador, abrir, configurarAdmin, entrarUI, limpar, SAIDA } from "./_ambiente.js";

let dir, srv, nav, ctx, page;
const T = (nome, fn) => test(nome, { skip: semNavegador }, fn);

before(async () => {
  if (semNavegador) return;
  dir = versaoAtual(); srv = await servidor(dir); nav = await navegador();
  ctx = await nav.newContext({ viewport: { width: 768, height: 1024 }, timezoneId: "America/Sao_Paulo", locale: "pt-BR" });
  page = await ctx.newPage(); await abrir(page, srv.url); await configurarAdmin(page);
  mkdirSync(path.join(SAIDA, "telas"), { recursive: true });
});
after(async () => { if (semNavegador) return; await nav.close(); await srv.fechar(); limpar(dir); });

async function ir(largura, rota = "hoje") {
  await page.setViewportSize({ width: largura, height: largura < 1100 ? 1024 : 900 });
  await page.goto(srv.url + "#/" + rota); await page.waitForSelector("#vista > *:not(.skeleton)");
  await page.addStyleTag({ content: "*,*::before,*::after{transition:none!important;animation:none!important}" });
}
/** Estado do menu lateral: modo (trilho/lateral), nome acessível de cada item e situação dos títulos de grupo. */
const medir = () => page.evaluate(() => {
  const sb = document.querySelector(".sidebar"), larg = sb.getBoundingClientRect().width;
  const itens = [...sb.querySelectorAll(".nav-link")].map((e) => ({ rotulo: e.querySelector(".nav-label")?.textContent.trim(), aria: e.getAttribute("aria-label"), title: e.getAttribute("title"), rotuloVisivel: getComputedStyle(e.querySelector(".nav-label")).display !== "none", tag: e.tagName }));
  const grupos = [...sb.querySelectorAll(".nav-group")].map((g) => { const r = g.getBoundingClientRect(), cs = getComputedStyle(g);
    return { texto: g.textContent.trim(), visivel: parseFloat(cs.fontSize) > 0 && r.height > 0 && cs.color !== "rgba(0, 0, 0, 0)", cortado: g.scrollWidth > g.clientWidth + 1 || r.right > sb.getBoundingClientRect().right + 1,
      separador: r.width >= 16 && parseFloat(cs.borderTopWidth) >= 1 && cs.borderTopStyle !== "none" }; });
  return { larg: Math.round(larg), itens, grupos };
});
const arvore = () => page.locator(".sidebar").ariaSnapshot();
function conferirNomes(m, snap, contexto) {
  assert.ok(m.itens.length >= 3, `${contexto}: menu lateral sem itens`);
  for (const i of m.itens) {
    assert.equal(i.aria, i.rotulo, `${contexto}: aria-label de "${i.rotulo}" difere do rótulo`);
    assert.equal(i.title, i.rotulo, `${contexto}: title de "${i.rotulo}" difere do rótulo`);
    assert.ok(snap.includes(`"${i.rotulo}"`), `${contexto}: "${i.rotulo}" ausente da árvore de acessibilidade`);
  }
  assert.ok(m.itens.some((i) => i.tag === "BUTTON" && i.aria === "Sair"), `${contexto}: botão Sair sem nome acessível`);
  // nenhum link ou botão sem nome na árvore (linha "- link" / "- button" sem nome entre aspas)
  assert.deepEqual(snap.split("\n").filter((l) => /^\s*- (link|button)\s*(:|$)/.test(l)), [], `${contexto}: item sem nome na árvore`);
}

for (const largura of [768, 1024]) T(`B2 ${largura}px: trilho com nomes acessíveis, dica e títulos de grupo sem corte`, async () => {
  await ir(largura); const m = await medir(), snap = await arvore();
  assert.ok(m.larg < 120, `${largura}px: o menu deveria estar em trilho (largura ${m.larg})`);
  assert.ok(m.itens.every((i) => !i.rotuloVisivel), `${largura}px: rótulo visível no trilho`);
  conferirNomes(m, snap, `${largura}px`);
  assert.deepEqual(m.grupos.filter((g) => g.visivel), [], `${largura}px: título de grupo visível no trilho`);
  assert.deepEqual(m.grupos.filter((g) => g.cortado), [], `${largura}px: título de grupo cortado`);
  assert.ok(m.grupos.every((g) => g.separador), `${largura}px: grupo sem separador visível no trilho`);
  await page.screenshot({ path: path.join(SAIDA, "telas", `fase1-b2-${largura}-trilho.png`) });
});

T("B2 768px: com o menu aberto, títulos de grupo visíveis e inteiros", async () => {
  await ir(768); await page.click("#menu-toggle"); await page.waitForFunction(() => document.documentElement.classList.contains("sb-open"));
  const m = await medir();
  assert.ok(m.grupos.length >= 1 && m.grupos.every((g) => g.visivel && !g.cortado), "menu aberto: título de grupo oculto ou cortado");
  assert.ok(m.itens.every((i) => i.rotuloVisivel), "menu aberto: rótulo oculto");
  conferirNomes(m, await arvore(), "768px aberto");
  await page.screenshot({ path: path.join(SAIDA, "telas", "fase1-b2-768-aberto.png") });
  await page.click("#sidebar-scrim");
});

T("B2 1280px: desktop recolhido em trilho; ao expandir volta ao normal", async () => {
  await ir(1280); await page.evaluate(() => localStorage.removeItem("sb")); await ir(1280, "agenda");
  let m = await medir();
  assert.ok(m.larg > 200 && m.itens.every((i) => i.rotuloVisivel) && m.grupos.every((g) => g.visivel && !g.cortado), "desktop expandido mudou");
  conferirNomes(m, await arvore(), "1280px expandido");
  await page.click("#menu-toggle"); await page.waitForFunction(() => document.documentElement.classList.contains("sb-min"));
  m = await medir(); const snap = await arvore();
  assert.ok(m.larg < 120, `desktop recolhido: largura ${m.larg}`);
  conferirNomes(m, snap, "1280px recolhido");
  assert.deepEqual(m.grupos.filter((g) => g.visivel || g.cortado), [], "desktop recolhido: título de grupo visível ou cortado");
  assert.ok(m.grupos.every((g) => g.separador), "desktop recolhido: grupo sem separador");
  await page.screenshot({ path: path.join(SAIDA, "telas", "fase1-b2-1280-recolhido.png") });
  await page.click("#menu-toggle"); await page.waitForFunction(() => !document.documentElement.classList.contains("sb-min"));
});

T("B2 768px: perfil não administrador, \"Minha senha\" e Sair com nome acessível", async () => {
  await page.evaluate(async () => { const U = await import("./js/data/usuarios.js"); await U.criar({ nome: "Recepção Teste", usuario: "recep", perfil: "recepcao", senha: "senha-de-teste-123" }); U.sair(); });
  await page.goto(srv.url + "#/"); await page.reload();
  await page.setViewportSize({ width: 768, height: 1024 }); await entrarUI(page, "recep", "senha-de-teste-123");
  await page.waitForSelector(".sidebar .nav-link");
  const m = await medir(); conferirNomes(m, await arvore(), "768px recepção");
  assert.ok(m.itens.some((i) => i.aria === "Minha senha"), "\"Minha senha\" sem nome acessível");
});
