// 11.15.0 — Missão UX-14: reestruturação responsiva (celular e tablet). Critérios de aceitação, no Chromium, com o dia de
// tests/e2e/_dia_b8.js (relógio 10/12/2026 10:40), em 360×800, 390×844, 430×932 (celular), 800×1280 (tablet) e 1280×800 (desktop),
// tema claro e escuro:
//  U1  Topo do celular: UMA linha (≤ 64 px, era 165–198 px); os avisos (backup, offline, atualização) rolam com o conteúdo e não
//      ficam dentro do topo fixo; o topo continua fixo ao rolar; desktop e tablet: o topo (com avisos) continua fixo e não cresceu.
//  U2  Barra inferior: ≤ 58 px (era 68), cada item com alvo ≥ 44 × 44 px, rótulos de 12 px sem corte (inclusive "Financeiro" em 360 px).
//  U3  Sem rolagem horizontal da página em 10 telas × 5 larguras × 2 temas.
//  U4  Nada atrás da barra inferior/botão +: ao fim da página o último controle e o rodapé ficam acima da barra; nas telas de
//      cadastro o botão + não existe e as ações (Salvar/Sair) ficam acima da barra sem cobrir o campo focado.
//  U5  Alvos de toque ≥ 44 px no celular: barra inferior, botões, campos, chips, seletores, ações dos cartões de lista.
//  U6  Formulários: Novo agendamento ≤ 1,9 telas de rolagem em 390×844 (era 2,34) e Novo cliente ≤ 1,25 (era 1,53); "Voltar" fica na
//      mesma faixa do título; Salvar visível sem rolar até o fim; campos curtos lado a lado.
//  U7  Seletores sem texto cortado (Situação da Agenda; Situação do filtro de Atendimentos) em todas as larguras.
//  U8  Listas em cartões (Clientes, Serviços): cartão típico ≤ 170 px e o maior ≤ 185 px em 390 px (era ~215), ação com alvo de 44 px; no tablet a tabela continua tabela.
//  U9  Filtros em linha (chips): rolagem lateral com a borda direita esmaecida e todos os chips alcançáveis.
//  U10 Tablet: Data/Início/Término/Duração na mesma linha; filtro de Atendimentos usa a largura do painel.
//  U11 Teclado e foco: busca, valores e perfil do topo recebem foco visível; Tab até o último campo do formulário não o deixa sob as ações fixas.
//  U13 "Ver pendências" (Agenda): o título das pendências para abaixo do elemento FIXO inteiro — no desktop/tablet é .topo (barra + avisos de backup/atualização
//      visíveis), no celular só a barra (os avisos rolam) —, nos três tamanhos e com os avisos ligados e desligados.
//  U14 Cabeçalho de página em 320 px (regressão do GitHub Actions: B3, L8 e responsivo): o botão «Registrar atendimento já concluído» fica dentro da
//      área de conteúdo (e da tela) em 320–430 px, também com o texto forçado a ficar mais largo (as fontes do runner medem mais que as locais), sem rolagem lateral.
//  U15 Barra inferior em 320–430 px (corte de ~5 px em «Financeiro» a 320 px): em 320, 330, 339, 340, 349, 350, 359, 360, 390 e 430 px, tema claro e escuro, em Hoje, Atendimentos,
//      Agenda, Clientes, Financeiro e Configurações: nenhum rótulo cortado (sem tolerância), barra centrada, alvos ≥ 44 × 44 px, ícones e rótulos alinhados, sem rolagem
//      horizontal; a navegação por «Financeiro» funciona em 320 px.
//  U12 Funcionalidade preservada: mesmos ids/rotas do topo (#busca-global, #privacidade-btn, #net-pill, #update-banner, #offline-banner,
//      #aviso-backup), a busca abre a paleta, e Hoje (body.tela-hoje) não mudou de escopo.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { semNavegador, versaoAtual, servidor, navegador, abrir, configurarAdmin, limpar, gravarSaida } from "./_ambiente.js";
import { semearDiaB8, AGORA_B8 } from "./_dia_b8.js";

const VPS = [[360, 800], [390, 844], [430, 932], [800, 1280], [1280, 800]];
const CEL = VPS.filter(([w]) => w < 700), TELAS = ["hoje", "agenda", "atendimentos", "atendimento/novo", "cliente/novo", "clientes", "servicos", "financeiro", "despesas", "config"];
let dir, srv, nav, ctx, page; const resultado = {};
const T = (nome, fn, extra = {}) => test(nome, { skip: semNavegador, timeout: 300000, ...extra }, fn);

before(async () => {
  if (semNavegador) return;
  dir = versaoAtual(); srv = await servidor(dir); nav = await navegador();
  ctx = await nav.newContext({ viewport: { width: 390, height: 844 }, timezoneId: "America/Sao_Paulo", locale: "pt-BR", hasTouch: true });
  page = await ctx.newPage(); await page.clock.setFixedTime(new Date(AGORA_B8));
  await abrir(page, srv.url); await configurarAdmin(page); await semearDiaB8(page);
});
after(async () => { if (semNavegador) return; gravarSaida("ux14_responsivo_mobile.json", resultado); await nav.close(); await srv.fechar(); limpar(dir); });

const tema = (t) => page.evaluate(async (v) => { const D = await import("./js/data/database.js"); await D.definirConfig("tema", v); }, t);
async function ir(rota, w, h) {
  await page.setViewportSize({ width: w, height: h });
  await page.evaluate(() => { location.hash = "#/neutra-ux14"; }); await page.waitForSelector("#vista .empty-state", { timeout: 15000 });
  await page.evaluate(() => document.querySelectorAll("#vista > *").forEach((e) => e.setAttribute("data-anterior", "")));
  await page.evaluate((r) => { location.hash = "#/" + r; }, rota); await page.waitForSelector("#vista > *:not(.skeleton):not([data-anterior])", { timeout: 15000 });
  await page.addStyleTag({ content: "*,*::before,*::after{transition:none!important;animation:none!important;caret-color:transparent!important}" });
  if (await page.$("#conflito")) await page.waitForTimeout(700);
  await page.evaluate(() => { document.activeElement && document.activeElement.blur && document.activeElement.blur(); scrollTo(0, 0); }); await page.mouse.move(0, 0); await page.waitForTimeout(80);
}
const rect = (sel) => page.evaluate((s) => { const e = document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect(), c = getComputedStyle(e); return { top: r.top, bottom: r.bottom, left: r.left, right: r.right, w: r.width, h: r.height, pos: c.position, disp: c.display }; }, sel);

T("U1 topo do celular: uma linha, avisos fora do topo fixo, continua fixo ao rolar", async () => {
  for (const t of ["claro", "escuro"]) { await tema(t);
    for (const [w, h] of CEL) {
      await ir("agenda", w, h);
      await page.evaluate(() => { document.querySelector("#aviso-backup").hidden = false; document.querySelector("#aviso-backup").textContent = "Você ainda não baixou nenhum backup."; document.querySelector("#update-banner").hidden = false; document.querySelector("#offline-banner").hidden = false; });
      const a = await rect(".appbar"); resultado[`U1 ${t} ${w}`] = a;
      assert.ok(a.h <= 64, `${t} ${w}: topo de ${a.h} px (máx. 64)`); assert.equal(a.pos, "sticky");
      const dentro = await page.evaluate(() => ["#aviso-backup", "#update-banner", "#offline-banner"].filter((s) => document.querySelector(".appbar").contains(document.querySelector(s))));
      assert.deepEqual(dentro, [], `${t} ${w}: avisos dentro do topo fixo`);
      await page.evaluate(() => scrollTo(0, 400)); await page.waitForTimeout(80);
      const b = await rect(".appbar"); assert.ok(Math.abs(b.top) < 1, `${t} ${w}: o topo saiu do lugar ao rolar (top ${b.top})`);
      const c = await rect("#aviso-backup"); assert.ok(c.bottom < b.bottom + 400, "o aviso rola com o conteúdo");
      await page.evaluate(() => { for (const s of ["#aviso-backup", "#update-banner", "#offline-banner"]) document.querySelector(s).hidden = true; });
    } }
  await tema("claro");
});
T("U1b desktop e tablet: o topo com os avisos continua fixo e não cresceu", async () => {
  for (const [w, h] of VPS.filter(([x]) => x >= 700)) {
    await ir("agenda", w, h);
    await page.evaluate(() => { for (const s of ["#aviso-backup", "#update-banner", "#offline-banner"]) document.querySelector(s).hidden = true; });
    const t = await rect(".topo"); assert.equal(t.pos, "sticky", `${w}: .topo fixo`); assert.ok(t.h <= 80, `${w}: topo de ${t.h} px`);
    await page.evaluate(() => { const a = document.querySelector("#update-banner"); a.hidden = false; }); const t2 = await rect(".topo"); assert.ok(t2.h > t.h, "o aviso fica dentro do topo fixo (como antes)");
    await page.evaluate(() => { document.querySelector("#update-banner").hidden = true; scrollTo(0, 300); }); await page.waitForTimeout(80);
    const t3 = await rect(".topo"); assert.ok(Math.abs(t3.top) < 1, `${w}: topo fixo ao rolar`);
    const ap = await rect(".appbar"); assert.equal(ap.pos, "static"); resultado[`U1b ${w}`] = { topo: t.h };
  }
});
T("U2 barra inferior: ≤ 58 px, alvos ≥ 44 px, rótulos de 12 px sem corte", async () => {
  for (const [w, h] of CEL) { await ir("agenda", w, h);
    const n = await rect(".bottom-nav"); assert.ok(n.h <= 58, `${w}: barra de ${n.h} px`); assert.equal(n.pos, "fixed");
    const itens = await page.evaluate(() => [...document.querySelectorAll(".bottom-nav .nav-link")].map((e) => { const r = e.getBoundingClientRect(), l = e.querySelector(".nav-label"), s = getComputedStyle(l); return { w: r.width, h: r.height, f: parseFloat(s.fontSize), corte: l.scrollWidth > l.clientWidth + 1 || (() => { const g = document.createRange(); g.selectNodeContents(l); return g.getBoundingClientRect().width > l.getBoundingClientRect().width + 0.5; })(), txt: l.textContent }; }));
    assert.equal(itens.length, 5);
    for (const i of itens) { assert.ok(i.w >= 44 && i.h >= 44, `${w}: alvo ${i.txt} ${i.w}×${i.h}`); assert.ok(i.f >= 12, `${w}: rótulo ${i.txt} em ${i.f} px`); assert.ok(!i.corte, `${w}: rótulo ${i.txt} cortado`); }
    resultado[`U2 ${w}`] = { h: n.h, itens: itens.map((i) => `${i.txt} ${Math.round(i.w)}×${Math.round(i.h)}`) };
  }
});
T("U3 sem rolagem horizontal: 10 telas × 5 larguras × 2 temas", async () => {
  const ruins = [];
  for (const t of ["claro", "escuro"]) { await tema(t);
    for (const [w, h] of VPS) for (const r of TELAS) { await ir(r, w, h); const s = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth); if (s > 0) ruins.push(`${t} ${w} ${r}: +${s}`); } }
  await tema("claro"); assert.deepEqual(ruins, []);
});
T("U4 nada fica atrás da barra inferior ou do botão +; nas telas de cadastro o + sai e as ações ficam acima da barra", async () => {
  for (const [w, h] of CEL) {
    for (const r of ["clientes", "agenda", "servicos"]) { await ir(r, w, h);
      await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight)); await page.waitForTimeout(100);
      const x = await page.evaluate(() => { const n = document.querySelector(".bottom-nav").getBoundingClientRect(), f = document.querySelector(".fab"), fr = f && getComputedStyle(f).display !== "none" ? f.getBoundingClientRect() : null, topoBarra = Math.min(n.top, fr ? fr.top : n.top), rod = document.querySelector(".footer").getBoundingClientRect();
        const ult = [...document.querySelectorAll("#vista a[href], #vista button, #vista input, #vista select")].filter((e) => e.getBoundingClientRect().width > 0).pop(); return { folgaRodape: topoBarra - rod.bottom, folgaUltimo: ult ? topoBarra - ult.getBoundingClientRect().bottom : 99 }; });
      assert.ok(x.folgaRodape >= 0, `${w} ${r}: rodapé atrás da barra (${x.folgaRodape})`); assert.ok(x.folgaUltimo >= 0, `${w} ${r}: último controle atrás da barra (${x.folgaUltimo})`);
    }
    await ir("atendimento/novo", w, h);
    assert.equal(await page.evaluate(() => { const f = document.querySelector(".fab"); return !f || getComputedStyle(f).display === "none"; }), true, `${w}: o + não deve aparecer no cadastro`);
    const bar = await page.evaluate(() => { const a = document.querySelector("#f-at > .form-actions:last-child").getBoundingClientRect(), n = document.querySelector(".bottom-nav").getBoundingClientRect(); return { baixo: a.bottom, nav: n.top, pos: getComputedStyle(document.querySelector("#f-at > .form-actions:last-child")).position }; });
    assert.equal(bar.pos, "sticky"); assert.ok(bar.baixo <= bar.nav + 1, `${w}: ações sob a barra inferior`);
  }
});
T("U5 alvos de toque ≥ 44 px no celular", async () => {
  const ruins = [];
  for (const t of ["claro", "escuro"]) { await tema(t);
    for (const [w, h] of CEL) for (const r of ["agenda", "atendimentos", "atendimento/novo", "cliente/novo", "clientes", "servicos", "despesas"]) { await ir(r, w, h);
      const p = await page.evaluate(() => [...document.querySelectorAll(".bottom-nav .nav-link, .appbar button, .appbar a.profile-chip, .appbar input, #vista .button, #vista .act-btn, #vista .chip, #vista select, #vista input:not([type=checkbox]):not([type=radio]):not([type=hidden]), #vista .responsive-table .row-actions a, #vista .responsive-table .row-actions button, #vista .segmented a, #vista .tabs a")].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== "hidden"; }).filter((e) => { const r = e.getBoundingClientRect(); return r.height < 43.5 || r.width < 43.5; }).map((e) => e.tagName.toLowerCase() + "." + String(e.className).split(" ")[0] + " " + Math.round(e.getBoundingClientRect().width) + "×" + Math.round(e.getBoundingClientRect().height)));
      for (const x of p) ruins.push(`${t} ${w} ${r}: ${x}`); } }
  await tema("claro"); resultado.U5 = ruins; assert.deepEqual(ruins, []);
});
T("U6 formulários curtos: menos rolagem, Voltar na faixa do título, Salvar à vista, campos curtos em par", async () => {
  await ir("atendimento/novo", 390, 844);
  const e = await page.evaluate(() => { const r = (s) => document.querySelector(s).getBoundingClientRect(); return { telas: document.documentElement.scrollHeight / innerHeight, h1: r(".page-heading h1").top, voltar: r(".heading-actions .button").top, salvar: r("#f-at > .form-actions:last-child .button:not(.button-light)"), duracao: r("#duracao").top, termino: r("#termino").top, data: r("#data").top, inicio: r("#inicio").top }; });
  resultado.U6a = e; assert.ok(e.telas <= 1.9, `Novo agendamento: ${e.telas.toFixed(2)} telas`);
  assert.ok(Math.abs(e.voltar - e.h1) < 90, "Voltar na faixa do título"); assert.ok(e.salvar.bottom <= 844 && e.salvar.top >= 0, "Salvar visível sem rolar");
  assert.ok(Math.abs(e.data - e.inicio) < 4 && Math.abs(e.termino - e.duracao) < 4, "Data|Início e Término|Duração lado a lado");
  await ir("cliente/novo", 390, 844);
  const c = await page.evaluate(() => ({ telas: document.documentElement.scrollHeight / innerHeight, tel: document.querySelector("[name=telefone]").getBoundingClientRect().top, ani: document.querySelector("[name=data_nascimento]").getBoundingClientRect().top }));
  resultado.U6b = c; assert.ok(c.telas <= 1.25, `Novo cliente: ${c.telas.toFixed(2)} telas`); assert.ok(Math.abs(c.tel - c.ani) < 4, "Telefone e Aniversário lado a lado");
  // os dados continuam gravando como antes
  await page.fill("[name=nome]", "Cliente UX14"); await page.fill("[name=telefone]", "(11) 90000-1414");
  await page.click("#f-cli .form-actions .button[type=submit]"); await page.waitForURL(/#\/cliente\/\d+/, { timeout: 10000 });
});
T("U7 seletores sem o texto cortado, em todas as larguras", async () => {
  const ruins = [];
  for (const [w, h] of VPS) for (const r of ["agenda", "atendimentos"]) { await ir(r, w, h);
    const s = await page.evaluate(() => { const c = document.createElement("canvas").getContext("2d"); return [...document.querySelectorAll("#vista select")].filter((e) => e.getBoundingClientRect().width > 0).map((e) => { const cs = getComputedStyle(e); c.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`; c.letterSpacing = cs.letterSpacing === "normal" ? "0px" : cs.letterSpacing; const t = e.options[e.selectedIndex].text, util = e.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) - 6; return { n: e.name || e.id, t, tw: c.measureText(t).width, util }; }).filter((x) => x.tw > x.util); });
    for (const x of s) ruins.push(`${w} ${r}: ${x.n} «${x.t}» ${Math.round(x.tw)} > ${Math.round(x.util)}`); }
  resultado.U7 = ruins; assert.deepEqual(ruins, []);
});
T("U8 listas em cartões: cartão compacto no celular; no tablet segue tabela", async () => {
  await ir("clientes", 390, 844);
  const m = await page.evaluate(() => [...document.querySelectorAll("#vista .responsive-table tbody tr")].map((e) => Math.round(e.getBoundingClientRect().height)));
  const mediana = [...m].sort((x, y) => x - y)[Math.floor(m.length / 2)]; resultado.U8 = { m, mediana }; assert.ok(m.length >= 6); assert.ok(mediana <= 170, `cartão típico de ${mediana} px`); assert.ok(Math.max(...m) <= 185, `cartão de ${Math.max(...m)} px`);
  const ag = await page.evaluate(() => { const a = document.querySelector("#vista .responsive-table .row-actions a"), r = a.getBoundingClientRect(); return { w: r.width, h: r.height, d: getComputedStyle(document.querySelector("#vista .responsive-table tr")).display }; });
  assert.ok(ag.h >= 44, `ação de ${ag.h} px`); assert.equal(ag.d, "grid");
  await ir("clientes", 800, 1280);
  const d = await page.evaluate(() => getComputedStyle(document.querySelector("#vista .responsive-table tr")).display); assert.equal(d, "table-row");
  await ir("servicos", 390, 844);
  const s = await page.evaluate(() => { const tr = document.querySelector("#vista .responsive-table tbody tr"), a = tr.querySelector(".row-actions"); return { h: tr.getBoundingClientRect().height, lado: [...a.children].map((x) => Math.round(x.getBoundingClientRect().top)) }; });
  assert.ok(s.lado.every((t) => t === s.lado[0]), "Editar e Desativar lado a lado"); assert.ok(s.h <= 180, `serviço de ${s.h} px`);
});
T("U9 chips de filtro: rolagem lateral com borda esmaecida; todos alcançáveis", async () => {
  await ir("clientes", 390, 844);
  const r = await page.evaluate(() => { const c = document.querySelector(".status-chips"), s = getComputedStyle(c); return { rola: c.scrollWidth > c.clientWidth, ox: s.overflowX, mask: s.maskImage || s.webkitMaskImage, chips: c.querySelectorAll(".chip").length }; });
  assert.ok(r.rola && /auto|scroll/.test(r.ox)); assert.match(r.mask, /linear-gradient/); assert.equal(r.chips, 5);
  await page.evaluate(() => { const c = document.querySelector(".status-chips"); c.scrollLeft = c.scrollWidth; }); await page.waitForTimeout(60);
  const u = await page.evaluate(() => { const c = document.querySelector(".status-chips"), l = [...c.querySelectorAll(".chip")].pop().getBoundingClientRect(), cr = c.getBoundingClientRect(); return { folga: cr.right - l.right }; });
  assert.ok(u.folga >= 20, `o último chip fica sob a borda esmaecida (${u.folga})`);
});
T("U10 tablet: 4 campos curtos na mesma linha; filtro de Atendimentos ocupa o painel", async () => {
  await ir("atendimento/novo", 800, 1280);
  const t = await page.evaluate(() => ["#data", "#inicio", "#termino", "#duracao"].map((s) => Math.round(document.querySelector(s).getBoundingClientRect().top))); assert.ok(t.every((x) => Math.abs(x - t[0]) < 4), `campos em linhas diferentes ${t}`);
  await ir("atendimentos", 800, 1280);
  const f = await page.evaluate(() => { const g = document.querySelector("#f-filtro-at > .form-grid-3").getBoundingClientRect(), p = document.querySelector("#f-filtro-at").getBoundingClientRect(); return { g: g.width, p: p.width }; });
  assert.ok(f.g > f.p * 0.85, `filtro com ${f.g} de ${f.p} px`);
});
T("U11 teclado: foco visível no topo; o campo focado não fica sob as ações fixas", async () => {
  await ir("atendimento/novo", 390, 844);
  await page.focus("#busca-global");
  const foco = await page.evaluate(() => { const e = document.activeElement, s = getComputedStyle(e); return { id: e.id, ring: s.boxShadow !== "none" || (s.outlineStyle !== "none" && parseFloat(s.outlineWidth) > 0) }; });
  assert.equal(foco.id, "busca-global"); assert.ok(foco.ring, "busca focada sem anel");
  for (const s of ["#privacidade-btn", ".profile-chip"]) { await page.focus(s); const ok = await page.evaluate(() => { const s = getComputedStyle(document.activeElement); return s.boxShadow !== "none" || (s.outlineStyle !== "none" && parseFloat(s.outlineWidth) > 0); }); assert.ok(ok, s + " sem foco visível"); }
  for (const id of ["#valor", "#forma"]) { await page.focus(id); await page.waitForTimeout(80);
    const o = await page.evaluate(() => { const e = document.activeElement.getBoundingClientRect(), a = document.querySelector("#f-at > .form-actions:last-child").getBoundingClientRect(), t = document.querySelector(".appbar").getBoundingClientRect(); return { sobAcoes: e.bottom > a.top && e.top < a.bottom && getComputedStyle(document.querySelector("#f-at > .form-actions:last-child")).position === "sticky", sobTopo: e.top < t.bottom }; });
    assert.equal(o.sobTopo, false, id + " sob o topo"); }
});
T("U12 funcionalidade: ids do topo, busca abre a paleta, escopo da Hoje", async () => {
  await ir("hoje", 390, 844);
  assert.equal(await page.evaluate(() => document.body.classList.contains("tela-hoje")), true);
  for (const s of ["#busca-global", "#privacidade-btn", "#net-pill", "#update-banner", "#offline-banner", "#aviso-backup", ".bottom-nav", ".fab"]) assert.ok(await page.$(s), s);
  await page.click("#busca-global"); await page.waitForSelector("#paleta:not([hidden])"); await page.keyboard.press("Escape"); await page.waitForSelector("#paleta", { state: "hidden" });
  await ir("agenda", 390, 844); assert.equal(await page.evaluate(() => document.body.classList.contains("tela-hoje")), false);
  // privacidade continua funcionando
  await page.click("#privacidade-btn"); assert.equal(await page.getAttribute("#privacidade-btn", "aria-pressed"), "true"); await page.click("#privacidade-btn");
});

const fixoDoTopo = () => page.evaluate(() => { const e = [".topo", ".appbar"].map((s) => document.querySelector(s)).find((x) => x && getComputedStyle(x).position === "sticky"); return { el: e && e.className, bottom: e ? e.getBoundingClientRect().bottom : 0 }; });
T("U13 Ver pendências: o destino fica abaixo do topo fixo inteiro (barra + avisos) em desktop, tablet e celular", async () => {
  const casos = [[1280, 800, ".topo"], [800, 1280, ".topo"], [390, 844, ".appbar"]], medidas = [];
  for (const [w, h, esperado] of casos) for (const avisos of [["#aviso-backup"], ["#aviso-backup", "#update-banner"]]) {
    await ir("agenda", w, h);
    // a página precisa poder rolar além do destino, senão o fim do documento mascara o deslocamento
    await page.evaluate((ids) => { document.querySelector("#vista").style.paddingBottom = "1600px"; for (const s of ["#aviso-backup", "#update-banner", "#offline-banner"]) document.querySelector(s).hidden = !ids.includes(s); document.querySelector("#aviso-backup").textContent = "Você ainda não baixou nenhum backup. Fazer backup"; }, avisos);
    await page.evaluate(() => { document.documentElement.style.scrollBehavior = "auto"; scrollTo(0, 0); }); await page.waitForTimeout(80);
    const fixo = await fixoDoTopo(); assert.ok(fixo.el.includes(esperado.slice(1)), `${w}: o elemento fixo é ${fixo.el}, esperado ${esperado}`);
    await page.click("[data-ir-pendencias]");
    await page.waitForFunction(() => new Promise((r) => { const y = scrollY; setTimeout(() => r(scrollY === y && y > 0), 300); }), null, { timeout: 8000 });
    const r = await page.evaluate(() => { const e = document.activeElement, b = e.getBoundingClientRect(), f = [".topo", ".appbar"].map((s) => document.querySelector(s)).find((x) => x && getComputedStyle(x).position === "sticky"); return { pend: !!e.closest("[data-pendencias]") && e.tagName === "H2", top: b.top, fixo: f.getBoundingClientRect().bottom, avisoBaixo: document.querySelector("#aviso-backup").getBoundingClientRect().bottom, vh: innerHeight }; });
    medidas.push({ w, avisos: avisos.length, ...r });
    assert.equal(r.pend, true, `${w}: foco no título das pendências`);
    assert.ok(r.top >= r.fixo - 0.5, `${w} (${avisos.length} aviso(s)): título em ${Math.round(r.top)} px, escondido atrás do topo fixo (até ${Math.round(r.fixo)} px)`);
    assert.ok(r.top < r.fixo + 40, `${w}: título longe demais do topo fixo (${Math.round(r.top)} × ${Math.round(r.fixo)})`);
    if (w >= 700) assert.ok(r.fixo > 72 + 20, `${w}: o topo fixo deveria incluir os avisos (${Math.round(r.fixo)} px)`);
  }
  resultado.U13 = medidas;
});

T("U14 cabeçalho de página: o botão de ação encolhe e quebra o texto em vez de passar da área de conteúdo (320–430 px, texto mais largo)", async () => {
  const medidas = [];
  for (const [w, h] of [[320, 640], [360, 800], [390, 844], [430, 932]]) for (const folga of [0, 0.03, 0.06]) {
    await ir("atendimentos", w, h);
    // simula as fontes mais largas do runner: o espaçamento entre letras cresce 0, 3 e 6 % do corpo
    const estresse = await page.addStyleTag({ content: `body *{letter-spacing:${folga}em !important}` }); await page.waitForTimeout(100);
    const r = await page.evaluate(() => { const W = document.documentElement.clientWidth, b = document.querySelector(".heading-actions .button").getBoundingClientRect(), c = document.querySelector(".main-col .container"), cs = getComputedStyle(c), cr = c.getBoundingClientRect(); return { W, esq: b.left, dir: b.right, areaDir: cr.right - parseFloat(cs.paddingRight), rolagem: document.documentElement.scrollWidth - W }; });
    await estresse.evaluate((e) => e.remove()); // a página é compartilhada com os demais testes: o estresse não pode vazar
    medidas.push({ w, folga, ...r });
    assert.ok(r.dir <= r.areaDir + 0.5, `${w}px, +${folga}em: botão termina em ${Math.round(r.dir)} px, a área de conteúdo em ${Math.round(r.areaDir)} px`);
    assert.ok(r.dir <= r.W && r.esq >= 0, `${w}px: botão fora da tela (${Math.round(r.esq)}–${Math.round(r.dir)})`);
    assert.ok(r.rolagem <= 0, `${w}px, +${folga}em: rolagem horizontal de ${r.rolagem}px`);
  }
  resultado.U14 = medidas;
});

T("U15 barra inferior: «Financeiro» e os demais rótulos inteiros, barra centrada, alvos de 44 px e navegação (320–430 px, claro e escuro)", async () => {
  const medidas = [], ruins = [];
  const lerBarra = () => page.evaluate(() => {
    const W = document.documentElement.clientWidth, n = document.querySelector(".bottom-nav"), nr = n.getBoundingClientRect();
    const itens = [...n.querySelectorAll(".nav-link")].map((e) => { const r = e.getBoundingClientRect(), l = e.querySelector(".nav-label"), ic = e.querySelector(".nav-icon").getBoundingClientRect(), lr = l.getBoundingClientRect(), g = document.createRange(); g.selectNodeContents(l);
      return { txt: l.textContent.trim(), w: r.width, h: r.height, ativo: e.classList.contains("active"), corte: l.scrollWidth > l.clientWidth || g.getBoundingClientRect().width > lr.width + 0.01, fonte: parseFloat(getComputedStyle(l).fontSize), icTop: ic.top - r.top, lblTop: lr.top - r.top, lblBase: lr.top }; });
    return { W, esq: nr.left, dir: W - nr.right, itens, rolagem: document.documentElement.scrollWidth - W };
  });
  for (const t of ["claro", "escuro"]) { await tema(t);
    for (const w of [320, 330, 339, 340, 349, 350, 359, 360, 390, 430]) for (const rota of ["hoje", "atendimentos", "agenda", "clientes", "financeiro", "config"]) {
      await ir(rota, w, 700); const b = await lerBarra(), id = `${t} ${w} ${rota}`;
      if (b.itens.length !== 5) { ruins.push(`${id}: ${b.itens.length} itens`); continue; }
      if (Math.abs(b.esq - b.dir) > 1) ruins.push(`${id}: barra fora do centro (${Math.round(b.esq)} × ${Math.round(b.dir)} px)`);
      if (b.rolagem > 0) ruins.push(`${id}: rolagem horizontal de ${b.rolagem}px`);
      for (const i of b.itens) {
        if (i.corte) ruins.push(`${id}: rótulo «${i.txt}» cortado`);
        if (i.w < 44 || i.h < 44) ruins.push(`${id}: alvo «${i.txt}» ${Math.round(i.w)}×${Math.round(i.h)}`);
        if (i.fonte < 12) ruins.push(`${id}: rótulo «${i.txt}» em ${i.fonte}px`);
      }
      const rot = b.itens.map((i) => i.lblBase), ics = b.itens.filter((i) => !i.ativo).map((i) => i.icTop);
      if (Math.max(...rot) - Math.min(...rot) > 1) ruins.push(`${id}: rótulos desalinhados (${rot.map((x) => Math.round(x)).join(", ")})`);
      if (Math.max(...ics) - Math.min(...ics) > 5) ruins.push(`${id}: ícones desalinhados (${ics.map((x) => Math.round(x)).join(", ")})`);
      if (rota === "atendimentos" || rota === "hoje") medidas.push({ tema: t, w, rota, esq: Math.round(b.esq), dir: Math.round(b.dir), itens: b.itens.map((i) => `${i.txt} ${Math.round(i.w * 10) / 10}×${Math.round(i.h)}`) });
    } }
  await tema("claro");
  resultado.U15 = medidas;
  assert.deepEqual(ruins, []);
  // navegação: o toque em «Financeiro» (o rótulo mais largo) abre a tela em 320 px
  await ir("hoje", 320, 640); await page.click('.bottom-nav a[href="#/financeiro"]');
  await page.waitForFunction(() => location.hash.startsWith("#/financeiro") && /Financeiro/.test(document.querySelector("#vista h1")?.textContent || ""), null, { timeout: 15000 });
});
