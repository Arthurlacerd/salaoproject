// 11.10.7 — Fase 1 da auditoria UX/UI, bloco B6: contraste garantido para QUALQUER cor principal, nos temas claro e
// escuro, sem alterar a preferência gravada (cor_principal). Medido nas cores COMPUTADAS pelo Chromium, com
// transparências compostas sobre o fundo real e a razão WCAG SEM arredondamento (4,496 reprova).
//  1. Varredura: as 8 cores do relatório da Fase 1 + 50 cores aleatórias (semente fixa), nos dois temas, em 8 telas a
//     1280 px e 3 a 390 px. Para cada cor, os tokens são aplicados pela mesma função do app (shell.js › aplicarCores).
//     a) nenhum texto sobre a cor principal (fundo = --accent ou --accent-dark) abaixo de 4,5:1;
//     b) nenhum texto reprovado que não reprove também com a cor padrão (a cor nunca cria uma reprovação nova);
//     c) indicadores ativos (menu lateral, barra inferior, segmentado, abas, chip, dia de hoje na semana):
//        preenchimento OU borda ≥ 3:1 contra o contêiner; contorno de foco ≥ 3:1 contra o fundo.
//  2. :hover dos botões sobre a cor: pixels reais (captura) ≥ 4,5:1 entre texto e fundo, 8 cores × 2 temas.
//  3. Cor padrão #a85e70 no claro: fundo, indicador e foco idênticos aos da 11.10.6.
//  4. Configurações: prévia e aviso mudam com a cor e com o tema; voltar à cor original tira o aviso; salvar grava
//     só a cor escolhida, sem chaves novas; prévia acessível e sem rolagem lateral em 320/390 px.
// Medidas em tests/e2e/saida/fase1_b6_cores.json e capturas em tests/e2e/saida/telas/ (fora do git).
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { mkdirSync } from "node:fs";
import { semNavegador, versaoAtual, servidor, navegador, abrir, configurarAdmin, limpar, gravarSaida, SAIDA } from "./_ambiente.js";

const HOJE = "2026-12-10";
let dir, srv, nav, ctx, page; const resultado = { varredura: [], hover: [], padrao: null, config: [] };
const T = (nome, fn) => test(nome, { skip: semNavegador }, fn);

/** As 8 cores do relatório da Fase 1 (auditoria-fase1/medicoes/contraste.mjs). */
export const CORES_RELATORIO = ["#a85e70", "#e8a0b4", "#f2c94c", "#8fd3ff", "#7cfc00", "#ffffff", "#1e3a8a", "#000000"];
/** 50 cores aleatórias reproduzíveis (mulberry32, semente 0xB6). */
export function coresAleatorias(n = 50, semente = 0xb6) {
  let a = semente >>> 0; const r = () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  return Array.from({ length: n }, () => "#" + Array.from({ length: 3 }, () => Math.floor(r() * 256).toString(16).padStart(2, "0")).join(""));
}
const CORES = [...CORES_RELATORIO, ...coresAleatorias()];

/** Dados realistas (os mesmos do B1/B5): 8 clientes, 7 serviços, dia com 6 atendimentos, pendências e despesas. */
async function semearRico(p) {
  await p.evaluate(async (h) => {
    const Cli = await import("./js/data/clientes.js"), Ag = await import("./js/data/agenda.js"), Fin = await import("./js/data/financeiro.js"), Srv = await import("./js/data/servicos.js");
    for (const [nome, categoria, duracao_min, preco_centavos] of [["Corte feminino", "Cabelo", 60, 9000], ["Coloração completa", "Cabelo", 120, 22000], ["Manicure", "Unhas", 40, 3500]]) await Srv.salvar({ nome, categoria, duracao_min, preco_centavos, ativo: true });
    const ids = []; for (const [nome, telefone] of [["Ana Paula Ferreira", "(11) 98877-1122"], ["Beatriz Santos", "(11) 97766-2233"], ["Carla Mendes", "(11) 96655-3344"], ["Daniela Rocha", "(11) 95544-4455"]]) ids.push(await Cli.salvar({ nome, telefone }));
    const novo = (c, d, hr, srv, v, dur = 60) => Ag.salvar({ cliente_id: ids[c], data: d, horario_agendado: hr, duracao_min: dur, servico: srv, valor_centavos: v, forma_pagamento: "Pix" });
    const st = async (id, ...ss) => { for (const s of ss) await Ag.mudarStatus(id, s); };
    let a = await novo(0, h, "08:00", "Coloração completa", 22000, 120); await st(a, "Confirmado", "Em atendimento", "Realizado"); await Fin.registrarPagamento(a, "recebimento", 10000, "Pix", h);
    a = await novo(1, h, "13:00", "Corte feminino", 9000); await st(a, "Confirmado");
    a = await novo(2, h, "15:30", "Manicure", 3500, 40);
    a = await novo(3, "2026-12-08", "09:00", "Manicure", 3500); // pendência
    a = await novo(0, "2026-12-03", "15:00", "Corte feminino", 9000); await st(a, "Confirmado", "Em atendimento", "Realizado"); await Fin.registrarPagamento(a, "recebimento", 9000, "Débito", "2026-12-03");
    a = await novo(1, "2026-12-11", "09:00", "Manicure", 3500);
    await Fin.salvarDespesa({ descricao: "Produtos", categoria: "Produtos e materiais", data: h, valor_centavos: 4800, forma_pagamento: "Pix" });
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
after(async () => { if (semNavegador) return; gravarSaida("fase1_b6_cores.json", resultado); await nav.close(); await srv.fechar(); limpar(dir); });

const cfg = (chave, v) => page.evaluate(async ([k, x]) => { const D = await import("./js/data/database.js"); await D.definirConfig(k, x); }, [chave, v]);
const lerCfg = () => page.evaluate(async () => { const D = await import("./js/data/database.js"); return (await D.ler("config")).map((x) => [x.chave, x.valor]).sort(); });
async function ir(rota) {
  await page.evaluate(() => { location.hash = "#/neutra-b6"; }); await page.waitForSelector("#vista .empty-state", { timeout: 15000 });
  await page.evaluate(() => document.querySelectorAll("#vista > *").forEach((e) => e.setAttribute("data-anterior", "")));
  await page.goto(srv.url + "#/" + rota); await page.waitForSelector("#vista > *:not(.skeleton):not([data-anterior])", { timeout: 15000 });
  await page.addStyleTag({ content: "*,*::before,*::after{transition:none!important;animation:none!important}" });
}

/** Cores no navegador: composição alfa sobre o fundo real e razão WCAG sem arredondamento. */
const LIB = `window.__c = (() => {
  const cor = (s) => { let m = s.match(/^rgba?\\(([^)]+)\\)/); if (m) { const v = m[1].split(/[ ,/]+/).filter(Boolean).map(Number); return [v[0]/255, v[1]/255, v[2]/255, v[3] ?? 1]; }
    m = s.match(/^color\\(srgb ([^)]+)\\)/); if (m) { const v = m[1].split(/[ /]+/).filter(Boolean).map(Number); return [v[0], v[1], v[2], v[3] ?? 1]; }
    if (s === "transparent") return [0,0,0,0]; return null; };
  const sobre = (f, b) => { const a = f[3] + b[3] * (1 - f[3]); if (!a) return [0,0,0,0]; return [0,1,2].map((i) => (f[i]*f[3] + b[i]*b[3]*(1-f[3])) / a).concat(a); };
  /** fundo opaco composto e o elemento que fecha a pilha (o que tem fundo opaco) */
  const fundo = (e) => { const pilha = []; let dono = null; for (let x = e; x; x = x.parentElement) { const b = cor(getComputedStyle(x).backgroundColor) || [0,0,0,0]; if (b[3] > 0) { pilha.push(b); dono = dono || x; } if (b[3] >= 0.999) { dono = x; break; } }
    let r = [1,1,1,1]; if (!pilha.length || pilha[pilha.length-1][3] < 0.999) { const h = cor(getComputedStyle(document.documentElement).backgroundColor) || [0,0,0,0]; r = h[3] >= .999 ? h : [1,1,1,1]; }
    for (let i = pilha.length - 1; i >= 0; i--) r = sobre(pilha[i], r); return { c: r, dono }; };
  const lum = (c) => c.slice(0,3).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
  const razao = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x,y)+.05)/(Math.min(x,y)+.05); };
  const hex = (c) => "#" + c.slice(0,3).map((v) => Math.round(v*255).toString(16).padStart(2,"0")).join("");
  const sonda = (v) => { const i = document.createElement("i"); i.style.color = v; document.body.appendChild(i); const r = getComputedStyle(i).color; i.remove(); return r; };
  const sig = (e) => { const p = []; for (let x = e, n = 0; x && x.id !== "vista" && x.tagName !== "BODY" && n < 3; x = x.parentElement, n++) p.unshift(x.tagName.toLowerCase() + [...x.classList].filter((c) => !/^(badge-|appt-)/.test(c) || /^appt-(time|main|actions|badges|money)$/.test(c)).slice(0, 3).map((c) => "." + c).join("")); return p.join(" > "); };
  /** todos os textos visíveis: razão, se o fundo é a cor principal (ou --accent-dark) e uma assinatura estável */
  const textos = () => { const acc = sonda("var(--accent)"), accd = sonda("var(--accent-dark)"), out = [];
    for (const e of document.querySelectorAll("body *")) {
      if (!e.getClientRects().length || e.closest("svg,[aria-hidden=true],[hidden],.is-inactive,.skeleton")) continue; const cs = getComputedStyle(e);
      if (cs.visibility === "hidden" || e.matches(":disabled") || e.closest(".sr-only")) continue;
      const txt = [...e.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join("").trim(); if (!txt) continue;
      const r = e.getBoundingClientRect(); if (r.width < 2 || r.height < 2) continue;
      let op = 1; for (let x = e; x; x = x.parentElement) op *= +getComputedStyle(x).opacity; if (op < 0.99) continue; // desativados/esmaecidos ficam fora (WCAG: inativos não exigem contraste)
      const f = fundo(e), fg = sobre(cor(cs.color), f.c), bgDono = f.dono ? getComputedStyle(f.dono).backgroundColor : "";
      out.push({ sig: sig(e), txt: txt.slice(0, 24), r: razao(fg, f.c), fg: hex(fg), bg: hex(f.c), sobreCor: bgDono === acc || bgDono === accd, min: (parseFloat(cs.fontSize) >= 24 || (parseFloat(cs.fontSize) >= 18.66 && +cs.fontWeight >= 700)) ? 3 : 4.5 }); }
    return out; };
  /** indicador: preenchimento e borda contra o fundo do contêiner */
  const indicador = (e, ref) => { const p = ref || e.parentElement, bp = fundo(p).c, be = fundo(e).c, cs = getComputedStyle(e);
    const borda = sobre(cor(cs.borderTopColor) || [0,0,0,0], bp), bw = parseFloat(cs.borderTopWidth);
    return Math.max(razao(be, bp), bw > 0 ? razao(borda, bp) : 0); };
  return { cor, fundo, razao, hex, textos, indicador, sonda, sobre };
})();`;

const INDICADORES = [[".sidebar .nav-link.active", ".sidebar"], [".bottom-nav .nav-link.active", ".bottom-nav"], [".segmented a.active", null], [".tabs a.active", ".tabs"], [".chip.active", null], [".week-col.is-today", null]];

/** Aplica cada cor (com a função do app) e mede textos e indicadores na tela atual. */
const varrer = (tema, cores) => page.evaluate(async ([LIBSRC, tema, cores, IND]) => {
  (0, eval)(LIBSRC); const { aplicarCores } = await import("./js/ui/shell.js"); const out = [];
  const fundo = getComputedStyle(document.documentElement).getPropertyValue("--bg").trim();
  for (const cor of cores) {
    aplicarCores({ cor_principal: cor, tema, cor_fundo: "#f7efe4" });
    const ind = {}; for (const [s, r] of IND) { const e = [...document.querySelectorAll(s)].find((x) => x.getClientRects().length); if (e) ind[s] = __c.indicador(e, r ? document.querySelector(r) : null); }
    out.push({ cor, textos: __c.textos(), ind });
  }
  aplicarCores({ cor_principal: "#a85e70", tema, cor_fundo: "#f7efe4" }); void fundo;
  return out;
}, [LIB, tema, cores, INDICADORES]);

const TELAS = [[1280, ["hoje", "agenda", "agenda?modo=semana", "financeiro", "painel", "cliente/1", "config", "auditoria"]], [390, ["hoje", "agenda", "clientes"]]];

for (const tema of ["claro", "escuro"]) {
  T(`B6 varredura ${tema}: 8 cores do relatório + 50 aleatórias — texto sobre a cor ≥ 4,5:1, nenhuma reprovação nova, indicadores ≥ 3:1`, async () => {
    await cfg("tema", tema); await cfg("cor_principal", "#a85e70"); const falhas = [];
    let medidos = 0, sobreCor = 0, menorSobreCor = 99;
    for (const [w, rotas] of TELAS) {
      await page.setViewportSize({ width: w, height: w < 768 ? 844 : 900 });
      for (const rota of rotas) {
        await ir(rota); const rs = await varrer(tema, CORES);
        const base = new Set(rs.find((r) => r.cor === "#a85e70").textos.filter((t) => t.r < t.min).map((t) => t.sig + "|" + t.txt));
        if (base.size) resultado.varredura.push({ tema, w, rota, reprovadosComCorPadrao: [...base] }); // existentes, não dependem da cor
        for (const r of rs) {
          for (const t of r.textos) {
            medidos++;
            if (t.sobreCor) { sobreCor++; menorSobreCor = Math.min(menorSobreCor, t.r); if (t.r < 4.5) falhas.push(`${tema} ${r.cor} ${rota}@${w} texto sobre a cor ${t.sig} «${t.txt}» ${t.r.toFixed(3)}:1 (${t.fg} sobre ${t.bg})`); }
            else if (t.r < t.min && !base.has(t.sig + "|" + t.txt)) falhas.push(`${tema} ${r.cor} ${rota}@${w} reprovação nova ${t.sig} «${t.txt}» ${t.r.toFixed(3)}:1 (${t.fg} sobre ${t.bg})`);
          }
          for (const [s, v] of Object.entries(r.ind)) if (v < 3) falhas.push(`${tema} ${r.cor} ${rota}@${w} indicador ${s} ${v.toFixed(3)}:1`);
          resultado.varredura.push({ tema, w, rota, cor: r.cor, textos: r.textos.length, sobreCor: r.textos.filter((t) => t.sobreCor).length, menorSobreCor: Math.min(99, ...r.textos.filter((t) => t.sobreCor).map((t) => t.r)), indicadores: r.ind });
        }
        if (rota === "hoje" || rota === "config") await page.screenshot({ path: path.join(SAIDA, "telas", `fase1-b6-${tema}-${w}-${rota}.png`) });
      }
    }
    resultado.varredura.push({ tema, resumo: { cores: CORES.length, medidos, sobreCor, menorSobreCor } });
    assert.ok(sobreCor > CORES.length * 10, `poucos textos sobre a cor (${sobreCor}): a varredura não está vendo os componentes`);
    assert.deepEqual(falhas.slice(0, 40), [], `${falhas.length} falha(s)`);
  });

  T(`B6 foco ${tema}: contorno de foco ≥ 3:1 contra o fundo, para as 58 cores`, async () => {
    await cfg("tema", tema); await page.setViewportSize({ width: 1280, height: 900 }); await ir("financeiro");
    await page.keyboard.press("Tab"); await page.keyboard.press("Tab"); // modalidade teclado → :focus-visible
    const r = await page.evaluate(async ([LIBSRC, tema, cores]) => {
      (0, eval)(LIBSRC); const { aplicarCores } = await import("./js/ui/shell.js");
      const alvos = [...document.querySelectorAll("#vista a.chip, #vista .tabs a, #vista button.button")].filter((e) => e.getClientRects().length).slice(0, 4); const out = [];
      for (const cor of cores) { aplicarCores({ cor_principal: cor, tema, cor_fundo: "#f7efe4" });
        for (const e of alvos) { e.focus(); if (!e.matches(":focus-visible")) continue; const cs = getComputedStyle(e); if (cs.outlineStyle === "none") continue;
          const bg = __c.fundo(e.parentElement).c; out.push({ cor, el: e.className, r: __c.razao(__c.sobre(__c.cor(cs.outlineColor), bg), bg) }); } }
      aplicarCores({ cor_principal: "#a85e70", tema, cor_fundo: "#f7efe4" }); return out;
    }, [LIB, tema, CORES]);
    assert.ok(r.length >= CORES.length, `foco medido em ${r.length} casos`);
    const f = r.filter((x) => x.r < 3).map((x) => `${x.cor} ${x.el}: ${x.r.toFixed(3)}:1`); assert.deepEqual(f, []);
  });

  T(`B6 :hover ${tema}: botão principal e ação principal, pixels reais ≥ 4,5:1 (8 cores do relatório)`, async () => {
    await cfg("tema", tema); const f = [];
    await page.setViewportSize({ width: 1280, height: 900 });
    for (const cor of CORES_RELATORIO) {
      await cfg("cor_principal", cor); await ir("hoje");
      for (const sel of [".header-new", "#vista .act-primary"]) {
        const el = page.locator(sel).first(); await el.hover(); await page.waitForTimeout(30); const bb = await el.boundingBox();
        const png = (await page.screenshot({ clip: { x: bb.x + 4, y: bb.y + 4, width: bb.width - 8, height: bb.height - 8 } })).toString("base64");
        const m = await page.evaluate(async ([LIBSRC, png]) => { (0, eval)(LIBSRC);
          const img = await createImageBitmap(await (await fetch("data:image/png;base64," + png)).blob()); const cv = new OffscreenCanvas(img.width, img.height), g = cv.getContext("2d"); g.drawImage(img, 0, 0);
          const d = g.getImageData(0, 0, img.width, img.height).data, n = new Map(); for (let i = 0; i < d.length; i += 4) { const k = (d[i] << 16) | (d[i + 1] << 8) | d[i + 2]; n.set(k, (n.get(k) || 0) + 1); }
          const px = (k) => [((k >> 16) & 255) / 255, ((k >> 8) & 255) / 255, (k & 255) / 255, 1], [fundo] = [...n].sort((a, b) => b[1] - a[1])[0];
          let max = 0; for (const [k, q] of n) if (q >= 4) max = Math.max(max, __c.razao(px(k), px(fundo))); return { fundo: __c.hex(px(fundo)), max };
        }, [LIB, png]);
        resultado.hover.push({ tema, cor, sel, ...m }); if (m.max < 4.5) f.push(`${tema} ${cor} ${sel}:hover ${m.max.toFixed(3)}:1 (fundo ${m.fundo})`);
      }
    }
    await cfg("cor_principal", "#a85e70"); await page.mouse.move(0, 0);
    assert.deepEqual(f, []);
  });
}

T("B6 cor padrão #a85e70 no claro: fundo, indicador e borda iguais aos da 11.10.6; texto sobre a cor branco (4,67:1)", async () => {
  await cfg("tema", "claro"); await cfg("cor_principal", "#a85e70"); await page.setViewportSize({ width: 1280, height: 900 }); await ir("agenda");
  const r = await page.evaluate(() => {
    const cs = (s) => getComputedStyle(document.querySelector(s)), root = getComputedStyle(document.documentElement);
    return { accent: root.getPropertyValue("--accent").trim(), strong: root.getPropertyValue("--accent-strong").trim(), hover: root.getPropertyValue("--accent-hover").trim(),
      fundoBotao: cs(".header-new").backgroundColor, textoBotao: cs(".header-new").color, menu: cs(".sidebar .nav-link.active").backgroundColor, bordaMenu: cs(".sidebar .nav-link.active").borderTopColor,
      segmentado: cs(".segmented a.active").backgroundColor, hojeSemana: null, focoStyle8: null, activeBorder: root.getPropertyValue("--color-active-border").trim() };
  });
  resultado.padrao = r;
  assert.equal(r.accent, "#a85e70"); assert.equal(r.strong, "#a85e70", "indicador = a própria cor (já tem ≥ 3:1)");
  assert.equal(r.fundoBotao, "rgb(168, 94, 112)"); assert.equal(r.menu, "rgb(168, 94, 112)"); assert.equal(r.segmentado, "rgb(168, 94, 112)");
  assert.equal(r.bordaMenu, "rgb(43, 17, 25)", "borda do item ativo continua --ink");
  assert.equal(r.textoBotao, "rgb(255, 255, 255)", "texto sobre a cor padrão: #fff (4,67:1); #fffaf4 dava 4,496:1");
  assert.equal(r.activeBorder, "", "--color-active-border continua só do escuro");
});

const form = () => page.locator("#f-cfg");
const lerPrevia = () => page.evaluate(() => {
  const b = getComputedStyle(document.querySelector(".settings-preview-button")), n = getComputedStyle(document.querySelector(".settings-preview-nav")), cx = document.querySelector(".settings-preview-box");
  return { tema: cx.dataset.tema, botao: b.backgroundColor, botaoTexto: b.color, menu: n.backgroundColor, menuTexto: n.color, menuBorda: n.borderTopColor, foco: b.outlineColor,
    superficie: getComputedStyle(cx).backgroundColor, aviso: document.querySelector("[data-previa-aviso]").textContent.trim(), medidas: document.querySelector("[data-previa-medidas]").textContent.trim() };
});
const escolherCor = (cor) => page.evaluate((c) => { const i = document.querySelector('#f-cfg [name="cor_principal"]'); i.value = c; i.dispatchEvent(new Event("input", { bubbles: true })); }, cor);

T("B6 Configurações: prévia e aviso acompanham a cor e o tema; voltar à cor original tira o aviso", async () => {
  await cfg("tema", "claro"); await cfg("cor_principal", "#a85e70"); await page.setViewportSize({ width: 1280, height: 900 }); await ir("config");
  let p = await lerPrevia(); resultado.config.push({ passo: "inicial", ...p });
  assert.equal(p.tema, "claro"); assert.equal(p.botao, "rgb(168, 94, 112)"); assert.equal(p.botaoTexto, "rgb(255, 255, 255)"); assert.equal(p.aviso, "", "cor padrão no claro: sem aviso");
  assert.match(p.medidas, /4,66:1/);
  // cor clara: texto escuro e indicador derivado, com aviso
  await escolherCor("#f2c94c"); p = await lerPrevia(); resultado.config.push({ passo: "#f2c94c claro", ...p });
  assert.equal(p.botao, "rgb(242, 201, 76)"); assert.equal(p.botaoTexto, "rgb(43, 17, 25)");
  assert.match(p.aviso, /Ajuste automático de contraste/); assert.match(p.aviso, /texto sobre a cor aparece escuro/); assert.match(p.aviso, /#F2C94C, continua salva exatamente como está/);
  assert.notEqual(p.foco, "rgb(242, 201, 76)", "foco usa o tom derivado");
  await page.screenshot({ path: path.join(SAIDA, "telas", "fase1-b6-config-1280-amarelo-claro.png") });
  // troca de tema no formulário: a prévia passa para o escuro sem salvar
  await page.check('#f-cfg input[name="tema"][value="escuro"]'); p = await lerPrevia(); resultado.config.push({ passo: "#f2c94c escuro", ...p });
  assert.equal(p.tema, "escuro"); assert.equal(p.superficie, "rgb(37, 31, 30)"); assert.equal(p.botaoTexto, "rgb(23, 19, 18)"); assert.match(p.aviso, /tema escuro/);
  await page.screenshot({ path: path.join(SAIDA, "telas", "fase1-b6-config-1280-amarelo-escuro.png") });
  // cor escura no escuro: indicador mais claro
  await escolherCor("#1e3a8a"); p = await lerPrevia(); resultado.config.push({ passo: "#1e3a8a escuro", ...p });
  assert.equal(p.botaoTexto, "rgb(255, 249, 247)"); assert.match(p.aviso, /tom mais claro/); assert.doesNotMatch(p.aviso, /texto sobre a cor/);
  // volta à configuração original (cor e tema): aviso some e a prévia volta a ser a da cor padrão
  await escolherCor("#a85e70"); await page.check('#f-cfg input[name="tema"][value="claro"]'); p = await lerPrevia(); resultado.config.push({ passo: "original", ...p });
  assert.equal(p.tema, "claro"); assert.equal(p.botao, "rgb(168, 94, 112)"); assert.equal(p.aviso, "");
  // nada foi gravado enquanto a prévia mudava
  assert.equal((await lerCfg()).find((x) => x[0] === "cor_principal")[1], "#a85e70");
});

T("B6 persistência: salvar grava só a cor escolhida (#e8a0b4, intacta), nenhuma cor derivada no banco; o app aplica os tokens derivados", async () => {
  await cfg("tema", "claro"); await cfg("cor_principal", "#a85e70"); await page.setViewportSize({ width: 1280, height: 900 }); await ir("config");
  const antes = await lerCfg();
  await escolherCor("#e8a0b4");
  await Promise.all([page.waitForEvent("load"), page.click("#f-cfg button[type=submit]")]); await page.waitForSelector("#vista > *:not(.skeleton)");
  const depois = await lerCfg();
  // o formulário grava os seus campos juntos (comportamento de antes): nenhuma chave fora deles, nada derivado da cor
  const CAMPOS = ["nome_sistema", "cor_principal", "cor_fundo", "tema", "agenda_inicio", "agenda_fim", "bloqueio_minutos", "backup_automatico", "backup_antes_atualizar"];
  const novas = depois.map((x) => x[0]).filter((k) => !antes.some((a) => a[0] === k));
  assert.deepEqual(novas.filter((k) => !CAMPOS.includes(k)), [], "chave nova fora dos campos do formulário");
  assert.deepEqual(depois.filter((x) => /accent|ink|strong|derivad|contraste/i.test(x[0]) || /^#[0-9a-f]{6}$/i.test(String(x[1])) && !["cor_principal", "cor_fundo"].includes(x[0])), [], "cor derivada gravada");
  assert.equal(depois.find((x) => x[0] === "cor_principal")[1], "#e8a0b4", "cor_principal gravada sem ajuste");
  const diff = depois.filter((x) => { const a = antes.find((y) => y[0] === x[0]); return a && String(a[1]) !== String(x[1]); }).map((x) => x[0]);
  resultado.config.push({ passo: "salvar", novas, alteradas: diff }); assert.deepEqual(diff, ["cor_principal"]);
  const tk = await page.evaluate(() => { const s = getComputedStyle(document.documentElement); return ["--accent", "--accent-ink", "--accent-strong"].map((t) => s.getPropertyValue(t).trim()); });
  assert.deepEqual(tk, ["#e8a0b4", "#2b1119", "#b17a8a"]);
  // trocar o tema não toca na cor gravada
  await cfg("tema", "escuro"); await ir("hoje");
  assert.equal((await lerCfg()).find((x) => x[0] === "cor_principal")[1], "#e8a0b4");
  assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--accent-ink").trim()), "#171312");
  await cfg("tema", "claro"); await cfg("cor_principal", "#a85e70");
});

for (const w of [320, 390]) {
  T(`B6 prévia em ${w}px: sem rolagem lateral, dentro da tela, grupo rotulado e aviso como região viva`, async () => {
    await cfg("tema", "claro"); await cfg("cor_principal", "#a85e70"); await page.setViewportSize({ width: w, height: 844 }); await ir("config");
    await escolherCor("#ffffff");
    const r = await page.evaluate(() => {
      const box = document.querySelector(".settings-preview-box"), aviso = document.querySelector("[data-previa-aviso]"), b = box.getBoundingClientRect();
      const filhos = [...box.children].map((e) => e.getBoundingClientRect()).map((x) => ({ l: x.left, r: x.right }));
      return { rolagem: document.documentElement.scrollWidth - document.documentElement.clientWidth, caixa: { l: b.left, r: b.right }, filhos, vw: innerWidth,
        papel: box.getAttribute("role"), rotulo: document.getElementById(box.getAttribute("aria-labelledby"))?.textContent, descricao: document.getElementById(box.getAttribute("aria-describedby"))?.textContent,
        aviso: { role: aviso.getAttribute("role"), live: aviso.getAttribute("aria-live"), texto: aviso.textContent, visivel: aviso.getClientRects().length > 0 } };
    });
    resultado.config.push({ passo: `responsivo ${w}`, ...r });
    await page.locator(".settings-preview").scrollIntoViewIfNeeded(); await page.screenshot({ path: path.join(SAIDA, "telas", `fase1-b6-config-${w}-branco.png`) });
    assert.ok(r.rolagem <= 0, `rolagem lateral de ${r.rolagem}px`); assert.ok(r.caixa.l >= 0 && r.caixa.r <= r.vw);
    for (const f of r.filhos) assert.ok(f.l >= r.caixa.l - 0.5 && f.r <= r.caixa.r + 0.5, "item da prévia fora da caixa");
    assert.equal(r.papel, "group"); assert.equal(r.rotulo, "Prévia da cor principal"); assert.match(r.descricao, /texto do botão/);
    assert.equal(r.aviso.role, "status"); assert.equal(r.aviso.live, "polite"); assert.ok(r.aviso.visivel); assert.match(r.aviso.texto, /Ajuste automático/);
    await escolherCor("#a85e70");
  });
}
