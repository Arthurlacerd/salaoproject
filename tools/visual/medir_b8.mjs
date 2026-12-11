#!/usr/bin/env node
// Salão.gestão — medições e comparação visual do B8 (11.12.0): hierarquia de Hoje e Agenda (H1, H2, H7, A1, A2), ações
// dos cartões (H3) e atalhos/botão + (G5).
//
// Abre DUAS cópias do app no Chromium, com os mesmos dados (tests/e2e/_dia_b8.js: um atendimento em cada situação e
// duas pendências), o mesmo relógio (10/12/2026 10:40, America/São_Paulo) e prefers-reduced-motion:
//   "antes"  = a referência --antes (main da 11.11.0);
//   "depois" = a mesma referência com as pastas css/ e js/ da árvore de trabalho (menos js/versao.js), integridade
//              refeita pelo build oficial — isola o efeito do B8, sem o ruído do número da versão.
// Medidas (cada uma grava um JSON em <saida>/medidas/):
//   hoje     390×844, 320×640, 768×1024 e 1280×900, dois temas: onde ficam topo, atalhos, Próximo, Agenda do dia
//            (título e 1º cartão) e indicadores; o limite da área livre (barra inferior e, no depois, a faixa do +);
//            altura da página; quantas vezes cada informação aparece.
//   cartoes  Hoje, Agenda (dia e pendências) e o detalhe de cada atendimento, 390 e 1280 px: ações à vista, total de
//            ações, selos e texto de pagamento de cada cartão.
//   acoes    administrador, recepção e funcionário, 1280 px: as ações de cada cartão (à vista + "Mais ações") nas duas
//            cópias — removidas (esperado: nenhuma) e novas.
//   fab      390×844 e 320×640, dois temas, 13 telas: o que aparece na área do botão + quando ele fica invisível (grade
//            7 × 7), rolando a página do topo ao fim em passos de 40 px — campos, valores, ações e texto que ele cobre.
//   agenda   390×844 e 1280×900, dois temas: posição da barra de data, do aviso, da lista e das pendências; altura da
//            barra; ← data → numa linha.
//   atalhos  390, 700, 768, 1024, 1100 e 1280 px: à vista ou não, quantas linhas, altura da linha, palavras partidas.
// Capturas em <saida>/capturas/ (fora do repositório); pranchas: python3 tools/visual/montar_pranchas_b8.py.
// Uso: node tools/visual/medir_b8.mjs [--antes <ref>] [--saida <pasta>] [--so hoje,cartoes,acoes,fab,agenda,atalhos]
import path from "node:path";
import { mkdirSync, writeFileSync, rmSync, cpSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { servidor, navegador, abrir, configurarAdmin, entrarUI, versaoGit, limpar, RAIZ } from "../../tests/e2e/_ambiente.js";
import { semearDiaB8, AGORA_B8 } from "../../tests/e2e/_dia_b8.js";

const arg = (n, d) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : d; };
const REF = arg("--antes", "bb4e25c");
const SAIDA = path.resolve(RAIZ, arg("--saida", "docs/evidencias/11.12.0-b8"));
const FASES = arg("--so", "hoje,cartoes,acoes,fab,agenda,atalhos").split(",");
const TEMAS = ["claro", "escuro"], SENHA = "senha-de-teste-123";
const SEM_ANIMACAO = "*,*::before,*::after{transition:none!important;animation:none!important;caret-color:transparent!important}";
const slug = (r) => r.replace(/[?=/&]/g, "-");

async function preparar(nav, dir, nome) {
  const srv = await servidor(dir), ctx = await nav.newContext({ viewport: { width: 390, height: 844 }, timezoneId: "America/Sao_Paulo", locale: "pt-BR", reducedMotion: "reduce" });
  const page = await ctx.newPage(); await page.clock.setFixedTime(new Date(AGORA_B8));
  await abrir(page, srv.url); await configurarAdmin(page); const ids = await semearDiaB8(page);
  await page.evaluate(async (s) => { const U = await import("./js/data/usuarios.js");
    await U.criar({ nome: "Joana Recepção", usuario: "recep", perfil: "recepcao", senha: s });
    await U.criar({ nome: "Bruna Funcionária", usuario: "func", perfil: "funcionario", senha: s }); }, SENHA);
  return { nome, srv, ctx, page, ids };
}
const tema = (page, t) => page.evaluate(async (v) => { const D = await import("./js/data/database.js"); await D.definirConfig("tema", v); }, t);
async function ir(page, rota) {
  await page.evaluate(() => { location.hash = "#/neutra-b8"; }); await page.waitForSelector("#vista .empty-state", { timeout: 15000 });
  await page.evaluate(() => document.querySelectorAll("#vista > *").forEach((e) => e.setAttribute("data-anterior", "")));
  await page.evaluate((h) => { location.hash = h; }, "#/" + rota); await page.waitForSelector("#vista > *:not(.skeleton):not([data-anterior])", { timeout: 15000 });
  await page.addStyleTag({ content: SEM_ANIMACAO }); await page.mouse.move(0, 0); await page.waitForTimeout(120);
}
async function comoPerfil(page, usuario) { await page.evaluate(async () => (await import("./js/data/usuarios.js")).sair()); await entrarUI(page, usuario, SENHA); }

// ------------------------------------------------------------------------------------------------- leituras na página
/** O que aparecia mais de uma vez na tela Hoje: padrão (no texto visível de #vista, que já vem em maiúsculas onde o CSS
 *  usa text-transform) e flags. O aviso "não visitam há 30 dias" também repetia o cartão Clientes, mas não aparece com
 *  estes dados (ninguém sem visita há 30 dias). */
const REPETICOES = {
  "previsto do dia": ["previsto", "i"],                                 // resumo do topo, indicador, "Financeiro de hoje"
  "recebido hoje": ["recebido", "i"],                                   // indicador, "Financeiro de hoje"
  "pendências (rótulo)": ["PENDÊNCIAS|Pendências", ""],                 // indicador, "Financeiro de hoje" (não o link "Ver pendências")
  "próximo atendimento": ["Próximo: \\d{2}:\\d{2} —|PRÓXIMO ATENDIMENTO", ""], // aviso, cartão
  "aniversário": ["aniversári", "i"],                                   // aviso, cartão Clientes
  "VIP sem agenda": ["VIP", ""],                                        // aviso, cartão Clientes
  "janelas livres": ["janela\\(s\\) livre|Horários livres", "i"],       // resumo do topo, indicador
};
/** Tela Hoje: posições, limite da área livre e repetições. */
const lerHoje = (page) => page.evaluate((REPETICOES) => {
  const vis = (e) => e && e.getClientRects().length > 0 && getComputedStyle(e).display !== "none";
  const caixa = (e) => { if (!vis(e)) return null; const b = e.getBoundingClientRect(); return { top: Math.round(b.top), bottom: Math.round(b.bottom), h: Math.round(b.height) }; };
  const nav = document.querySelector(".bottom-nav"), fab = document.querySelector(".fab"), faixa = getComputedStyle(document.body, "::after");
  const temFaixa = vis(fab) && innerWidth < 700 && faixa.display !== "none";
  const limite = Math.min(vis(nav) ? nav.getBoundingClientRect().top : innerHeight, temFaixa ? innerHeight - parseFloat(faixa.height) : innerHeight);
  const h2 = [...document.querySelectorAll("#vista h2")].find((x) => x.textContent.trim() === "Agenda de hoje"), c = document.querySelector("#lista-hoje .appt");
  const hora = c && c.querySelector(".appt-time strong"), cli = c && c.querySelector(".appt-client"), txt = document.querySelector("#vista").innerText;
  const r = { limite: Math.round(limite), faixa: temFaixa ? Math.round(parseFloat(faixa.height)) : 0, fab: caixa(fab), topo: caixa(document.querySelector(".dash-hero")),
    atalhos: caixa(document.querySelector("#vista .quick-actions")), avisos: caixa(document.querySelector("#vista .insights")), proximo: caixa(document.querySelector(".next-card")),
    agendaTitulo: caixa(h2), primeiroCartao: caixa(c), primeiroHorario: caixa(hora), primeiroCliente: caixa(cli), indicadores: caixa(document.querySelector(".dash-metrics")),
    alturaPagina: document.documentElement.scrollHeight,
    vezes: Object.fromEntries(Object.entries(REPETICOES).map(([k, [p, f]]) => [k, (txt.match(new RegExp(p, f + "g")) || []).length])),
    textoAvisos: [...document.querySelectorAll("#vista .insight")].map((i) => i.innerText.replace(/\s+/g, " ").trim()),
    textoTopo: document.querySelector(".dash-hero").innerText.replace(/\s+/g, " ").trim() };
  r.tituloNaPrimeiraTela = !!r.agendaTitulo && r.agendaTitulo.bottom <= r.limite;
  r.cartaoNaPrimeiraTela = !!(r.primeiroHorario && r.primeiroCliente) && r.primeiroHorario.bottom <= r.limite && r.primeiroCliente.bottom <= r.limite;
  r.proximoNaPrimeiraTela = !!r.proximo && r.proximo.bottom <= r.limite;
  return r;
}, REPETICOES);
/** Cartões da tela: ações à vista e no total, selos, pagamento (o mesmo coletor do teste C2). */
const lerCartoes = (page) => page.evaluate(() => [...document.querySelectorAll("#vista .appt")].map((c) => {
  const vis = (e) => e.getClientRects().length > 0 && getComputedStyle(e).visibility !== "hidden", todas = [...c.querySelectorAll(".appt-actions button, .appt-actions a")];
  return { id: +(c.querySelector(".appt-client").getAttribute("href").split("/").pop()),
    lugar: c.closest("[data-pendencias]") ? "pendencias" : c.closest("#lista-hoje") ? "hoje" : c.closest("#lista-ag") ? "agenda" : "detalhe",
    aVista: todas.filter(vis).map((e) => (e.matches("[data-mais]") ? "Mais ações" : e.textContent.trim())), total: todas.filter((e) => !e.matches("[data-mais]")).length,
    noMenu: [...c.querySelectorAll(".appt-more button, .appt-more a")].map((e) => e.textContent.trim()),
    selos: [...c.querySelectorAll(".badge")].map((b) => b.textContent.trim()), dinheiro: c.querySelector(".appt-money")?.innerText.replace(/\s+/g, " ").trim() || "" };
}));
/** Ações de cada cartão (à vista ou no "Mais ações"): [chave, rótulo]. */
const lerAcoes = (page) => page.evaluate(() => [...document.querySelectorAll("#vista .appt")].map((c) => ({
  id: +(c.querySelector(".appt-client").getAttribute("href").split("/").pop()),
  lugar: c.closest("[data-pendencias]") ? "pendencias" : c.closest("#lista-hoje") ? "hoje" : c.closest("#lista-ag") ? "agenda" : "detalhe",
  acoes: [...c.querySelectorAll(".appt-actions [data-status], .appt-actions a.act-btn")].map((e) => [e.dataset.status ? "status:" + e.dataset.status.split(":")[1] : "link:" + e.getAttribute("href"), e.textContent.trim()]) })));
/** O que aparece na área do botão + com ele invisível, do topo ao fim da página. */
const lerSobFab = (page) => page.evaluate(async () => {
  const fab = document.querySelector(".fab"); if (!fab || getComputedStyle(fab).display === "none") return { botao: false };
  const f = fab.getBoundingClientRect(), max = document.documentElement.scrollHeight - innerHeight, achados = new Map(), tipos = { campo: 0, valor: 0, acao: 0, outro: 0 }; let passos = 0, cenasCom = 0;
  const quadro = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  // campo: entrada de dados (e o rótulo dela); ação: link ou botão; valor: dinheiro (R$, no próprio elemento, sem contar
  // o fundo do cartão que contém um valor); outro: texto, título ou fundo de cartão/painel
  const tipo = (e) => (e.closest("input, select, textarea, label") ? "campo" : e.closest("a, button, summary") ? "acao"
    : e.closest(".appt-money") || (!e.children.length && /R\$\s?\d/.test(e.textContent)) ? "valor" : "outro");
  const nome = (e) => { const k = e.closest("a, button, input, select, textarea, summary, label, .appt-money, .money, td, h2, h3, p, li, strong, small") || e; return `${k.tagName.toLowerCase()}${k.classList.length ? "." + [...k.classList].slice(0, 2).join(".") : ""}: ${(k.value || k.textContent || "").trim().replace(/\s+/g, " ").slice(0, 32)}`; };
  fab.style.visibility = "hidden";
  try {
    for (let y = 0; ; y += 40) { scrollTo({ top: Math.min(y, max), behavior: "instant" }); await quadro(); passos++; let nesta = false;
      for (let i = 0; i < 7; i++) for (let j = 0; j < 7; j++) { const e = document.elementFromPoint(f.left + 1 + (f.width - 2) * i / 6, f.top + 1 + (f.height - 2) * j / 6);
        if (e && e.closest("#vista")) { nesta = true; const k = nome(e); if (!achados.has(k)) { achados.set(k, tipo(e)); tipos[tipo(e)]++; } } }
      if (nesta) cenasCom++; if (y >= max) break; }
  } finally { fab.style.visibility = ""; scrollTo({ top: 0, behavior: "instant" }); }
  return { botao: true, fab: { top: Math.round(f.top), bottom: Math.round(f.bottom), w: Math.round(f.width) }, passos, posicoesComConteudoSob: cenasCom, elementos: achados.size, tipos,
    exemplos: [...achados].slice(0, 16).map(([k, t]) => `${t} · ${k}`) };
});
const lerAgenda = (page) => page.evaluate(() => {
  const r = (s) => { const e = document.querySelector(s); if (!e || !e.getClientRects().length) return null; const b = e.getBoundingClientRect(); return { top: Math.round(b.top), bottom: Math.round(b.bottom), h: Math.round(b.height) }; };
  const nav = [...document.querySelectorAll(".agenda-date-nav > *")].filter((e) => e.getClientRects().length).map((e) => { const b = e.getBoundingClientRect(); return { el: e.matches(".text-link") ? "Hoje" : e.matches("input") ? "data" : e.getAttribute("aria-label"), top: Math.round(b.top), meio: Math.round(b.top + b.height / 2), w: Math.round(b.width) }; });
  return { barra: r(".agenda-bar"), aviso: r(".agenda-aviso-pend"), resumo: r(".agenda-summary"), lista: r("#lista-ag"), pendencias: r("[data-pendencias]"), navData: nav,
    navNumaLinha: nav.filter((x) => x.el !== "Hoje").length === 3 && Math.max(...nav.filter((x) => x.el !== "Hoje").map((x) => x.meio)) - Math.min(...nav.filter((x) => x.el !== "Hoje").map((x) => x.meio)) <= 4,
    alturaPagina: document.documentElement.scrollHeight };
});
const lerAtalhos = (page) => page.evaluate(() => {
  const row = document.querySelector("#vista .quick-actions"); if (!row) return null; const qs = [...row.querySelectorAll(".qa")], b = row.getBoundingClientRect();
  if (getComputedStyle(row).display === "none") return { aVista: false, n: qs.length };
  const partidas = []; for (const q of qs) { const tw = document.createTreeWalker(q, NodeFilter.SHOW_TEXT);
    for (let n; (n = tw.nextNode());) for (const m of n.textContent.matchAll(/\S{3,}/g)) { const rg = document.createRange(); rg.setStart(n, m.index); rg.setEnd(n, m.index + m[0].length);
      if (new Set([...rg.getClientRects()].filter((x) => x.width > 0).map((x) => Math.round(x.top / 4))).size > 1) partidas.push(m[0]); } }
  return { aVista: getComputedStyle(row).display !== "none", n: qs.length, linhas: new Set(qs.map((q) => Math.round(q.getBoundingClientRect().top))).size, altura: Math.round(b.height),
    top: Math.round(b.top), icones: qs.filter((q) => { const i = q.querySelector(".ico-tile"); return i && getComputedStyle(i).display !== "none"; }).length, partidas };
});

async function main() {
  const dirAntes = versaoGit(REF); if (!dirAntes) throw new Error("referência não encontrada: " + REF);
  const dirDepois = versaoGit(REF);
  for (const d of ["css", "js"]) rmSync(path.join(dirDepois, d), { recursive: true, force: true });
  cpSync(path.join(RAIZ, "css"), path.join(dirDepois, "css"), { recursive: true });
  cpSync(path.join(RAIZ, "js"), path.join(dirDepois, "js"), { recursive: true, filter: (f) => !f.endsWith(path.join("js", "versao.js")) });
  cpSync(path.join(dirAntes, "js/versao.js"), path.join(dirDepois, "js/versao.js"));
  execFileSync("python3", [path.join(RAIZ, "tools/construir_pwa.py"), "--raiz", dirDepois, "--quieto"], { stdio: "inherit" });

  const nav = await navegador();
  const A = await preparar(nav, dirAntes, "antes"), D = await preparar(nav, dirDepois, "depois");
  if (JSON.stringify(A.ids) !== JSON.stringify(D.ids)) throw new Error("as duas cópias não têm os mesmos ids");
  const ids = D.ids, ambos = (fn) => Promise.all([A, D].map(fn)), apelido = Object.fromEntries(Object.entries(ids).map(([k, v]) => [v, k]));
  const SIT = await D.page.evaluate(async () => Object.fromEntries((await (await import("./js/data/database.js")).ler("atendimentos")).map((a) => [a.id, a.status_atendimento])));
  mkdirSync(path.join(SAIDA, "medidas"), { recursive: true });
  const t0 = Date.now(), seg = () => Math.round((Date.now() - t0) / 1000);
  const capturas = (sub) => { const d = path.join(SAIDA, "capturas", sub); rmSync(d, { recursive: true, force: true }); mkdirSync(d, { recursive: true }); return d; };
  const foto = (c, arq, opts = {}) => c.page.screenshot({ path: arq, type: "jpeg", quality: 80, ...opts });
  // página inteira: a janela cresce até a altura da página (a barra inferior e o botão + ficam no fim, onde a rolagem os
  // deixa, e não no meio da imagem, como numa captura fullPage)
  const inteira = async (c, arq) => { const vp = c.page.viewportSize(), alt = await c.page.evaluate(() => document.documentElement.scrollHeight);
    await c.page.setViewportSize({ width: vp.width, height: alt }); await c.page.waitForTimeout(150); await foto(c, arq); await c.page.setViewportSize(vp); await c.page.waitForTimeout(80); };
  const gravar = (nome, dados) => writeFileSync(path.join(SAIDA, "medidas", nome), JSON.stringify({ antes: REF, gerado: "node tools/visual/medir_b8.mjs", ...dados }, null, 1));

  if (FASES.includes("hoje")) {
    const out = { descricao: "Tela Hoje: posições (px a partir do topo da janela), limite da área livre e repetições", cenas: [] }, dir = capturas("hoje");
    for (const t of TEMAS) { await ambos((c) => tema(c.page, t));
      for (const [w, h] of [[390, 844], [320, 640], [768, 1024], [1280, 900]]) { await ambos((c) => c.page.setViewportSize({ width: w, height: h }));
        const cena = { tema: t, largura: w, altura: h };
        for (const c of [A, D]) { await ir(c.page, "hoje"); cena[c.nome] = await lerHoje(c.page);
          await foto(c, path.join(dir, `${c.nome}-${t}-${w}.jpg`)); if (w === 390 || w === 1280) await inteira(c, path.join(dir, `${c.nome}-${t}-${w}-inteira.jpg`)); }
        out.cenas.push(cena);
      } }
    gravar("hoje.json", out); console.log(`hoje: ${out.cenas.length} cenas (${seg()} s)`);
  }

  if (FASES.includes("cartoes")) {
    const out = { descricao: "Cartões de atendimento (administrador, tema claro): ações à vista, total de ações, selos e dinheiro", cenas: [] }, dir = capturas("cartoes");
    await ambos((c) => tema(c.page, "claro"));
    for (const [w, h] of [[390, 844], [1280, 900]]) { await ambos((c) => c.page.setViewportSize({ width: w, height: h }));
      for (const rota of ["hoje", "agenda", ...Object.values(ids).map((i) => `atendimento/${i}`)]) {
        const cena = { largura: w, rota };
        for (const c of [A, D]) { await ir(c.page, rota); cena[c.nome] = (await lerCartoes(c.page)).map((x) => ({ apelido: apelido[x.id], situacao: SIT[x.id], ...x })); }
        out.cenas.push(cena);
      }
      // cartões com "Mais ações" aberto (só depois): Agendado, Em atendimento e realizado com saldo
      await ir(D.page, "hoje");
      // um cartão de cada situação (a pendência está na Agenda), antes e depois; no depois, também com "Mais ações" aberto
      const CARTOES = [["agendado", "hoje", "#lista-hoje"], ["andamento", "hoje", "#lista-hoje"], ["parcial", "hoje", "#lista-hoje"], ["pago", "hoje", "#lista-hoje"],
        ["cancelado", "hoje", "#lista-hoje"], ["pendAgendado", "agenda", "[data-pendencias]"]];
      for (const c of [A, D]) for (const [k, rota, lista] of CARTOES) { await ir(c.page, rota);
        const card = c.page.locator(`${lista} .appt:has(.appt-client[href="#/atendimento/${ids[k]}"])`);
        await card.screenshot({ path: path.join(dir, `${c.nome}-${k}-${w}.jpg`), type: "jpeg", quality: 82 });
        if (c === D && (await card.locator("[data-mais]").count())) { await card.locator("[data-mais]").click(); await c.page.mouse.move(0, 0); // sem :hover na captura
          await card.screenshot({ path: path.join(dir, `depois-mais-${k}-${w}.jpg`), type: "jpeg", quality: 82 }); await card.locator("[data-mais]").click(); } }
    }
    const resumo = {};
    for (const nome of ["antes", "depois"]) { const todos = out.cenas.flatMap((x) => x[nome]);
      resumo[nome] = { cartoes: todos.length, maxAVista: Math.max(...todos.map((x) => x.aVista.length)), comMaisDeDuasAVista: todos.filter((x) => x.aVista.length > 2).length,
        comMaisDeUmSelo: todos.filter((x) => x.selos.length > 1).length, aVistaPorCartao: Object.entries(todos.reduce((m, x) => ((m[x.aVista.length] = (m[x.aVista.length] || 0) + 1), m), {})).map(([k, v]) => `${k} ação(ões): ${v}`) }; }
    out.resumo = resumo; gravar("cartoes.json", out); console.log(`cartoes: ${JSON.stringify(resumo)} (${seg()} s)`);
  }

  if (FASES.includes("acoes")) {
    const col = {};
    await ambos((c) => c.page.setViewportSize({ width: 1280, height: 900 })); await ambos((c) => tema(c.page, "claro"));
    for (const c of [A, D]) { col[c.nome] = {};
      for (const perfil of ["admin", "recep", "func"]) { await comoPerfil(c.page, perfil);
        for (const rota of ["hoje", "agenda", ...Object.values(ids).map((i) => `atendimento/${i}`)]) { await ir(c.page, rota);
          for (const x of await lerAcoes(c.page)) col[c.nome][`${perfil}|${x.lugar}|${x.id}`] = x.acoes; } }
      await comoPerfil(c.page, "admin"); }
    const removidas = [], novas = [], rotulos = [];
    for (const [k, lista] of Object.entries(col.antes)) { const agora = new Map((col.depois[k] || []).map(([c, r]) => [c, r]));
      for (const [c, r] of lista) { if (!agora.has(c)) removidas.push(`${k}: ${r} (${c})`); else if (agora.get(c) !== r) rotulos.push(`${k}: ${r} → ${agora.get(c)} (${c})`); } }
    for (const [k, lista] of Object.entries(col.depois)) { const eram = new Set((col.antes[k] || []).map(([c]) => c));
      for (const [c, r] of lista) if (!eram.has(c)) novas.push(`${k} (${SIT[k.split("|")[2]]}): ${r} (${c})`); }
    gravar("acoes.json", { descricao: "Ações de cada cartão (à vista + Mais ações) por perfil|lugar|id, nas duas cópias", cartoes: Object.keys(col.antes).length, removidas, novas, rotulosTrocados: rotulos, antes: col.antes, depois: col.depois });
    console.log(`acoes: ${Object.keys(col.antes).length} cartões, ${removidas.length} removidas, ${novas.length} novas, ${rotulos.length} rótulos trocados (${seg()} s)`);
  }

  if (FASES.includes("fab")) {
    const out = { descricao: "Área do botão + com ele invisível (grade 7×7), rolando do topo ao fim em passos de 40 px: conteúdo que ele cobre", cenas: [] }, dir = capturas("fab");
    const ROTAS = ["hoje", "agenda", "atendimentos", "clientes", "financeiro", "financeiro?aba=pendencias", "servicos", "painel", "manutencao", `atendimento/${ids.parcial}`, "atendimento/novo", `atendimento/${ids.parcial}/pagamento`, "despesas"];
    for (const t of TEMAS) { await ambos((c) => tema(c.page, t));
      for (const [w, h] of [[390, 844], [320, 640]]) { await ambos((c) => c.page.setViewportSize({ width: w, height: h }));
        for (const rota of ROTAS) { const cena = { tema: t, largura: w, rota };
          for (const c of [A, D]) { await ir(c.page, rota); cena[c.nome] = await lerSobFab(c.page); }
          out.cenas.push(cena);
        }
        // capturas: Hoje e Atendimentos rolados, formulário de novo atendimento
        for (const c of [A, D]) for (const [rota, y] of [["hoje", 700], ["hoje", 1500], ["atendimentos", 420], ["agenda", 900], ["atendimento/novo", 300], [`atendimento/${ids.parcial}/pagamento`, 200]]) {
          await ir(c.page, rota); await c.page.evaluate((v) => scrollTo({ top: v, behavior: "instant" }), y); await c.page.waitForTimeout(80);
          await foto(c, path.join(dir, `${c.nome}-${t}-${w}-${slug(rota.replace(/\d+/g, "ID"))}-${y}.jpg`)); }
      } }
    const soma = (nome, f) => out.cenas.filter(f).reduce((s, x) => s + (x[nome].elementos || 0), 0);
    out.resumo = Object.fromEntries(["antes", "depois"].map((n) => [n, { cenasComBotao: out.cenas.filter((x) => x[n].botao).length, cenasComConteudoSob: out.cenas.filter((x) => x[n].elementos > 0).length,
      elementosSob: soma(n, () => true), tipos: out.cenas.reduce((m, x) => { for (const [k, v] of Object.entries(x[n].tipos || {})) m[k] = (m[k] || 0) + v; return m; }, {}) }]));
    gravar("fab.json", out); console.log(`fab: ${JSON.stringify(out.resumo)} (${seg()} s)`);
  }

  if (FASES.includes("agenda")) {
    const out = { descricao: "Agenda (Agendamentos, dia de hoje): posições (px a partir do topo da janela) e barra de data", cenas: [] }, dir = capturas("agenda");
    for (const t of TEMAS) { await ambos((c) => tema(c.page, t));
      for (const [w, h] of [[390, 844], [1280, 900]]) { await ambos((c) => c.page.setViewportSize({ width: w, height: h }));
        const cena = { tema: t, largura: w };
        for (const c of [A, D]) { await ir(c.page, "agenda"); cena[c.nome] = await lerAgenda(c.page);
          await foto(c, path.join(dir, `${c.nome}-${t}-${w}.jpg`)); await inteira(c, path.join(dir, `${c.nome}-${t}-${w}-inteira.jpg`)); }
        out.cenas.push(cena);
      } }
    gravar("agenda.json", out); console.log(`agenda: ${out.cenas.length} cenas (${seg()} s)`);
  }

  if (FASES.includes("atalhos")) {
    const out = { descricao: "Atalhos da tela Hoje por largura (tema claro)", cenas: [] }, dir = capturas("atalhos");
    await ambos((c) => tema(c.page, "claro"));
    for (const [w, h] of [[390, 844], [700, 900], [768, 1024], [1024, 768], [1100, 900], [1280, 900]]) { await ambos((c) => c.page.setViewportSize({ width: w, height: h }));
      const cena = { largura: w };
      for (const c of [A, D]) { await ir(c.page, "hoje"); cena[c.nome] = await lerAtalhos(c.page);
        const qa = c.page.locator("#vista .quick-actions"); if (cena[c.nome]?.aVista) await qa.screenshot({ path: path.join(dir, `${c.nome}-${w}.jpg`), type: "jpeg", quality: 85 }); }
      out.cenas.push(cena);
    }
    gravar("atalhos.json", out); console.log(`atalhos: ${out.cenas.length} cenas (${seg()} s)`);
  }

  await nav.close(); for (const c of [A, D]) await c.srv.fechar(); limpar(dirAntes, dirDepois);
}
main().catch((e) => { console.error(e); process.exit(1); });
