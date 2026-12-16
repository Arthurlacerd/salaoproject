// 11.16.0 — Missão UX-15: card de cliente inteiro clicável (Clientes). Chromium, dia de tests/e2e/_dia_b8.js (relógio 10/12/2026 10:40), claro e escuro.
// A linha <tr class="cliente-card"> é o card (≤ 760 px, display: grid) ou a linha da tabela (≥ 761 px, display: table-row). O link do nome (.cliente-card-link) é o ÚNICO link
// para a ficha e o ::after dele cobre a linha; «Agendar» fica por cima. O Playwright recusa locator.click() no telefone/indicador (o link esticado "intercepta" o ponteiro,
// que é justamente o comportamento esperado): os cliques são por COORDENADA (mouse) ou toque (page.touchscreen.tap).
//  C1 Qualquer ponto do card fora do «Agendar» (nome, telefone, visitas, última visita, total, indicador, cantos e faixas vazias) abre a ficha, UMA vez (1 hashchange, +1 no histórico).
//  C2 «Agendar» abre o agendamento da cliente, sem abrir a ficha antes nem depois, sem navegação dupla.
//  C3 Teclado: Tab nome → Agendar → nome seguinte; Enter abre; anel de foco no card inteiro, por dentro, com contraste ≥ 3:1 (claro e escuro).
//  C4 Estilo: nome sem sublinhado em todos os estados; cursor; feedback de hover (só com mouse), pressionado e foco; «Agendar» não aciona o hover do card; movimento reduzido.
//  C5 Semântica: nenhum elemento interativo aninhado, 2 links por linha, nenhum tabindex, aria-label «Agendar para NOME» contendo o texto visível.
//  C6 Responsivo (320, 390, 760, 761, 800 e 1280 px, claro e escuro): modo certo (grid ≤ 760; table-row ≥ 761), sem rolagem horizontal, sem texto cortado, «Agendar» sem sobrepor
//     os dados e com alvo ≥ 44 px (card; tablet em tela de toque), linha dentro do .table-wrap.
//  C9 Isolamento: Serviços e Despesas (mesma .responsive-table) não ganham classe, ponteiro, posição, overflow nem alvo do cartão de Clientes.
//  C7 Perfis recepção e funcionária abrem a ficha pelo card (permissões inalteradas).
//  C8 Nenhum dado muda: impressão digital do banco igual antes e depois dos cliques.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { semNavegador, versaoAtual, servidor, navegador, abrir, configurarAdmin, limpar, gravarSaida, entrarUI, impressao } from "./_ambiente.js";
import { semearDiaB8, AGORA_B8 } from "./_dia_b8.js";

const VPS = [[320, 640], [390, 844], [760, 1000], [761, 1000], [800, 1280], [1280, 800]];
let dir, srv, nav, ctxM, ctxT, pm, pt; const resultado = {};
const T = (nome, fn, extra = {}) => test(nome, { skip: semNavegador, timeout: 600000, ...extra }, fn);

async function novaPagina(ctx) { const p = await ctx.newPage(); await p.clock.setFixedTime(new Date(AGORA_B8)); await abrir(p, srv.url); await configurarAdmin(p); await semearDiaB8(p); return p; }
before(async () => {
  if (semNavegador) return;
  dir = versaoAtual(); srv = await servidor(dir); nav = await navegador();
  ctxM = await nav.newContext({ viewport: { width: 390, height: 844 }, timezoneId: "America/Sao_Paulo", locale: "pt-BR" }); // mouse (hover: hover)
  ctxT = await nav.newContext({ viewport: { width: 390, height: 844 }, timezoneId: "America/Sao_Paulo", locale: "pt-BR", hasTouch: true }); // toque (pointer: coarse)
  pm = await novaPagina(ctxM); pt = await novaPagina(ctxT);
});
after(async () => { if (semNavegador) return; gravarSaida("ux15_clientes_cartao.json", resultado); await nav.close(); await srv.fechar(); limpar(dir); });

const tema = (p, t) => p.evaluate(async (v) => { const D = await import("./js/data/database.js"); await D.definirConfig("tema", v); }, t);
/** Abre a lista de Clientes com a página já limpa (rota neutra entre uma tela e outra) e um gravador de hashchange. */
async function ir(p, rota, w, h) {
  await p.setViewportSize({ width: w, height: h });
  await p.evaluate(() => { location.hash = "#/neutra-ux15"; }); await p.waitForSelector("#vista .empty-state", { timeout: 15000 });
  await p.evaluate(() => document.querySelectorAll("#vista > *").forEach((e) => e.setAttribute("data-anterior", "")));
  await p.evaluate((r) => { location.hash = "#/" + r; }, rota); await p.waitForSelector("#vista > *:not(.skeleton):not([data-anterior])", { timeout: 15000 });
  await p.addStyleTag({ content: "caret-color:transparent!important" });
  await p.evaluate(() => { if (!window.__navL) { window.__navL = true; addEventListener("hashchange", () => window.__nav.push(location.hash)); } document.documentElement.style.scrollBehavior = "auto"; window.__nav = []; document.activeElement?.blur?.(); scrollTo(0, 0); });
  await p.mouse.move(0, 0); await p.waitForTimeout(120);
}
const lista = (p, w, h) => ir(p, "clientes", w, h).then(() => p.waitForSelector("#vista tbody tr .cliente-card-link"));
/** Ponto de clique `k` ("agendar" ou um dos pontos do card) da linha i. A linha vai para o meio da tela; se a tabela rolar na horizontal dentro do .table-wrap
 *  (a tabela de Clientes passa de 964 px a 1280 px, desde antes da UX-15), o alvo é trazido para a área visível antes de medir. Cantos = cantos da parte visível da linha. */
const ponto = (p, k, i = 0) => p.evaluate(([k, i]) => {
  const tr = document.querySelectorAll("#vista tbody tr")[i]; tr.scrollIntoView({ block: "center", behavior: "instant" });
  const cel = (t) => tr.querySelector(`td[data-label="${t}"]`), wr = tr.closest(".table-wrap");
  const alvo = { agendar: tr.querySelector(".row-actions a"), nome: tr.querySelector(".cliente-card-link strong"), telefone: cel("Telefone"), visitas: cel("Visitas"), "última visita": cel("Última visita"), total: cel("Total recebido"), indicador: tr.querySelector(".tag") }[k];
  if (alvo) alvo.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "instant" });
  const r = tr.getBoundingClientRect(), v = wr.getBoundingClientRect(), L = Math.max(r.left, v.left, 0), R = Math.min(r.right, v.right, innerWidth), T = Math.max(r.top, 0), B = Math.min(r.bottom, innerHeight), c = (e) => { const b = e.getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2]; };
  const xy = alvo ? c(alvo) : { "canto superior esquerdo": [L + 10, T + 10], "canto inferior direito": [R - 10, B - 10], "faixa inferior": [(L + R) / 2, B - 6] }[k];
  return { id: tr.querySelector(".cliente-card-link").getAttribute("href").split("/").pop(), nome: tr.querySelector(".cliente-card-link strong").textContent, xy };
}, [k, i]);
const CHAVES = ["nome", "telefone", "visitas", "última visita", "total", "indicador", "canto superior esquerdo", "canto inferior direito", "faixa inferior"];
const quemRecebe = (p, [x, y]) => p.evaluate(([x, y]) => { const e = document.elementFromPoint(x, y), a = e && e.closest("a"); return { tag: e && e.tagName, href: a && a.getAttribute("href"), aria: a && a.getAttribute("aria-label") }; }, [x, y]);
const tocar = (p, [x, y]) => (p === pt ? p.touchscreen.tap(x, y) : p.mouse.click(x, y));
/** Um "voltar" do histórico (history.back(): o goBack do Playwright espera uma navegação de documento que não existe em rotas por hash). */
const voltar = async (p) => { await p.evaluate(() => history.back()); await p.waitForTimeout(350); return p.evaluate(() => location.hash); };
/** Depois do clique: espera a rota mudar, deixa passar um eventual segundo disparo e devolve o que foi navegado; `volta` = a rota depois de UM "voltar" (uma só entrada no histórico). */
async function aposClique(p, prefixo, nome) {
  await p.waitForFunction((x) => location.hash.startsWith(x), prefixo, { timeout: 8000 }); await p.waitForTimeout(450);
  const r = await p.evaluate(() => ({ hash: location.hash, eventos: window.__nav.slice() }));
  if (nome) r.fichaOk = await p.waitForFunction((n) => document.querySelector("#vista h1")?.textContent.trim() === n, nome, { timeout: 8000 }).then(() => true, () => false);
  r.volta = await voltar(p); return r;
}
const identidade = (t) => t === "none" || t === "matrix(1, 0, 0, 1, 0, 0)";

const COMBOS = () => [[pm, "claro", VPS, null], [pm, "escuro", [[390, 844], [800, 1280]], ["telefone", "indicador", "total", "canto inferior direito"]], [pt, "claro", [[390, 844], [800, 1280], [1280, 800]], ["nome", "telefone", "indicador", "canto inferior direito"]]];

T("C1 qualquer ponto do card (nome, telefone, visitas, última visita, total, indicador, cantos e faixas vazias) abre a ficha uma única vez", async () => {
  const falhas = [], medidas = []; let total = 0;
  for (const [p, t, vps, so] of COMBOS()) { await tema(p, t);
    for (const [w, h] of vps) {
      const nomes = so || CHAVES;
      for (const k of nomes) {
        await lista(p, w, h); const d = await ponto(p, k), rec = await quemRecebe(p, d.xy), id = `${p === pt ? "toque" : "mouse"} ${t} ${w}×${h} «${k}»`;
        if (rec.href !== `#/cliente/${d.id}`) { falhas.push(`${id}: o ponteiro cai em ${rec.tag} (${rec.href}), não no link da ficha`); continue; }
        await tocar(p, d.xy); const r = await aposClique(p, "#/cliente/", d.nome).catch((e) => ({ erro: String(e) })); total++;
        if (r.erro) { falhas.push(`${id}: não abriu a ficha`); continue; }
        if (r.hash !== `#/cliente/${d.id}` || r.eventos.length !== 1 || r.volta !== "#/clientes") falhas.push(`${id}: hash ${r.hash}, ${r.eventos.length} hashchange, ao voltar: ${r.volta}`);
        if (!r.fichaOk) falhas.push(`${id}: ficha de «${d.nome}» não desenhada`);
      }
      medidas.push({ modo: p === pt ? "toque" : "mouse", tema: t, w, h, pontos: nomes.length });
    } }
  resultado.C1 = { cliques: total, medidas }; assert.deepEqual(falhas, []);
});

T("C2 «Agendar» abre o agendamento da cliente, sem passar pela ficha e sem navegação dupla", async () => {
  const falhas = [];
  for (const [p, t, vps] of [[pm, "claro", VPS], [pm, "escuro", [[390, 844], [1280, 800]]], [pt, "claro", [[390, 844], [800, 1280], [1280, 800]]]]) { await tema(p, t);
    for (const [w, h] of vps) {
      await lista(p, w, h); const d = await ponto(p, "agendar"), rec = await quemRecebe(p, d.xy), id = `${p === pt ? "toque" : "mouse"} ${t} ${w}×${h}`;
      if (rec.href !== `#/atendimento/novo?cliente=${d.id}`) { falhas.push(`${id}: o ponteiro sobre «Agendar» cai em ${rec.href}`); continue; }
      await tocar(p, d.xy); const eventosAntes = []; await p.waitForFunction(() => location.hash.startsWith("#/atendimento/novo"), null, { timeout: 8000 }); await p.waitForTimeout(450);
      const r = await p.evaluate(() => ({ hash: location.hash, eventos: window.__nav.slice() }));
      if (r.hash !== `#/atendimento/novo?cliente=${d.id}` || r.eventos.length !== 1 || r.eventos.some((x) => x.startsWith("#/cliente/"))) falhas.push(`${id}: hash ${r.hash}, eventos ${JSON.stringify(r.eventos)}`);
      await p.waitForSelector('#f-at select[name="cliente_id"]', { timeout: 8000 });
      const sel = await p.$eval('#f-at select[name="cliente_id"]', (s) => s.value); if (sel !== d.id) falhas.push(`${id}: cliente pré-selecionada ${sel}, esperado ${d.id}`);
      const volta = await voltar(p); if (volta !== "#/clientes") falhas.push(`${id}: ao voltar: ${volta}`);
    } }
  assert.deepEqual(falhas, []);
});

const contraste = (p) => p.evaluate(() => {
  const tr = document.querySelector("#vista tbody tr"), cs = getComputedStyle(tr), rgb = (s) => (s.match(/[\d.]+/g) || []).map(Number), lum = ([r, g, b]) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  let e = tr, fundo = [255, 255, 255]; for (; e; e = e.parentElement) { const c = rgb(getComputedStyle(e).backgroundColor); if (c.length >= 3 && (c.length === 3 || c[3] >= 0.9)) { fundo = c.slice(0, 3); break; } }
  const anel = rgb(cs.outlineColor).slice(0, 3), a = lum(anel), b = lum(fundo), r = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05), wr = tr.closest(".table-wrap").getBoundingClientRect(), tb = tr.getBoundingClientRect();
  return { estilo: cs.outlineStyle, largura: parseFloat(cs.outlineWidth), deslocamento: parseFloat(cs.outlineOffset), contraste: Math.round(r * 100) / 100, dentro: tb.left >= wr.left - 0.5 && tb.right <= wr.right + 0.5 };
});
T("C3 teclado: nome → Agendar → nome seguinte; Enter abre; anel de foco no card inteiro, por dentro, com contraste ≥ 3:1", async () => {
  const falhas = [], medidas = [];
  for (const [t, w, h] of [["claro", 390, 844], ["escuro", 390, 844], ["claro", 1280, 800], ["escuro", 1280, 800], ["claro", 800, 1280]]) { await tema(pm, t); await lista(pm, w, h);
    const ids = await pm.$$eval("#vista tbody tr", (l) => l.slice(0, 2).map((tr) => ({ nome: tr.querySelector(".cliente-card-link strong").textContent, href: tr.querySelector(".cliente-card-link").getAttribute("href") })));
    await pm.evaluate(() => { const f = [...document.querySelectorAll("a[href], button:not([disabled]), input:not([type=hidden]), select, textarea")].filter((e) => e.offsetParent !== null && !e.closest("#vista tbody")); const alvo = document.querySelector("#vista tbody .cliente-card-link"); const ant = f.filter((e) => e.compareDocumentPosition(alvo) & Node.DOCUMENT_POSITION_FOLLOWING).pop(); ant.focus(); });
    // Tab até o primeiro link de nome (a 1280 px o próprio .table-wrap, que rola, pode ser uma parada antes — comportamento anterior à UX-15)
    for (let i = 0; i < 4 && !(await pm.evaluate(() => document.activeElement === document.querySelector("#vista tbody .cliente-card-link"))); i++) await pm.keyboard.press("Tab");
    const ordem = [await pm.evaluate(() => ({ href: document.activeElement.getAttribute("href") }))];
    { const c = await contraste(pm); medidas.push({ t, w, ...c }); const id = `${t} ${w}`;
      if (c.estilo !== "solid" || c.largura < 3 || c.deslocamento >= 0) falhas.push(`${id}: anel de foco ${c.estilo} ${c.largura}px offset ${c.deslocamento} (deve ser sólido, ≥ 3 px, por dentro)`);
      if (c.contraste < 3) falhas.push(`${id}: contraste do anel ${c.contraste}:1`); if (!c.dentro && w <= 760) falhas.push(`${id}: o cartão sai do .table-wrap`);
      const ringNome = await pm.evaluate(() => getComputedStyle(document.activeElement).boxShadow === "none" && getComputedStyle(document.activeElement).outlineStyle === "none"); if (!ringNome) falhas.push(`${id}: o link do nome ainda tem anel próprio (duplicaria o do card)`); }
    for (let i = 0; i < 2; i++) { await pm.keyboard.press("Tab"); ordem.push(await pm.evaluate(() => ({ href: document.activeElement.getAttribute("href"), aria: document.activeElement.getAttribute("aria-label") }))); }
    const id = `${t} ${w}`;
    if (ordem[0].href !== ids[0].href || ordem[1].href !== `#/atendimento/novo?cliente=${ids[0].href.split("/").pop()}` || ordem[2].href !== ids[1].href) falhas.push(`${id}: ordem de Tab ${JSON.stringify(ordem.map((o) => o.href))}`);
    // Enter no nome abre a ficha; Enter no «Agendar» abre o agendamento
    await pm.focus(`#vista tbody tr:first-child .cliente-card-link`); await pm.keyboard.press("Enter"); await pm.waitForFunction(() => location.hash.startsWith("#/cliente/"));
    await pm.waitForTimeout(350); const e1 = await pm.evaluate(() => window.__nav.slice()); if (e1.length !== 1) falhas.push(`${id}: Enter no nome gerou ${e1.length} hashchange`);
    await lista(pm, w, h); await pm.focus("#vista tbody tr:first-child .row-actions a"); await pm.keyboard.press("Enter"); await pm.waitForFunction(() => location.hash.startsWith("#/atendimento/novo")); await pm.waitForTimeout(350);
    const e2 = await pm.evaluate(() => window.__nav.slice()); if (e2.length !== 1 || e2[0].startsWith("#/cliente/")) falhas.push(`${id}: Enter em Agendar: ${JSON.stringify(e2)}`);
  }
  resultado.C3 = medidas; assert.deepEqual(falhas, []);
});

const estilo = (p, i = 0) => p.evaluate((i) => { const tr = document.querySelectorAll("#vista tbody tr")[i], c = getComputedStyle(tr), a = tr.querySelector(".cliente-card-link"), s = getComputedStyle(a);
  return { transform: c.transform, sombra: c.boxShadow, fundo: c.backgroundColor, cursor: c.cursor, sub: s.textDecorationLine, cor: s.color, peso: getComputedStyle(a.querySelector("strong")).fontWeight, display: c.display }; }, i);
T("C4 estilo: nome sem sublinhado; cursor; hover (só com mouse), pressionado e foco; «Agendar» não aciona o hover do card; movimento reduzido", async () => {
  const falhas = [], medidas = [];
  for (const [t, w, h] of [["claro", 390, 844], ["escuro", 390, 844], ["claro", 1280, 800], ["escuro", 1280, 800]]) { await tema(pm, t); const card = w <= 760, id = `${t} ${w}`;
    await lista(pm, w, h); const d = await ponto(pm, "telefone"); await pm.mouse.move(0, 0); await pm.waitForTimeout(350); const repouso = await estilo(pm);
    await pm.mouse.move(...d.xy); await pm.waitForTimeout(400); const hover = await estilo(pm);
    await pm.mouse.down(); await pm.waitForTimeout(350); const press = await estilo(pm); await pm.mouse.up(); await pm.waitForTimeout(200);
    await lista(pm, w, h); await pm.mouse.move(...(await ponto(pm, "agendar")).xy); await pm.waitForTimeout(400); const sobAgendar = await estilo(pm);
    medidas.push({ t, w, repouso, hover, press });
    for (const [rot, e] of [["repouso", repouso], ["hover", hover], ["pressionado", press]]) { if (e.sub !== "none") falhas.push(`${id} ${rot}: nome com text-decoration ${e.sub}`); if (e.cursor !== "pointer") falhas.push(`${id} ${rot}: cursor ${e.cursor}`); }
    if (Number(repouso.peso) < 800) falhas.push(`${id}: nome com peso ${repouso.peso}`);
    if (card) { if (!identidade(repouso.transform)) falhas.push(`${id}: card em repouso deslocado (${repouso.transform})`); if (identidade(hover.transform) || hover.sombra === repouso.sombra) falhas.push(`${id}: sem feedback de hover (${hover.transform} / ${hover.sombra})`);
      if (press.transform === hover.transform || press.sombra === hover.sombra) falhas.push(`${id}: sem feedback de pressionado`); if (!identidade(sobAgendar.transform)) falhas.push(`${id}: o hover em «Agendar» levantou o card (${sobAgendar.transform})`); }
    else { if (hover.fundo === repouso.fundo) falhas.push(`${id}: sem feedback de hover (fundo)`); if (press.fundo === hover.fundo) falhas.push(`${id}: sem feedback de pressionado (fundo)`); }
  }
  // movimento reduzido: a transição do card cai para ~0
  await lista(pm, 390, 844); await pm.emulateMedia({ reducedMotion: "reduce" });
  const td = await pm.evaluate(() => getComputedStyle(document.querySelector("#vista tbody tr")).transitionDuration.split(",").map((x) => parseFloat(x))); await pm.emulateMedia({ reducedMotion: null });
  if (Math.max(...td) > 0.002) falhas.push(`movimento reduzido: transição de ${td.join(", ")} s`);
  resultado.C4 = medidas; assert.deepEqual(falhas, []);
});

T("C5 semântica: sem elementos interativos aninhados, 2 links por linha, nenhum tabindex, aria-label «Agendar para NOME» com o texto visível", async () => {
  const falhas = [];
  for (const [w, h] of [[390, 844], [1280, 800]]) { await lista(pm, w, h);
    const r = await pm.evaluate(() => { const linhas = [...document.querySelectorAll("#vista tbody tr")], wrap = document.querySelector("#vista .table-wrap");
      return { linhas: linhas.length, aninhados: document.querySelectorAll("#vista tbody tr a a, #vista tbody tr a button, #vista tbody tr button a, #vista tbody tr button button").length, tabindex: wrap.querySelectorAll("[tabindex]").length,
        focaveis: wrap.querySelectorAll("a[href], button, input, select, textarea, [tabindex]").length, naoDois: linhas.filter((l) => l.querySelectorAll("a").length !== 2).length, semClasse: linhas.filter((l) => !l.classList.contains("cliente-card")).length,
        aria: linhas.map((l) => ({ nome: l.querySelector(".cliente-card-link strong").textContent, label: l.querySelector(".row-actions a").getAttribute("aria-label"), visivel: l.querySelector(".row-actions a").textContent.trim(), nomeLink: l.querySelector(".cliente-card-link").getAttribute("aria-label") })) }; });
    const id = `${w}px`; assert.ok(r.linhas >= 3, `${id}: poucas linhas (${r.linhas})`);
    if (r.aninhados) falhas.push(`${id}: ${r.aninhados} elementos interativos aninhados`); if (r.tabindex) falhas.push(`${id}: ${r.tabindex} tabindex`); if (r.naoDois) falhas.push(`${id}: ${r.naoDois} linhas sem exatamente 2 links`);
    if (r.focaveis !== r.linhas * 2) falhas.push(`${id}: ${r.focaveis} focáveis na tabela, esperado ${r.linhas * 2}`); if (r.semClasse) falhas.push(`${id}: ${r.semClasse} linhas sem .cliente-card`);
    for (const a of r.aria) { if (a.label !== `Agendar para ${a.nome}`) falhas.push(`${id}: aria-label «${a.label}» para «${a.nome}»`); if (!a.label?.startsWith(a.visivel)) falhas.push(`${id}: o nome acessível não contém o texto visível «${a.visivel}»`); if (a.nomeLink) falhas.push(`${id}: o link do nome não deveria ter aria-label`); }
  }
  assert.deepEqual(falhas, []);
});

T("C6 responsivo (320, 390, 760, 761, 800 e 1280 px, claro e escuro): modo certo, sem rolagem lateral nem texto cortado, «Agendar» sem sobreposição e com alvo adequado", async () => {
  const falhas = [], medidas = [];
  for (const [p, t] of [[pm, "claro"], [pm, "escuro"], [pt, "claro"], [pt, "escuro"]]) { await tema(p, t);
    for (const [w, h] of VPS) { await lista(p, w, h); const id = `${p === pt ? "toque" : "mouse"} ${t} ${w}×${h}`;
      const r = await p.evaluate(() => { const linhas = [...document.querySelectorAll("#vista tbody tr")], wr = document.querySelector("#vista .table-wrap").getBoundingClientRect(), inter = (a, b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1;
        const dados = linhas.map((tr) => { const ag = tr.querySelector(".row-actions a").getBoundingClientRect(), tb = tr.getBoundingClientRect(); let sobrepoe = false, cortado = false;
          for (const td of tr.querySelectorAll("td:not(.row-actions)")) { const g = document.createRange(); g.selectNodeContents(td); for (const q of g.getClientRects()) if (q.width && inter(q, ag)) sobrepoe = true; if (td.scrollWidth > td.clientWidth + 1) cortado = true; }
          return { sobrepoe, cortado, h: tb.height, ag: [ag.width, ag.height], fora: tb.left < wr.left - 0.5 || tb.right > wr.right + 0.5 }; });
        return { modo: getComputedStyle(linhas[0]).display, rolagem: document.documentElement.scrollWidth - document.documentElement.clientWidth, n: linhas.length, sobrepoe: dados.filter((x) => x.sobrepoe).length, cortado: dados.filter((x) => x.cortado).length, fora: dados.filter((x) => x.fora).length,
          maior: Math.round(Math.max(...dados.map((x) => x.h))), agendarMin: [Math.min(...dados.map((x) => x.ag[0])), Math.min(...dados.map((x) => x.ag[1]))] }; });
      medidas.push({ id, ...r });
      const esperado = w <= 699 ? "grid" : w <= 760 ? "block" : "table-row"; if (r.modo !== esperado) falhas.push(`${id}: modo ${r.modo}, esperado ${esperado}`);
      if (r.rolagem > 0) falhas.push(`${id}: rolagem horizontal de ${r.rolagem}px`); if (r.sobrepoe) falhas.push(`${id}: «Agendar» sobre os dados em ${r.sobrepoe} linhas`); if (r.cortado) falhas.push(`${id}: texto cortado em ${r.cortado} linhas`); if (r.fora && w <= 760) falhas.push(`${id}: ${r.fora} cartões fora do .table-wrap`);
      // alvo de 44 × 44 px: cartão (≤ 699), toda a faixa de tablet (700–1099, QUALQUER ponteiro) e qualquer largura em tela de toque; desktop com mouse (≥ 1100) não cresce
      const exige44 = w <= 1099 || p === pt; if (!exige44 && r.agendarMin[1] >= 44) falhas.push(`${id}: «Agendar» cresceu no desktop com mouse (${Math.round(r.agendarMin[1])} px de altura)`);
      if (exige44 && (r.agendarMin[1] < 43.5 || r.agendarMin[0] < 43.5)) falhas.push(`${id}: alvo de «Agendar» ${Math.round(r.agendarMin[0])}×${Math.round(r.agendarMin[1])} px`);
    } }
  resultado.C6 = medidas; assert.deepEqual(falhas, []);
});

T("C7 recepção e funcionária abrem a ficha pelo card (permissões inalteradas)", async () => {
  await tema(pm, "claro");
  await pm.evaluate(async () => { const U = await import("./js/data/usuarios.js"); await U.criar({ nome: "Recepção Teste", usuario: "recep", perfil: "recepcao", senha: "senha-de-teste-123" }); await U.criar({ nome: "Funcionária Teste", usuario: "func", perfil: "funcionario", senha: "senha-de-teste-123" }); });
  const falhas = [], medidas = [];
  for (const u of ["recep", "func"]) {
    const pf = await ctxM.newPage(); await pf.clock.setFixedTime(new Date(AGORA_B8)); await abrir(pf, srv.url); await pf.setViewportSize({ width: 390, height: 844 }); await entrarUI(pf, u, "senha-de-teste-123");
    await lista(pf, 390, 844); const d = await ponto(pf, "telefone"); const rec = await quemRecebe(pf, d.xy);
    if (rec.href !== `#/cliente/${d.id}`) falhas.push(`${u}: telefone cai em ${rec.href}`);
    await pf.mouse.click(...d.xy); const r = await aposClique(pf, "#/cliente/").catch(() => ({ erro: 1 }));
    if (r.erro || r.eventos.length !== 1 || r.hash !== `#/cliente/${d.id}`) falhas.push(`${u}: ficha não abriu uma vez (${JSON.stringify(r)})`);
    medidas.push({ perfil: u, hash: r.hash }); await pf.close();
  }
  resultado.C7 = medidas; assert.deepEqual(falhas, []);
});

T("C8 nenhum dado muda: a impressão digital do banco é a mesma antes e depois dos cliques no card e em «Agendar»", async () => {
  await tema(pm, "claro"); await lista(pm, 390, 844); const antes = await impressao(pm);
  for (const k of ["telefone", "indicador"]) { await lista(pm, 390, 844); const d = await ponto(pm, k); await pm.mouse.click(...d.xy); await aposClique(pm, "#/cliente/"); }
  await lista(pm, 390, 844); const d = await ponto(pm, "agendar"); await pm.mouse.click(...d.xy); await pm.waitForFunction(() => location.hash.startsWith("#/atendimento/novo")); await pm.waitForSelector("#f-at");
  await lista(pm, 390, 844); const depois = await impressao(pm);
  assert.deepEqual(depois, antes);
});

T("C9 isolamento: Serviços e Despesas (também .responsive-table) não recebem nada do cartão de Clientes", async () => {
  const falhas = [], medidas = [];
  for (const rota of ["servicos", "despesas"]) for (const [w, h] of [[390, 844], [760, 1000], [800, 1280], [1280, 800]]) for (const p of [pm, pt]) {
    await tema(p, "claro"); await ir(p, rota, w, h); await p.waitForSelector("#vista .responsive-table tbody tr");
    const r = await p.evaluate(() => { const tr = document.querySelector("#vista .responsive-table tbody tr"), wr = tr.closest(".table-wrap"), a = [...tr.querySelectorAll("a, button")], ac = a[0] && getComputedStyle(a[0]); const out = { comClasse: document.querySelectorAll("#vista .cliente-card, #vista .cliente-card-link").length, trPos: getComputedStyle(tr).position, trCursor: getComputedStyle(tr).cursor, overflowX: wr ? getComputedStyle(wr).overflowX : null, esticado: [...tr.querySelectorAll("a")].filter((x) => getComputedStyle(x, "::after").position === "absolute").length, acaoZ: ac ? ac.zIndex : null };
      return out; });
    const id = `${p === pt ? "toque" : "mouse"} ${rota} ${w}×${h}`; medidas.push({ id, ...r });
    if (r.comClasse) falhas.push(`${id}: ${r.comClasse} elementos com a classe do cartão de Clientes`); if (r.trPos !== "static") falhas.push(`${id}: <tr> com position ${r.trPos}`); if (r.trCursor === "pointer") falhas.push(`${id}: <tr> com cursor pointer`);
    if (r.esticado) falhas.push(`${id}: link esticado em ${r.esticado} links`); if (w <= 760 && r.overflowX === "visible") falhas.push(`${id}: .table-wrap com overflow visível`); if (r.acaoZ && r.acaoZ !== "auto") falhas.push(`${id}: ação com z-index ${r.acaoZ}`);
    if (w <= 760) { await p.mouse.move(0, 0); const t0 = await p.evaluate(() => getComputedStyle(document.querySelector("#vista .responsive-table tbody tr")).transform); const bb = await p.locator("#vista .responsive-table tbody tr").first().boundingBox(); if (p === pm) { await p.mouse.move(bb.x + 20, bb.y + 20); await p.waitForTimeout(350); const t1 = await p.evaluate(() => getComputedStyle(document.querySelector("#vista .responsive-table tbody tr")).transform); if (t1 !== t0) falhas.push(`${id}: o cartão levantou no hover (${t0} → ${t1})`); } }
  }
  resultado.C9 = medidas; assert.deepEqual(falhas, []);
});
