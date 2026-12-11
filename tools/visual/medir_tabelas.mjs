#!/usr/bin/env node
// Salão.gestão — medições e comparação visual do B7 (11.11.0): tabelas no tablet e cortes de layout (R1 e R2).
//
// Abre DUAS cópias do app no Chromium, com os mesmos dados (tests/e2e/_tabelas_b7.js) e o mesmo relógio:
//   "antes"  = a referência --antes (main da 11.10.7);
//   "depois" = a mesma referência com as pastas css/ e js/ da árvore de trabalho (menos js/versao.js), integridade
//              refeita pelo build oficial — isola o efeito do B7, sem o ruído do número da versão.
// Fases (cada uma grava um JSON em <saida>/medidas/):
//   fase0    320, 375, 390, 430, 699, 700 e 760 px, temas claro e escuro, nas seis tabelas: compara TODAS as
//            propriedades computadas do painel da tabela e de cada descendente (com ::before/::after) e os pixels do
//            painel. Esperado: zero diferença (o modo cartão da Fase 0 não muda).
//   celular  320, 390 e 699 px, dois temas, 22 rotas: estilos computados da página inteira e pixels. Esperado: zero.
//   faixa    700, 730 e 760 px, dois temas, 22 rotas: as diferenças da consolidação dos cortes (R2), agrupadas por
//            tela, propriedade e elemento — a faixa 700–760 px passa a seguir o tablet (fora as tabelas).
//   tablet   320–1280 px (inclui 699/700, 760/761 e 1099/1100), dois temas, seis tabelas, nas duas cópias: modo
//            (cartões/tabela), scrollWidth × clientWidth, Valor e ações na área visível, sombra de rolagem no início e
//            no fim, células sem conteúdo perdido, teclado (Tab percorre todas as ações e cada uma fica inteira) e toque
//            (alvos ≥ 24 px, sem a sombra por cima).
// Diferença de pixels com estilos iguais é reclassificada por controles automáticos, nesta ordem: nova captura
// (oscilação), fração de pixel do topo, isolamento do painel (vizinhança vista pelos cantos), mesma altura da página,
// novo carregamento da tela e autocontrole (a mesma cópia difere de si mesma). O que sobra fica "A CLASSIFICAR".
// Capturas em <saida>/capturas/ (fora do repositório); pranchas: python3 tools/visual/montar_pranchas_b7.py.
// Uso: node tools/visual/medir_tabelas.mjs [--antes <ref>] [--saida <pasta>] [--so fase0,celular,faixa,tablet]
import path from "node:path";
import { mkdirSync, writeFileSync, rmSync, cpSync, readdirSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { servidor, navegador, abrir, configurarAdmin, versaoGit, limpar, RAIZ } from "../../tests/e2e/_ambiente.js";
import { semearTabelas, TABELAS_B7, HOJE_B7 } from "../../tests/e2e/_tabelas_b7.js";

const arg = (n, d) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : d; };
const REF = arg("--antes", "3224739");
const SAIDA = path.resolve(RAIZ, arg("--saida", "docs/evidencias/11.11.0-b7"));
const FASES = arg("--so", "fase0,celular,faixa,tablet").split(",");
const TEMAS = ["claro", "escuro"];
const ROTAS = ["hoje", "agenda", "agenda?modo=semana", "atendimentos", "atendimento/novo", "clientes", "servicos", "financeiro", "financeiro?aba=recebimentos", "financeiro?aba=pendencias", "painel", "despesas", "usuarios", "dados", "config", "manutencao", "diagnostico", "sobre", "instalar", "desfazer", "auditoria", "integridade"];
const W_FASE0 = [320, 375, 390, 430, 699, 700, 760], W_CELULAR = [320, 390, 699], W_FAIXA = [700, 730, 760];
const W_TABLET = [320, 375, 390, 430, 699, 700, 760, 761, 768, 900, 1024, 1099, 1100, 1280];
const SEM_ANIMACAO = "*,*::before,*::after{transition:none!important;animation:none!important;caret-color:transparent!important}";
const slug = (r) => r.replace(/[?=/&]/g, "-");

const COLETOR = `window.__b7 = (() => {
  const PROPS = Array.from(getComputedStyle(document.documentElement)).filter((n) => !n.startsWith("--")).sort();
  // as classes de prioridade do B7 (col-*) não entram no nome: o mesmo elemento antes e depois tem o mesmo nome
  const nome = (e) => { const c = typeof e.className === "string" ? e.className.trim().split(/\\s+/).filter((x) => x && !x.startsWith("col-")).slice(0, 3) : [];
    return e.tagName.toLowerCase() + (e.id ? "#" + e.id : "") + (c.length ? "." + c.join(".") : ""); };
  const valores = (cs) => PROPS.map((p) => cs.getPropertyValue(p)).join("\\u0001");
  function coletar(sel) {
    const raizes = sel ? [...document.querySelectorAll(sel)] : [document.documentElement];
    const out = [];
    for (const r of raizes) for (const [i, e] of [r, ...r.querySelectorAll("*")].entries()) {
      out.push([i + " " + nome(e), valores(getComputedStyle(e))]);
      for (const ps of ["::before", "::after"]) { const c = getComputedStyle(e, ps); if (c.content && c.content !== "none" && c.content !== "normal") out.push([i + " " + nome(e) + ps, valores(c)]); }
    }
    return out;
  }
  return { PROPS, coletar };
})();`;

async function preparar(nav, raiz, viewport = { width: 1280, height: 900 }, extra = {}) {
  const srv = await servidor(raiz);
  const ctx = await nav.newContext({ viewport, timezoneId: "America/Sao_Paulo", locale: "pt-BR", reducedMotion: "reduce", ...extra });
  const page = await ctx.newPage(); await page.clock.setFixedTime(new Date(HOJE_B7 + "T14:20:00-03:00"));
  await abrir(page, srv.url); await configurarAdmin(page); await semearTabelas(page);
  return { srv, ctx, page };
}
const tema = (page, t) => page.evaluate(async (v) => { const D = await import("./js/data/database.js"); await D.definirConfig("tema", v); }, t);
async function ir(x, rota) {
  const { page, srv } = x;
  await page.evaluate(() => { location.hash = "#/neutra-b7"; }); await page.waitForSelector("#vista .empty-state", { timeout: 15000 });
  await page.evaluate(() => document.querySelectorAll("#vista > *").forEach((e) => e.setAttribute("data-anterior", "")));
  await page.goto(srv.url + "#/" + rota); await page.waitForSelector("#vista > *:not(.skeleton):not([data-anterior])", { timeout: 15000 });
  await page.addStyleTag({ content: SEM_ANIMACAO }); await page.evaluate(() => document.fonts.ready);
  await page.evaluate(() => new Promise((ok) => { let t = setTimeout(fim, 300); const lim = setTimeout(fim, 5000); // DOM estável
    const mo = new MutationObserver(() => { clearTimeout(t); t = setTimeout(fim, 300); }); mo.observe(document.documentElement, { subtree: true, childList: true, attributes: true, characterData: true });
    function fim() { mo.disconnect(); clearTimeout(t); clearTimeout(lim); ok(); } }));
  await page.evaluate(COLETOR);
}
/** Pixels diferentes entre duas capturas PNG (contagem, maior diferença de canal, caixa). */
const difPixels = (page, x, y) => page.evaluate(async ([x, y]) => {
  const img = async (b) => createImageBitmap(await (await fetch("data:image/png;base64," + b)).blob());
  const [i1, i2] = [await img(x), await img(y)]; if (i1.width !== i2.width || i1.height !== i2.height) return { n: -1, tamanho: `${i1.width}x${i1.height} × ${i2.width}x${i2.height}` };
  const px = (i) => { const c = new OffscreenCanvas(i.width, i.height), g = c.getContext("2d"); g.drawImage(i, 0, 0); return g.getImageData(0, 0, i.width, i.height).data; };
  const [p1, p2] = [px(i1), px(i2)]; let n = 0, dmax = 0, x0 = 1e9, x1 = -1, y0 = 1e9, y1 = -1;
  for (let k = 0; k < p1.length; k += 4) { const d = Math.max(Math.abs(p1[k] - p2[k]), Math.abs(p1[k + 1] - p2[k + 1]), Math.abs(p1[k + 2] - p2[k + 2])); if (!d) continue;
    n++; dmax = Math.max(dmax, d); const q = k / 4, cx = q % i1.width, cy = Math.floor(q / i1.width); x0 = Math.min(x0, cx); x1 = Math.max(x1, cx); y0 = Math.min(y0, cy); y1 = Math.max(y1, cy); }
  return n ? { n, delta_max: dmax, caixa: `x ${x0}–${x1}, y ${y0}–${y1}` } : { n };
}, [x.toString("base64"), y.toString("base64")]);
/** Compara duas coletas: devolve a lista de diferenças { elemento, propriedade, antes, depois }. */
function comparar(props, a, d) {
  const out = [];
  if (a.length !== d.length) out.push({ estrutura: `${a.length} × ${d.length} elementos` });
  for (let i = 0; i < Math.min(a.length, d.length); i++) {
    if (a[i][0] !== d[i][0]) { out.push({ estrutura: `${a[i][0]} × ${d[i][0]}` }); continue; }
    if (a[i][1] === d[i][1]) continue;
    const va = a[i][1].split("\u0001"), vd = d[i][1].split("\u0001");
    for (let k = 0; k < props.length; k++) if (va[k] !== vd[k]) out.push({ elemento: a[i][0], propriedade: props[k], antes: va[k], depois: vd[k] });
  }
  return out;
}
const coletarAmbos = (A, D, sel) => Promise.all([A, D].map(({ page }) => page.evaluate((s) => ({ props: __b7.PROPS, dados: __b7.coletar(s) }), sel)));

/** Medição de uma tabela já desenhada (roda no navegador). */
const MEDIR = (t) => {
  const w = document.querySelector("#vista .table-wrap"), tb = w.querySelector("table"), p = w.parentElement;
  const cw = w.getBoundingClientRect(), vw = document.documentElement.clientWidth;
  const area = { l: Math.max(cw.left, 0), r: Math.min(cw.right, vw) };
  const dentro = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.left >= area.l - 1 && r.right <= area.r + 1; };
  const sombra = (ps) => getComputedStyle(p, ps).opacity === "1" && getComputedStyle(p, ps).content !== "none";
  const linhas = [...tb.querySelectorAll("tbody tr")];
  // colunas achadas pelo texto do cabeçalho e pela classe .row-actions (que já existiam), para medir também o "antes"
  const iv = t.valor ? [...tb.querySelectorAll("thead th")].findIndex((h) => h.textContent.trim() === t.valor) : -1;
  const val = iv < 0 ? [] : linhas.map((tr) => tr.children[iv]).filter(Boolean), ac = linhas.map((tr) => tr.querySelector("td.row-actions")).filter((td) => td && td.children.length);
  const celulas = [...tb.querySelectorAll("tbody td")];
  const perdidas = celulas.filter((td) => td.textContent.trim()).filter((td) => { const cs = getComputedStyle(td), r = td.getBoundingClientRect(); return cs.display === "none" || cs.visibility !== "visible" || r.width < 1 || r.height < 1; }).length;
  return {
    modo: getComputedStyle(tb.querySelector("thead")).display === "none" ? "cartões" : "tabela",
    scrollWidth: w.scrollWidth, clientWidth: w.clientWidth, rolagem: w.scrollWidth - w.clientWidth, rolagem_pagina: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    linhas: linhas.length, celulas: celulas.length, celulas_sem_conteudo_visivel: perdidas,
    texto: linhas.map((tr) => [...tr.children].map((td) => td.textContent.replace(/\s+/g, " ").trim()).join(" | ")),
    valor_visivel: t.valor ? (val.length ? val.every(dentro) : null) : "sem coluna de valor",
    acoes_visiveis: t.acoes ? (ac.length ? ac.every((td) => [...td.children].every(dentro)) : null) : "tabela sem ações",
    acoes: ac.reduce((n, td) => n + td.children.length, 0),
    sombra_esquerda: sombra("::before"), sombra_direita: sombra("::after"),
    marcas: ["data-mais-esquerda", "data-mais-direita", "tabindex", "role"].filter((a) => w.hasAttribute(a)),
  };
};

async function main() {
  const dirAntes = versaoGit(REF); if (!dirAntes) throw new Error("referência não encontrada: " + REF);
  const dirDepois = versaoGit(REF);
  for (const d of ["css", "js"]) rmSync(path.join(dirDepois, d), { recursive: true, force: true });
  cpSync(path.join(RAIZ, "css"), path.join(dirDepois, "css"), { recursive: true });
  cpSync(path.join(RAIZ, "js"), path.join(dirDepois, "js"), { recursive: true, filter: (f) => !f.endsWith(path.join("js", "versao.js")) });
  cpSync(path.join(dirAntes, "js/versao.js"), path.join(dirDepois, "js/versao.js"));
  execFileSync("python3", [path.join(RAIZ, "tools/construir_pwa.py"), "--raiz", dirDepois, "--quieto"], { stdio: "inherit" });

  const nav = await navegador();
  const A = await preparar(nav, dirAntes), D = await preparar(nav, dirDepois);
  mkdirSync(path.join(SAIDA, "medidas"), { recursive: true });
  const t0 = Date.now(), seg = () => Math.round((Date.now() - t0) / 1000);
  const ambos = (fn) => Promise.all([A, D].map(fn));
  const capturas = (sub) => { const d = path.join(SAIDA, "capturas", sub); rmSync(d, { recursive: true, force: true }); mkdirSync(d, { recursive: true }); return d; };

  // ---------------------------------------------------------------------------------------- fase0 (320–760, tabelas)
  if (FASES.includes("fase0")) {
    const out = { descricao: "Painel de cada tabela, 320–760 px: todas as propriedades computadas (elemento + ::before/::after) e pixels, antes × depois", cenas: [] };
    const dir = capturas("fase0");
    for (const t of TEMAS) { await ambos(({ page }) => tema(page, t));
      for (const w of W_FASE0) { await ambos(({ page }) => page.setViewportSize({ width: w, height: 844 }));
        for (const tb of TABELAS_B7) {
          await ambos((x) => ir(x, tb.rota));
          const [ca, cd] = await coletarAmbos(A, D, "#vista .panel:has(> .table-wrap)");
          const dif = comparar(ca.props, ca.dados, cd.dados);
          // captura do painel nas MESMAS condições nas duas cópias: sem a barra fixa do topo/rodapé por cima e com o painel
          // começando numa linha inteira de pixel (na faixa 700–760 px o que fica ACIMA do painel mudou com a R2, então o
          // painel começa em outra altura, com outra fração de pixel, e o texto seria rasterizado de outro jeito)
          await ambos(({ page }) => page.evaluate(() => {
            if (!document.getElementById("b7-captura")) document.head.insertAdjacentHTML("beforeend", "<style id=b7-captura>.appbar,.bottom-nav,.fab,.update-banner,.offline-banner{visibility:hidden!important}</style>");
            const p = document.querySelector("#vista .panel:has(> .table-wrap)"); p.style.position = "relative"; p.style.top = "0px";
            const y = p.getBoundingClientRect().top + scrollY; p.style.top = (Math.ceil(y) - y) + "px"; }));
          // recorte em coordenadas da PÁGINA (fullPage + clip), sem rolar: a captura de elemento rola até o painel e, como o
          // painel começa em alturas diferentes nas duas cópias, a borda de cima/baixo caía em outra posição da tela
          const foto = () => ambos(async ({ page }) => { const c = await page.$eval("#vista .panel:has(> .table-wrap)", (e) => { const r = e.getBoundingClientRect(); return { x: r.left + scrollX, y: r.top + scrollY, width: r.width, height: r.height }; });
            return page.screenshot({ fullPage: true, clip: c, animations: "disabled", caret: "hide" }); });
          let [pa, pd] = await foto(), px = pa.equals(pd) ? { n: 0 } : await difPixels(D.page, pa, pd);
          for (let k = 1; k <= 2 && px.n; k++) { // estilos iguais e pixels diferentes: nova captura (oscilação de rasterização some)
            await D.page.waitForTimeout(400); [pa, pd] = await foto(); const n2 = pa.equals(pd) ? { n: 0 } : await difPixels(D.page, pa, pd);
            px = n2.n ? { ...n2, capturas: k + 1 } : { n: 0, primeira_captura: px, classificacao: `oscilação de rasterização: igual na ${k}ª nova captura` };
            if (n2.n && k === 2) for (const [l, b] of [["antes", pa], ["depois", pd]]) writeFileSync(path.join(dir, `DIFERENTE-${l}-${t}-${w}-${slug(tb.rota.split("?")[0])}.png`), b);
          }
          if (px.n) { // persistiu: o painel está na mesma posição da página nas duas cópias? (fração de pixel muda o serrilhado das curvas)
            const [ya, yd] = await ambos(({ page }) => page.$eval("#vista .panel:has(> .table-wrap)", (e) => e.getBoundingClientRect().top + scrollY));
            px.topo_do_painel = { antes: ya, depois: yd };
            if (ya % 1 !== yd % 1) px.classificacao = `rasterização: o painel começa em outra fração de pixel (${ya} × ${yd} px); estilos computados idênticos`;
            else {
              // isolamento: o painel tem cantos arredondados (transparentes) e fica perto de outros elementos; tudo que não é o
              // painel fica invisível (sem mudar o layout) e o fundo da página vira uma cor lisa. Se a diferença some, ela
              // estava na vizinhança vista pelos cantos e não no painel da tabela.
              const ISOLAR = "<style id=b7-isolar>:is(html,body,body *):not(#vista .panel:has(> .table-wrap),#vista .panel:has(> .table-wrap) *)" +
                "{background:#808080!important;box-shadow:none!important;color:transparent!important;border-color:transparent!important;outline:none!important}" +
                "body *:not(#vista .panel:has(> .table-wrap),#vista .panel:has(> .table-wrap) *)::before,body *:not(#vista .panel:has(> .table-wrap),#vista .panel:has(> .table-wrap) *)::after{visibility:hidden!important}</style>";
              const isolar = (sim) => ambos(({ page }) => page.evaluate(([sim, css]) => { document.getElementById("b7-isolar")?.remove(); if (sim) document.head.insertAdjacentHTML("beforeend", css); }, [sim, ISOLAR]));
              await isolar(true);
              const [ia, id] = await foto(), iso = ia.equals(id) ? { n: 0 } : await difPixels(D.page, ia, id);
              px.isolado = iso.n ? iso : { n: 0 };
              px.classificacao = iso.n ? "A CLASSIFICAR" : "vizinhança do painel vista pelos cantos arredondados (muda com a R2 acima da tabela); painel isolado idêntico, estilos computados idênticos";
              if (iso.n) { // controle de posição (ainda isolado): o painel do "antes" é deslocado (só na pintura, position:relative) para a MESMA altura da página do "depois"
                await A.page.$eval("#vista .panel:has(> .table-wrap)", (e, d) => { e.style.top = (parseFloat(e.style.top || "0") + d) + "px"; }, yd - ya);
                const [ma, md] = await foto(), mesma = ma.equals(md) ? { n: 0 } : await difPixels(D.page, ma, md);
                px.mesma_altura = mesma;
                if (!mesma.n) px.classificacao = `rasterização dependente da altura do painel na página (${ya} × ${yd} px): isolado e na mesma altura, as duas cópias ficam idênticas; estilos computados idênticos`;
              }
              await isolar(false);
            }
          }
          out.cenas.push({ tema: t, largura: w, tabela: tb.rota, elementos: ca.dados.length, valores: ca.dados.length * ca.props.length, diferencas: dif.length, pixels_diferentes: px.n, ...(dif.length ? { exemplos: dif.slice(0, 10) } : {}), ...(px.n || px.classificacao ? { pixels: px } : {}) });
          if ([320, 390, 700, 760].includes(w)) for (const [l, x] of [["antes", A], ["depois", D]]) await x.page.locator("#vista .panel:has(> .table-wrap)").screenshot({ path: path.join(dir, `${l}-${t}-${w}-${slug(tb.rota.split("?")[0])}.jpg`), type: "jpeg", quality: 75 });
        }
        console.log(`[${seg()}s] fase0 ${t} ${w}px`);
      } }
    out.total = { cenas: out.cenas.length, valores: out.cenas.reduce((s, c) => s + c.valores, 0), diferencas: out.cenas.reduce((s, c) => s + c.diferencas, 0), capturas_diferentes: out.cenas.filter((c) => c.pixels_diferentes).length,
      capturas_por_classificacao: out.cenas.filter((c) => c.pixels).reduce((o, c) => { const k = c.pixels.classificacao?.replace(/ \(.*$/, "").replace(/: igual na .*/, "") || "?"; o[k] = (o[k] || 0) + 1; return o; }, {}) };
    writeFileSync(path.join(SAIDA, "medidas", "fase0.json"), JSON.stringify(out, null, 1));
  }
  // --------------------------------------------------------------------------------- celular (< 700, página inteira)
  if (FASES.includes("celular")) {
    const out = { descricao: "Celular (320, 390, 699 px): página inteira, todas as propriedades computadas e pixels, antes × depois", cenas: [] };
    for (const t of TEMAS) { await ambos(({ page }) => tema(page, t));
      for (const w of W_CELULAR) { await ambos(({ page }) => page.setViewportSize({ width: w, height: 844 }));
        for (const r of ROTAS) {
          await ambos((x) => ir(x, r));
          const [ca, cd] = await coletarAmbos(A, D, null), dif = comparar(ca.props, ca.dados, cd.dados);
          const foto = () => ambos(({ page }) => page.screenshot({ fullPage: true, animations: "disabled", caret: "hide" }));
          let [pa, pd] = await foto(), px = pa.equals(pd) ? { n: 0 } : await difPixels(D.page, pa, pd);
          // texto diferente entre as cópias (porta do servidor local, tamanho do cache com o arquivo novo js/ui/tabelas.js…)
          const [ta, tt] = await ambos(({ page }) => page.evaluate(() => document.body.innerText.split("\n")));
          const so = (x, y) => x.filter((l) => !y.includes(l)), texto = { antes: so(ta, tt), depois: so(tt, ta) }, variavel = texto.antes.length + texto.depois.length > 0;
          const GEOM = /^(inline-size|width|block-size|height|perspective-origin|transform-origin|min-width|min-inline-size)$/;
          let classe_estilo = null;
          if (dif.length) classe_estilo = variavel && dif.every((d) => d.propriedade && GEOM.test(d.propriedade)) ? "geometria de texto variável entre as cópias (mesmas regras; não é estilo)" : "A CLASSIFICAR";
          if (px.n) {
            if (variavel) px.classificacao = "conteúdo variável entre as duas cópias (não é estilo)";
            else for (let k = 1; k <= 2 && !px.classificacao; k++) { await D.page.waitForTimeout(300); const [qa, qd] = await foto(); if (qa.equals(qd)) px.classificacao = `oscilação de rasterização: igual na ${k}ª nova captura`; }
            if (!px.classificacao) { // posição de rolagem interna (não é estilo computado) e novo carregamento da tela
              const ROL = () => [...document.querySelectorAll("*")].filter((e) => e.scrollLeft || e.scrollTop).map((e) => `${e.tagName.toLowerCase()}.${[...e.classList].join(".")} ${e.scrollLeft},${e.scrollTop}`);
              const [ra, rd] = await ambos(({ page }) => page.evaluate(ROL));
              px.rolagem_interna = { antes: ra, depois: rd };
              await ambos((x) => ir(x, r)); const [qa, qd] = await foto();
              if (qa.equals(qd)) px.classificacao = "oscilação entre carregamentos: igual depois de abrir a tela de novo";
              else { // autocontrole: a MESMA cópia, aberta de novo, varia sozinha?
                const auto = [];
                for (const x of [A, D]) for (let k = 0; k < 3; k++) { const um = await x.page.screenshot({ fullPage: true, animations: "disabled", caret: "hide" }); await ir(x, r);
                  const dois = await x.page.screenshot({ fullPage: true, animations: "disabled", caret: "hide" }); if (!um.equals(dois)) auto.push({ copia: x === A ? "antes" : "depois", ...(await difPixels(D.page, um, dois)) }); }
                px.autocontrole = auto;
                if (auto.length) px.classificacao = `oscilação da própria cópia: a mesma versão, aberta de novo, difere de si mesma (${auto.map((a) => a.copia + " " + a.caixa).join("; ")})`;
              }
            }
            if (!px.classificacao) { px.classificacao = "A CLASSIFICAR"; const dd = path.join(SAIDA, "capturas", "a-classificar"); mkdirSync(dd, { recursive: true });
              for (const [l, b] of [["antes", pa], ["depois", pd]]) writeFileSync(path.join(dd, `${l}-${t}-${w}-${slug(r)}.png`), b); }
          }
          out.cenas.push({ tema: t, largura: w, rota: r, elementos: ca.dados.length, valores: ca.dados.length * ca.props.length, diferencas: dif.length, pixels_diferentes: px.n, ...(dif.length ? { classificacao_estilo: classe_estilo, exemplos: dif.slice(0, 10) } : {}), ...(px.n ? { pixels: px } : {}), ...(variavel ? { texto_diferente: { antes: texto.antes.slice(0, 5), depois: texto.depois.slice(0, 5) } } : {}) });
        }
        console.log(`[${seg()}s] celular ${t} ${w}px`);
      } }
    const por = (l) => l.reduce((o, k) => ((o[k] = (o[k] || 0) + 1), o), {});
    out.total = { cenas: out.cenas.length, valores: out.cenas.reduce((s, c) => s + c.valores, 0), diferencas: out.cenas.reduce((s, c) => s + c.diferencas, 0),
      diferencas_por_classificacao: por(out.cenas.filter((c) => c.diferencas).map((c) => c.classificacao_estilo)), capturas_diferentes: out.cenas.filter((c) => c.pixels_diferentes).length,
      capturas_por_classificacao: por(out.cenas.filter((c) => c.pixels_diferentes).map((c) => c.pixels.classificacao)) };
    writeFileSync(path.join(SAIDA, "medidas", "celular.json"), JSON.stringify(out, null, 1));
  }
  // ------------------------------------------------------------------------------ faixa 700–760 (R2, página inteira)
  if (FASES.includes("faixa")) {
    const out = { descricao: "Faixa 700–760 px: diferenças da consolidação dos cortes (R2), por tela; dentro do painel das tabelas deve ser zero", cenas: [] };
    const dir = capturas("faixa-700-760");
    for (const t of TEMAS) { await ambos(({ page }) => tema(page, t));
      for (const w of W_FAIXA) { await ambos(({ page }) => page.setViewportSize({ width: w, height: 900 }));
        for (const r of ROTAS) {
          await ambos((x) => ir(x, r));
          const [ca, cd] = await coletarAmbos(A, D, null), dif = comparar(ca.props, ca.dados, cd.dados);
          const [ta, td] = await coletarAmbos(A, D, "#vista .panel:has(> .table-wrap)"), difTab = comparar(ta.props, ta.dados, td.dados);
          const props = {}; for (const d of dif) if (d.propriedade) props[d.propriedade] = (props[d.propriedade] || 0) + 1;
          const elementos = [...new Set(dif.map((d) => (d.elemento || d.estrutura).replace(/^\d+ /, "")))];
          const rolagem_pagina = await D.page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
          out.cenas.push({ tema: t, largura: w, rota: r, diferencas: dif.length, diferencas_no_painel_da_tabela: difTab.length, rolagem_horizontal_da_pagina_depois: rolagem_pagina, propriedades: props, elementos: elementos.slice(0, 40) });
          if (w === 730 && dif.length) for (const [l, x] of [["antes", A], ["depois", D]]) await x.page.screenshot({ path: path.join(dir, `${l}-${t}-${w}-${slug(r)}.jpg`), type: "jpeg", quality: 70, fullPage: true, animations: "disabled", caret: "hide" });
        }
        console.log(`[${seg()}s] faixa ${t} ${w}px`);
      } }
    out.total = { cenas: out.cenas.length, telas_com_rolagem_horizontal_depois: out.cenas.filter((c) => c.rolagem_horizontal_da_pagina_depois > 0).length, telas_com_diferenca: out.cenas.filter((c) => c.diferencas).length, diferencas: out.cenas.reduce((s, c) => s + c.diferencas, 0), diferencas_no_painel_da_tabela: out.cenas.reduce((s, c) => s + c.diferencas_no_painel_da_tabela, 0) };
    writeFileSync(path.join(SAIDA, "medidas", "faixa-700-760.json"), JSON.stringify(out, null, 1));
  }
  // ---------------------------------------------------------------------------- tablet (medições das seis tabelas)
  if (FASES.includes("tablet")) {
    const out = { descricao: "Seis tabelas, 320–1280 px, dois temas, antes × depois: rolagem, Valor/ações visíveis, sombra, conteúdo, teclado", medidas: [] };
    const dir = capturas("tablet");
    for (const t of TEMAS) { await ambos(({ page }) => tema(page, t));
      for (const w of W_TABLET) { await ambos(({ page }) => page.setViewportSize({ width: w, height: 900 }));
        for (const tb of TABELAS_B7) {
          await ambos((x) => ir(x, tb.rota));
          const [ma, md] = await ambos(({ page }) => page.evaluate(MEDIR, tb));
          const reg = { tema: t, largura: w, tabela: tb.rota, antes: ma, depois: md };
          if (md.rolagem > 1) { // no fim da rolagem: a sombra da direita some e a da esquerda aparece
            await D.page.$eval("#vista .table-wrap", (e) => { e.scrollLeft = e.scrollWidth; }); await D.page.waitForTimeout(80);
            reg.depois_no_fim = await D.page.evaluate(MEDIR, tb);
            if (w === 1100 || w === 1280) { await D.page.mouse.move(0, 0); await D.page.locator("#vista .panel:has(> .table-wrap)").screenshot({ path: path.join(dir, `depois-${t}-${w}-${slug(tb.rota.split("?")[0])}-fim.jpg`), type: "jpeg", quality: 80 }); }
            await D.page.$eval("#vista .table-wrap", (e) => { e.scrollLeft = 0; }); await D.page.waitForTimeout(80);
          }
          if (w > 760) { // teclado: Tab a partir do início da página percorre as ações da tabela; cada uma fica visível ao receber o foco
            reg.teclado = await D.page.evaluate(async () => {
              const w = document.querySelector("#vista .table-wrap"), alvo = [...w.querySelectorAll("a[href], button")]; return { focaveis: alvo.length };
            });
            await D.page.evaluate(() => { document.activeElement?.blur(); document.querySelector("#vista").setAttribute("tabindex", "-1"); document.querySelector("#vista").focus(); });
            const vistos = [];
            for (let k = 0; k < 60 && vistos.length < reg.teclado.focaveis; k++) {
              await D.page.keyboard.press("Tab"); await D.page.waitForTimeout(60);
              const f = await D.page.evaluate(() => { const a = document.activeElement, w = document.querySelector("#vista .table-wrap"); if (!w.contains(a) || a === w) return null;
                const r = a.getBoundingClientRect(), c = w.getBoundingClientRect(); return { texto: a.textContent.trim(), esq: Math.round(r.left), dir: Math.round(r.right), area: [Math.round(c.left), Math.round(c.right)], scrollLeft: w.scrollLeft, visivel: r.left >= c.left - 1 && r.right <= c.right + 1 && r.width > 0, foco_visivel: getComputedStyle(a).outlineStyle !== "none" || getComputedStyle(a).boxShadow !== "none" }; });
              if (f) vistos.push(f);
            }
            Object.assign(reg.teclado, { alcancados: vistos.length, todos_visiveis_ao_focar: vistos.every((v) => v.visivel), com_indicador_de_foco: vistos.every((v) => v.foco_visivel), ...(vistos.every((v) => v.visivel) ? {} : { fora_de_vista: vistos.filter((v) => !v.visivel) }) });
            await D.page.evaluate(() => { document.activeElement?.blur(); document.querySelector("#vista").removeAttribute("tabindex"); document.querySelector("#vista .table-wrap").scrollLeft = 0; });
          }
          out.medidas.push(reg);
          if ([761, 768, 900, 1024, 1099, 1100, 1280].includes(w)) for (const [l, x] of [["antes", A], ["depois", D]]) await x.page.mouse.move(0, 0).then(() => x.page.evaluate(() => document.activeElement?.blur())).then(() => x.page.locator("#vista .panel:has(> .table-wrap)").screenshot({ path: path.join(dir, `${l}-${t}-${w}-${slug(tb.rota.split("?")[0])}.jpg`), type: "jpeg", quality: 80 }));
        }
        console.log(`[${seg()}s] tablet ${t} ${w}px`);
      } }
    // toque: Chromium com tela de toque (pointer: coarse) em 768 e 1024 px — alvos das ações e nada cobrindo o toque
    const T = await preparar(nav, dirDepois, { width: 768, height: 1024 }, { hasTouch: true, isMobile: false });
    out.toque = [];
    for (const w of [768, 1024]) { await T.page.setViewportSize({ width: w, height: 1024 });
      for (const tb of TABELAS_B7.filter((x) => x.acoes)) {
        await ir(T, tb.rota);
        out.toque.push({ largura: w, tabela: tb.rota, ...(await T.page.evaluate(() => {
          const alvos = [...document.querySelectorAll("#vista .table-wrap td.col-acoes > *")];
          const med = alvos.map((a) => { a.scrollIntoView({ block: "center", inline: "nearest" }); const r = a.getBoundingClientRect(), topo = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return { w: Math.round(r.width), h: Math.round(r.height), livre: a === topo || a.contains(topo) }; });
          return { ponteiro_grosso: matchMedia("(pointer: coarse)").matches, fonte_dos_campos: getComputedStyle(document.querySelector("input, select") || document.body).fontSize, alvos: med.length, menor_alvo: med.reduce((m, x) => Math.min(m, x.w, x.h), 1e9), todos_livres: med.every((x) => x.livre) };
        })) });
        // toque de verdade na primeira ação que só navega (link), quando houver
        const link = await T.page.$("#vista .table-wrap td.col-acoes a[href]");
        if (link) { const h = await link.getAttribute("href"); await link.tap(); await T.page.waitForFunction((x) => location.hash === x, h, { timeout: 5000 }).catch(() => {}); out.toque.at(-1).toque_no_link = (await T.page.evaluate(() => location.hash)) === h ? "navegou" : "NÃO navegou"; }
      } }
    await T.ctx.close(); await T.srv.fechar();
    writeFileSync(path.join(SAIDA, "medidas", "tablet.json"), JSON.stringify(out, null, 1));
  }
  for (const x of [A, D]) { await x.ctx.close(); await x.srv.fechar(); }
  await nav.close(); limpar(dirAntes, dirDepois);
  console.log(`[${seg()}s] pronto: ${SAIDA}`);
}
main().catch((e) => { console.error(e); process.exit(1); });
