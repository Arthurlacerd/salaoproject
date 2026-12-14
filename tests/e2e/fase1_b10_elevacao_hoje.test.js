// 11.14.0 — Fase 1 da auditoria UX/UI, bloco B10 (piloto na tela Hoje): elevação e poluição visual (G1, G4 e AC2 locais).
// Critérios de aceitação, no Chromium, com o dia de tests/e2e/_dia_b8.js (relógio 10/12/2026 10:40; um atendimento em cada
// situação, duas pendências de dias anteriores e uma despesa), em 320, 390, 768 e 1280 px, tema claro e escuro:
//  E1  Elevação: no máximo UM elemento com sombra md (ou maior) na Hoje — o cartão "Próximo atendimento" — na primeira tela
//      e na página toda, contando a casca visível (menu, cabeçalho, barra inferior, botão flutuante). Sem próximo
//      atendimento (dia vazio) fica no máximo o botão do estado vazio.
//  E2  Zero sombra em campos, chips, selos, rótulos (eyebrow), tiles de leitura, cartões de agendamento, contêineres e atalhos;
//      sombra sm só na ação principal dos cartões, em "Consultar", em "Agendar" e no botão flutuante.
//  E3  Nenhum texto abaixo de 12 px na Hoje (inclui a casca: barra inferior em 320 px).
//  E4  Sem rolagem horizontal; o botão flutuante não toca a barra inferior e não cobre a última ação da página.
//  E5  Hierarquia: o indicador "Atendimentos" é neutro (sem destaque por posição) e igual aos demais; as abas de pasta
//      e os contornos de DS11 continuam (aba do próximo em --accent; contorno do foco mais grosso que o dos contêineres);
//      o contorno do foco é reforçado no escuro (a sombra quase some contra o fundo).
//  E6  Foco, hover e :active: todo elemento focado pelo teclado na Hoje tem anel ou contorno visível; a busca mantém o anel
//      de foco; hover dos atalhos e de "Mais ações" sobe 1 px com sombra sm (nunca md); os indicadores não "levantam".
//  E7  As demais telas não mudam: nenhuma delas tem .hoje-marca; a casca volta ao que era ao sair da Hoje (sombras sm no
//      cabeçalho, md nos painéis, barra inferior e botão flutuante como antes), nos dois temas.
//  E8  Funcionalidade: o texto da tela e o número de links, botões e campos são os mesmos com e sem o piloto (a classe é
//      o único acréscimo ao HTML).
// Capturas em tests/e2e/saida/telas/ e medidas em tests/e2e/saida/fase1_b10_elevacao_hoje.json (fora do git).
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { mkdirSync } from "node:fs";
import { semNavegador, versaoAtual, servidor, navegador, abrir, configurarAdmin, limpar, gravarSaida, SAIDA } from "./_ambiente.js";
import { semearDiaB8, AGORA_B8 } from "./_dia_b8.js";

const VP = { 320: 700, 390: 844, 768: 1024, 1280: 900 };
let dir, srv, nav, ctx, page; const resultado = {};
const T = (nome, fn, extra = {}) => test(nome, { skip: semNavegador, timeout: 300000, ...extra }, fn);

before(async () => {
  if (semNavegador) return;
  dir = versaoAtual(); srv = await servidor(dir); nav = await navegador();
  ctx = await nav.newContext({ viewport: { width: 1280, height: 900 }, timezoneId: "America/Sao_Paulo", locale: "pt-BR" });
  page = await ctx.newPage(); await page.clock.setFixedTime(new Date(AGORA_B8));
  await abrir(page, srv.url); await configurarAdmin(page); await semearDiaB8(page);
  mkdirSync(path.join(SAIDA, "telas"), { recursive: true });
});
after(async () => { if (semNavegador) return; gravarSaida("fase1_b10_elevacao_hoje.json", resultado); await nav.close(); await srv.fechar(); limpar(dir); });

const tema = (p, t) => p.evaluate(async (v) => { const D = await import("./js/data/database.js"); await D.definirConfig("tema", v); }, t);
async function ir(p, rota, espera = "#vista > *:not(.skeleton):not([data-anterior])") {
  await p.evaluate(() => { location.hash = "#/neutra-b10"; }); await p.waitForSelector("#vista .empty-state", { timeout: 15000 });
  await p.evaluate(() => document.querySelectorAll("#vista > *").forEach((e) => e.setAttribute("data-anterior", "")));
  await p.evaluate((h) => { location.hash = h; }, "#/" + rota); await p.waitForSelector(espera, { timeout: 15000 });
  await p.addStyleTag({ content: "*,*::before,*::after{transition:none!important;animation:none!important;caret-color:transparent!important}" });
  await p.mouse.move(0, 0);
}
/** Mede a tela aberta: sombras por tamanho e por papel, textos pequenos, rolagem horizontal. Roda no navegador. */
const medir = (p, vh) => p.evaluate((vh) => {
  const vis = (e) => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); return r.width > 0 && r.height > 0 && s.visibility !== "hidden" && s.display !== "none"; };
  const cls = (e) => e.tagName.toLowerCase() + (typeof e.className === "string" && e.className.trim() ? "." + e.className.trim().split(/\s+/).slice(0, 2).join(".") : "");
  const desloc = (s) => { const m = s.match(/(-?[\d.]+)px (-?[\d.]+)px/); return m ? Math.max(Math.abs(+m[1]), Math.abs(+m[2])) : 0; };
  const md = [], pequenos = [];
  for (const e of document.querySelectorAll("body *")) {
    if (!vis(e)) continue; const s = getComputedStyle(e), r = e.getBoundingClientRect();
    if (s.boxShadow !== "none" && desloc(s.boxShadow) >= 4) md.push({ el: cls(e), naTela: r.bottom > 0 && r.top < vh });
    const f = parseFloat(s.fontSize);
    if (f > 0 && f < 12 && [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) pequenos.push(cls(e) + " " + f);
  }
  return { md, pequenos, sobra: document.documentElement.scrollWidth - innerWidth };
}, vh);
/** A sombra calculada (deslocamento em px; 0 = nenhuma) do primeiro elemento visível de cada seletor. */
const sombras = (p, seletores) => p.evaluate((sel) => Object.fromEntries(sel.map((q) => {
  const e = [...document.querySelectorAll(q)].find((x) => { const r = x.getBoundingClientRect(); return r.width > 0 && r.height > 0; });
  if (!e) return [q, null]; const b = getComputedStyle(e).boxShadow; const m = b.match(/(-?[\d.]+)px (-?[\d.]+)px/); return [q, b === "none" || !m ? 0 : Math.max(Math.abs(+m[1]), Math.abs(+m[2]))];
})), seletores);

for (const t of ["claro", "escuro"]) for (const w of Object.keys(VP)) {
  T(`E1–E5 · Hoje · ${t} · ${w} px: um md, nada de sombra nos de leitura, 12 px, sem rolagem, FAB livre, hierarquia`, async () => {
    await tema(page, t); await page.setViewportSize({ width: +w, height: VP[w] }); await ir(page, "hoje", ".hoje-marca");
    const m = await medir(page, VP[w]);
    // E1
    assert.deepEqual(m.md.map((x) => x.el), ["section.panel.next-card"], `${t}/${w}: o único md é o próximo atendimento (${JSON.stringify(m.md)})`);
    // E3 e E4
    assert.deepEqual(m.pequenos, [], `${t}/${w}: texto abaixo de 12 px`); assert.equal(m.sobra, 0, `${t}/${w}: rolagem horizontal`);
    // E2: zero sombra nos elementos de leitura, contêineres, atalhos e casca
    const zero = await sombras(page, [".dash-hero", ".quick-actions .qa", ".dash-main > .panel:not(.next-card)", ".today-card", ".dash-side > .panel", ".mini-stats > div", ".ico-tile",
      ".eyebrow", ".badge", ".appt", ".act-btn:not(.act-primary)", ".progress", ".brand-mark", ".net-pill", ".profile-chip", ".appbar .icon-button", ".global-search input", ".bottom-nav", ".bottom-nav .nav-link.active", ".sidebar .nav-link.active"]);
    for (const [q, v] of Object.entries(zero)) if (v !== null) assert.equal(v, 0, `${t}/${w}: ${q} não deve ter sombra`);
    const nivel = await sombras(page, [".next-card", ".next-card .act-primary", ".appt .act-primary", ".fab", ".header-new"]);
    assert.equal(nivel[".next-card"], 4, "foco = md"); assert.equal(nivel[".next-card .act-primary"], 2.5, "Consultar = sm");
    for (const q of [".appt .act-primary", ".fab", ".header-new"]) if (nivel[q] !== null) assert.equal(nivel[q], 2.5, `${q} = sm`);
    // E4: o botão flutuante (só no celular) não toca a barra inferior nem cobre a última ação
    const fab = await page.evaluate(() => { const f = document.querySelector(".fab"), n = document.querySelector(".bottom-nav"); if (!f || getComputedStyle(f).display === "none") return null;
      const a = f.getBoundingClientRect(), b = n.getBoundingClientRect(); return { toca: !(a.bottom <= b.top || a.top >= b.bottom || a.right <= b.left || a.left >= b.right) }; });
    if (+w <= 390) { assert.ok(fab, `${t}/${w}: botão flutuante presente`); assert.equal(fab.toca, false, "o botão flutuante não toca a barra inferior"); }
    await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight)); await page.waitForTimeout(100);
    const coberto = await page.evaluate(() => { const f = document.querySelector(".fab"); if (!f || getComputedStyle(f).display === "none") return null; const fr = f.getBoundingClientRect();
      return [...document.querySelectorAll("#vista a, #vista button")].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.bottom > 0 && r.top < innerHeight && !(r.right <= fr.left || r.left >= fr.right || r.bottom <= fr.top || r.top >= fr.bottom); }).map((e) => e.textContent.trim().slice(0, 20)); });
    if (coberto) assert.deepEqual(coberto, [], `${t}/${w}: o botão flutuante cobre ${coberto}`);
    // E5: hierarquia
    const h = await page.evaluate(() => { const bg = (q) => getComputedStyle(document.querySelector(q)).backgroundColor, cor = (q) => getComputedStyle(document.querySelector(q)).color, bw = (q) => parseFloat(getComputedStyle(document.querySelector(q)).borderTopWidth);
      const cards = [...document.querySelectorAll(".dash-metrics .today-card")];
      return { fundos: cards.map((c) => getComputedStyle(c).backgroundColor), numeros: cards.map((c) => getComputedStyle(c.querySelector("strong")).color), rotulos: cards.map((c) => getComputedStyle(c.querySelector(".stat-label")).color),
        abaProx: getComputedStyle(document.querySelector(".next-card"), "::before").backgroundColor, abaInd: getComputedStyle(document.querySelector(".today-card"), "::before").backgroundColor, accent: getComputedStyle(document.documentElement).getPropertyValue("--accent").trim(),
        focoBorda: bw(".next-card"), contBorda: bw(".today-card"), focoCor: getComputedStyle(document.querySelector(".next-card")).borderTopColor, contCor: getComputedStyle(document.querySelector(".today-card")).borderTopColor, eyebrowFundo: bg(".next-card .eyebrow"), eyebrowCor: cor(".next-card .eyebrow") }; });
    assert.equal(new Set(h.fundos).size, 1, `${t}/${w}: os indicadores têm o mesmo fundo (nenhum em destaque por posição)`);
    assert.equal(new Set(h.numeros).size, 1); assert.equal(new Set(h.rotulos).size, 1);
    assert.notEqual(h.abaProx, h.abaInd, "a aba do próximo (accent) se distingue da dos indicadores (areia)");
    assert.ok(Math.round(h.focoBorda) >= Math.round(h.contBorda), "o foco tem contorno pelo menos tão grosso quanto o dos contêineres");
    if (t === "escuro") assert.notEqual(h.focoCor, h.contCor, "no escuro o foco tem contorno na cor de destaque");
    assert.equal(h.eyebrowFundo, "rgba(0, 0, 0, 0)", "o eyebrow do próximo é só contorno");
    resultado[`${t}-${w}`] = { md: m.md, pequenos: m.pequenos, nivel, h };
    await page.evaluate(() => scrollTo(0, 0)); await page.screenshot({ path: path.join(SAIDA, "telas", `fase1-b10-hoje-${t}-${w}.png`) });
  });
}

T("E6 · foco por teclado e hover/active (1280 px, claro e escuro)", async () => {
  for (const t of ["claro", "escuro"]) {
    await tema(page, t); await page.setViewportSize({ width: 1280, height: 900 }); await ir(page, "hoje", ".hoje-marca");
    // foco: a busca mantém o anel de 3 px
    await page.focus(".global-search input");
    const busca = await page.evaluate(() => getComputedStyle(document.activeElement).boxShadow); assert.match(busca, /0px 0px 0px 3px/, `${t}: a busca perdeu o anel de foco`); await page.evaluate(() => document.activeElement.blur());
    // teclado: todo elemento focado tem anel ou contorno
    await page.focus("body"); const semFoco = [];
    for (let i = 0; i < 70; i++) { await page.keyboard.press("Tab");
      const f = await page.evaluate(() => { const e = document.activeElement; if (!e || e === document.body || !e.matches(":focus-visible")) return null; const s = getComputedStyle(e);
        return { el: e.tagName.toLowerCase() + "." + String(e.className).split(" ")[0] + " " + (e.textContent || "").trim().slice(0, 18), ok: (s.outlineStyle !== "none" && parseFloat(s.outlineWidth) > 0) || /0px 0px 0px [2-9]px/.test(s.boxShadow) || s.borderTopColor !== s.backgroundColor }; });
      if (f && !f.ok) semFoco.push(f.el); }
    assert.deepEqual(semFoco, [], `${t}: elementos sem indicação de foco`);
    // hover: atalho e "Mais ações" sobem com sombra sm; o indicador não levanta
    await page.hover(".quick-actions .qa"); assert.deepEqual(Object.values(await sombras(page, [".quick-actions .qa:hover"])), [2.5], `${t}: hover do atalho = sm`);
    await page.hover(".appt .act-more"); assert.deepEqual(Object.values(await sombras(page, [".appt .act-more:hover"])), [2.5], `${t}: hover de "Mais ações" = sm`);
    await page.hover(".today-card"); const ind = await page.evaluate(() => { const s = getComputedStyle(document.querySelector(".today-card:hover")); return { sombra: s.boxShadow, mover: s.transform }; });
    assert.equal(ind.sombra, "none"); assert.ok(ind.mover === "none" || ind.mover === "matrix(1, 0, 0, 1, 0, 0)", `${t}: o indicador não levanta (${ind.mover})`);
    await page.mouse.move(0, 0);
  }
});

T("E1 · dia vazio (sem atendimentos): no máximo um md, nada abaixo de 12 px", async () => {
  const c = await nav.newContext({ viewport: { width: 390, height: 844 }, timezoneId: "America/Sao_Paulo", locale: "pt-BR" });
  const p = await c.newPage(); await p.clock.setFixedTime(new Date(AGORA_B8)); await abrir(p, srv.url); await configurarAdmin(p);
  for (const t of ["claro", "escuro"]) { await tema(p, t); await ir(p, "hoje", ".hoje-marca"); const m = await medir(p, 844);
    assert.equal(await p.evaluate(() => !!document.querySelector(".next-card")), false, "sem próximo atendimento");
    assert.ok(m.md.length <= 1, `${t}: no máximo um md, mesmo sem próximo atendimento (${JSON.stringify(m.md)})`); assert.deepEqual(m.pequenos, []); assert.equal(m.sobra, 0); }
  await c.close();
});

T("E7 · as demais telas não mudam: sem .hoje-marca; casca e painéis como antes, nos dois temas", async () => {
  const rotas = ["agenda", "agenda?modo=semana", "agenda?modo=lista", "atendimentos", "atendimento/novo", "atendimento/encaixe", "clientes", "cliente/novo", "servicos", "servico/novo", "painel", "financeiro",
    "financeiro?aba=pendencias", "despesas", "dados", "desfazer", "privacidade", "usuarios", "config", "minha-senha", "auditoria", "instalar", "integridade", "diagnostico", "manutencao", "sobre"];
  // valores medidos na 11.13.1 (main), antes do piloto: casca sm no cabeçalho, md nos painéis, md no botão flutuante, 6 px na barra inferior
  const ESPERADO = { 1280: { ".brand-mark": 2.5, ".net-pill": 2.5, ".profile-chip": 2.5, ".global-search input": 2.5, ".sidebar .nav-link.active": 2.5 },
    390: { ".brand-mark": 2.5, ".net-pill": 2.5, ".profile-chip": 2.5, ".global-search input": 2.5, ".bottom-nav": 6, ".bottom-nav .nav-link.active": 2.5, ".fab": 4 } };
  for (const t of ["claro", "escuro"]) for (const w of [1280, 390]) {
    await tema(page, t); await page.setViewportSize({ width: w, height: VP[w] });
    for (const r of rotas) { await ir(page, r); const marca = await page.evaluate(() => !!document.querySelector(".hoje-marca, .dash-hero, body:has(#vista > .hoje-marca) #vista"));
      assert.equal(marca, false, `${t}/${w}/${r}: a marca da Hoje aparece fora dela`);
      const s = await sombras(page, Object.keys(ESPERADO[w]));
      for (const [q, v] of Object.entries(ESPERADO[w])) if (s[q] !== null) assert.equal(s[q], v, `${t}/${w}/${r}: ${q} mudou (${s[q]} ≠ ${v})`); }
    await ir(page, "agenda"); const p4 = await sombras(page, [".panel"]); if (p4[".panel"] !== null) assert.equal(p4[".panel"], 4, `${t}/${w}: painel da Agenda deve manter md`);
    // sair da Hoje devolve a casca: Hoje → Painel
    await ir(page, "hoje", ".hoje-marca"); assert.equal((await sombras(page, [".net-pill"]))[".net-pill"], 0);
    await ir(page, "painel"); assert.equal((await sombras(page, [".net-pill"]))[".net-pill"], 2.5, `${t}/${w}: a casca não voltou ao sair da Hoje`);
  }
});

T("E8 · mesmo texto e mesmos controles com e sem o piloto", async () => {
  await tema(page, "claro"); await page.setViewportSize({ width: 1280, height: 900 }); await ir(page, "hoje", ".hoje-marca");
  const com = await page.evaluate(() => ({ texto: document.querySelector("#vista").innerText.replace(/\s+/g, " ").trim(), controles: document.querySelectorAll("#vista a, #vista button, #vista input, #vista select").length }));
  const sem = await page.evaluate(() => { document.querySelector(".hoje-marca").classList.remove("hoje-marca"); // a classe é o único acréscimo ao HTML: sem ela o piloto não vale
    return { texto: document.querySelector("#vista").innerText.replace(/\s+/g, " ").trim(), controles: document.querySelectorAll("#vista a, #vista button, #vista input, #vista select").length, md: [...document.querySelectorAll("body *")].filter((e) => { const m = getComputedStyle(e).boxShadow.match(/(-?[\d.]+)px (-?[\d.]+)px/); return m && Math.max(Math.abs(+m[1]), Math.abs(+m[2])) >= 4; }).length }; });
  assert.equal(com.texto.replace(/\s+/g, " "), sem.texto.replace(/\s+/g, " ")); assert.equal(com.controles, sem.controles);
  assert.ok(sem.md > 1, "sem a classe a tela volta ao desenho anterior (vários md): o escopo é só a classe");
});
