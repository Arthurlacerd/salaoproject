// Salão.gestão 11.15.0 — UX-14: auditoria e medição da responsividade mobile/tablet.
// Mede (e fotografa) as telas de uso diário em 360×800, 390×844, 430×932, 800×1280 (tablet, toque) e 1280×800 (desktop), tema claro e escuro:
// rolagem horizontal, altura do cabeçalho e da barra inferior, espaço útil acima da barra, conteúdo encoberto por elementos fixos (cabeçalho, barra
// inferior, botão flutuante), alvos de toque abaixo de 44 px, texto abaixo de 12 px, campos "select" com o texto cortado, filtros horizontais cortados,
// e quantas "telas" de rolagem cada formulário exige. Mesmos dados e relógio do B8 (tests/e2e/_dia_b8.js).
// Uso: node tools/visual/medir_ux14.mjs --rotulo antes|depois [--saida <pasta>] [--so hoje,agenda,...] [--temas claro,escuro]
import path from "node:path";
import { mkdirSync, writeFileSync } from "node:fs";
import { servidor, navegador, abrir, configurarAdmin, versaoAtual, limpar, RAIZ } from "../../tests/e2e/_ambiente.js";
import { semearDiaB8, AGORA_B8 } from "../../tests/e2e/_dia_b8.js";

const arg = (n, d) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : d; };
const ROTULO = arg("--rotulo", "depois"), SAIDA = path.resolve(arg("--saida", path.join(RAIZ, "docs/evidencias/11.15.0-ux14"))), CAP = path.join(SAIDA, "capturas", ROTULO);
const SO = arg("--so", "").split(",").filter(Boolean), TEMAS = arg("--temas", "claro,escuro").split(",");
export const VPS = [{ n: "360x800", w: 360, h: 800, toque: true }, { n: "390x844", w: 390, h: 844, toque: true }, { n: "430x932", w: 430, h: 932, toque: true }, { n: "800x1280", w: 800, h: 1280, toque: true }, { n: "1280x800", w: 1280, h: 800, toque: false }];
export const TELAS = [["hoje", "hoje"], ["agenda", "agenda"], ["atendimentos", "atendimentos"], ["novo-agendamento", "atendimento/novo"], ["novo-cliente", "cliente/novo"], ["clientes", "clientes"],
  ["servicos", "servicos"], ["financeiro", "financeiro"], ["despesas", "despesas"], ["config", "config"]];

/** Roda no navegador: tudo o que a auditoria mede numa tela já desenhada. */
const ler = (page) => page.evaluate(() => {
  const vis = (e) => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); return r.width > 0 && r.height > 0 && s.visibility !== "hidden" && s.display !== "none"; };
  const rect = (q) => { const e = document.querySelector(q); if (!e || !vis(e)) return null; const r = e.getBoundingClientRect(); return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), pos: getComputedStyle(e).position }; };
  const nome = (e) => e.tagName.toLowerCase() + (typeof e.className === "string" && e.className.trim() ? "." + e.className.trim().split(/\s+/).slice(0, 2).join(".") : "") + (e.id ? "#" + e.id : "") + " «" + ((e.getAttribute("aria-label") || e.textContent || e.value || "").trim().replace(/\s+/g, " ").slice(0, 22)) + "»";
  const vh = innerHeight, vw = innerWidth, doc = document.documentElement;
  const appbar = rect(".appbar"), nav = rect(".bottom-nav"), fab = rect(".fab"), vista = rect("#vista");
  // alvos de toque (links, botões, campos) abaixo de 44 px em algum eixo
  const alvos = [...document.querySelectorAll("#vista a[href], #vista button, #vista input:not([type=hidden]), #vista select, #vista textarea, #vista summary, .appbar a, .appbar button, .appbar input, .bottom-nav a, .bottom-nav button, .fab")].filter((e) => vis(e) && !e.closest("[hidden]"));
  const pequenos = alvos.filter((e) => { const r = e.getBoundingClientRect(); if (e.matches("a.text-link, p a, td a, li > a:only-child") && getComputedStyle(e).display === "inline") return false; return Math.min(r.width, r.height) < 44 - 0.5; }).map(nome);
  // texto abaixo de 12 px
  const miudos = [...document.querySelectorAll("body *")].filter((e) => vis(e) && parseFloat(getComputedStyle(e).fontSize) < 12 && [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())).map(nome);
  // selects com o texto da opção escolhida cortado
  const c = document.createElement("canvas").getContext("2d");
  const selects = [...document.querySelectorAll("#vista select, .appbar select")].filter(vis).map((s) => { const cs = getComputedStyle(s); c.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`; c.letterSpacing = cs.letterSpacing === "normal" ? "0px" : cs.letterSpacing; const t = s.selectedOptions[0]?.textContent.trim() || "";
    const util = s.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) - 6; /* folga de 6 px */ return { campo: nome(s), texto: t, largura: Math.round(c.measureText(t).width), util: Math.round(util), cortado: c.measureText(t).width > util }; }).filter((x) => x.cortado);
  // filtros/abas horizontais com conteúdo além da largura (rolagem interna): quais e quanto sobra
  const roladores = [...document.querySelectorAll("#vista *")].filter((e) => vis(e) && /(auto|scroll)/.test(getComputedStyle(e).overflowX) && e.scrollWidth > e.clientWidth + 1).map((e) => ({ el: nome(e), sobra: e.scrollWidth - e.clientWidth, largura: e.clientWidth }));
  // transbordo real: elementos do #vista que passam da borda direita da janela (fora de um rolador)
  const transbordam = [...document.querySelectorAll("#vista *")].filter((e) => { if (!vis(e)) return false; const r = e.getBoundingClientRect(); if (r.right <= vw + 1) return false; let p = e.parentElement; while (p && p !== document.body) { if (/(auto|scroll|hidden)/.test(getComputedStyle(p).overflowX)) return false; p = p.parentElement; } return true; }).slice(0, 6).map(nome);
  // texto cortado por reticências ou overflow hidden em títulos/rótulos
  const cortes = [...document.querySelectorAll("#vista h1, #vista h2, #vista h3, #vista strong, #vista .badge, #vista label, #vista a, #vista button, #vista td, #vista .appt *")].filter((e) => vis(e) && e.children.length === 0 && e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== "inline" && /hidden|clip/.test(getComputedStyle(e).overflowX) ).slice(0, 8).map(nome);
  // conteúdo encoberto: rola até o fim e vê o que os elementos fixos cobrem
  const fixos = [...document.querySelectorAll(".appbar, .bottom-nav, .fab")].filter(vis).filter((e) => ["fixed", "sticky"].includes(getComputedStyle(e).position));
  return { vw, vh, docAltura: doc.scrollHeight, telas: +(doc.scrollHeight / vh).toFixed(2), sobra: doc.scrollWidth - vw, appbar, nav, fab, vista, alturaCabecalho: appbar ? appbar.h : 0, alturaNav: nav ? nav.h : 0,
    fixosFixos: fixos.map((e) => e.className.toString().split(" ")[0] + ":" + getComputedStyle(e).position), areaUtil: vh - (appbar && ["fixed", "sticky"].includes(appbar.pos) ? appbar.h : 0) - (nav ? nav.h : 0),
    alvosPequenos: pequenos.length, alvosTotal: alvos.length, alvosExemplos: pequenos.slice(0, 8), miudos: miudos.length, miudosExemplos: [...new Set(miudos)].slice(0, 5), selectsCortados: selects, roladores, transbordam, cortes,
    campos: document.querySelectorAll("#vista input:not([type=hidden]), #vista select, #vista textarea").length, alturaCampo: (() => { const f = [...document.querySelectorAll("#vista input:not([type=hidden]):not([type=checkbox]):not([type=radio]), #vista select")].find(vis); return f ? Math.round(f.getBoundingClientRect().height) : null; })() };
});
/** Rola até o fim e lista o que ficou ATRÁS de um elemento fixo (centro do elemento coberto por .appbar/.bottom-nav/.fab) — o que o usuário não alcança sem rolar de novo. */
const encoberto = (page) => page.evaluate(async () => {
  const vis = (e) => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); return r.width > 0 && r.height > 0 && s.visibility !== "hidden" && s.display !== "none"; };
  const nome = (e) => e.tagName.toLowerCase() + (typeof e.className === "string" && e.className.trim() ? "." + e.className.trim().split(/\s+/)[0] : "") + " «" + ((e.getAttribute("aria-label") || e.textContent || e.value || "").trim().replace(/\s+/g, " ").slice(0, 18)) + "»";
  const out = new Set(); const passos = []; const total = document.documentElement.scrollHeight;
  for (let y = 0; y <= total; y += Math.max(200, innerHeight - 200)) passos.push(y); passos.push(total);
  // 1) no fim da página: tudo o que é interativo e está na tela tem de estar livre (não coberto por fixo)
  scrollTo(0, total); await new Promise((r) => setTimeout(r, 120));
  const alvos = [...document.querySelectorAll("#vista a[href], #vista button, #vista input:not([type=hidden]), #vista select, #vista textarea, .footer")].filter(vis);
  const fim = []; for (const e of alvos) { const r = e.getBoundingClientRect(); if (r.bottom < 0 || r.top > innerHeight) continue;
    const x = Math.min(Math.max(r.left + r.width / 2, 1), innerWidth - 1), y = Math.min(Math.max(r.top + Math.min(r.height / 2, 12), 1), innerHeight - 1), t = document.elementFromPoint(x, y);
    if (t && !e.contains(t) && !t.contains(e) && t.closest(".bottom-nav, .fab")) fim.push(nome(e) + " ← " + nome(t.closest(".bottom-nav, .fab"))); } /* o que fica atrás do topo ao fim da página está só rolado para cima, não encoberto */
  // 2) o último elemento do conteúdo tem de poder ficar inteiro acima da barra inferior
  const nav = document.querySelector(".bottom-nav"), navTop = nav && vis(nav) && getComputedStyle(nav).position === "fixed" ? nav.getBoundingClientRect().top : innerHeight;
  const ult = [...document.querySelectorAll("#vista a[href], #vista button, #vista input:not([type=hidden]), #vista select, #vista textarea")].filter(vis).pop();
  const rodape = document.querySelector(".footer"), rr = rodape && vis(rodape) ? rodape.getBoundingClientRect() : null;
  scrollTo(0, 0); return { coberto: fim, ultimoAcimaDaBarra: ult ? Math.round(navTop - ult.getBoundingClientRect().bottom) : null, rodapeAcimaDaBarra: rr ? Math.round(navTop - rr.bottom) : null };
});

async function ir(page, rota) {
  await page.evaluate(() => { location.hash = "#/neutra-ux14"; }); await page.waitForSelector("#vista .empty-state", { timeout: 15000 });
  await page.evaluate(() => document.querySelectorAll("#vista > *").forEach((e) => e.setAttribute("data-anterior", "")));
  await page.evaluate((h) => { location.hash = h; }, "#/" + rota); await page.waitForSelector("#vista > *:not(.skeleton):not([data-anterior])", { timeout: 15000 });
  await page.addStyleTag({ content: "*,*::before,*::after{transition:none!important;animation:none!important;caret-color:transparent!important}" }); await page.waitForTimeout(250);
  if (await page.$("#conflito")) await page.waitForTimeout(900); await page.mouse.move(0, 0); await page.evaluate(() => scrollTo(0, 0));
}
async function main() {
  const dir = versaoAtual(), srv = await servidor(dir), nav = await navegador(); mkdirSync(CAP, { recursive: true }); const res = {};
  try {
    for (const vp of VPS) {
      const ctx = await nav.newContext({ viewport: { width: vp.w, height: vp.h }, deviceScaleFactor: 1, hasTouch: vp.toque, isMobile: vp.toque && vp.w < 700, timezoneId: "America/Sao_Paulo", locale: "pt-BR", reducedMotion: "reduce" });
      const page = await ctx.newPage(); await page.clock.setFixedTime(new Date(AGORA_B8)); await abrir(page, srv.url); await configurarAdmin(page); await semearDiaB8(page);
      for (const t of TEMAS) {
        await page.evaluate(async (v) => { const D = await import("./js/data/database.js"); await D.definirConfig("tema", v); }, t);
        for (const [nome, rota] of TELAS) { if (SO.length && !SO.includes(nome)) continue;
          await ir(page, rota); const m = await ler(page); Object.assign(m, await encoberto(page)); res[`${t}|${vp.n}|${nome}`] = m;
          await page.screenshot({ path: path.join(CAP, `${nome}-${t}-${vp.n}-1tela.png`) });
          if (t === "claro" || SO.length) await page.screenshot({ path: path.join(CAP, `${nome}-${t}-${vp.n}-completa.png`), fullPage: true });
          console.log(`${t} ${vp.n} ${nome}: telas ${m.telas}, cab ${m.alturaCabecalho}, nav ${m.alturaNav}, sobraH ${m.sobra}, alvos<44 ${m.alvosPequenos}/${m.alvosTotal}, encobertos ${m.coberto.length}, selects cortados ${m.selectsCortados.length}`); }
      }
      await ctx.close();
    }
    mkdirSync(path.join(SAIDA, "medidas"), { recursive: true }); writeFileSync(path.join(SAIDA, "medidas", `${ROTULO}.json`), JSON.stringify(res, null, 1));
  } finally { await nav.close(); await srv.fechar(); limpar(dir); }
}
if (import.meta.url === new URL(process.argv[1], "file:").href || process.argv[1].endsWith("medir_ux14.mjs")) main().catch((e) => { console.error(e); process.exit(1); });
