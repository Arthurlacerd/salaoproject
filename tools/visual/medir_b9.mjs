#!/usr/bin/env node
// Salão.gestão — medições e comparação visual do B9 (11.13.0): linguagem e rótulos (G9 Pendências × A receber, CP2 menu
// = título, RC1 Registrar pagamento, H6 plurais sem "(s)", G10 rótulos, H4 diálogos).
//
// Abre DUAS cópias do app no Chromium, com os mesmos dados (tests/e2e/_dia_b8.js: um atendimento em cada situação, duas
// pendências de dias anteriores e uma despesa), o mesmo relógio (10/12/2026 10:40, America/São_Paulo) e
// prefers-reduced-motion:
//   "antes"  = a referência --antes (main da 11.12.0);
//   "depois" = a mesma referência com as pastas css/ e js/ da árvore de trabalho (menos js/versao.js), integridade
//              refeita pelo build oficial — isola o efeito do B9, sem o ruído do número da versão.
// Medidas (cada uma grava um JSON em <saida>/medidas/):
//   rotulos   1280 px, três perfis (administração, recepção, funcionário): o rótulo de cada item do menu × o título
//             (h1) e a sobrancelha da tela que ele abre; os atalhos (Hoje, botão + e paleta): rótulo, destino e o título
//             ou a aba que abrem; "(s)" e "pendênci" no texto visível de cada uma das 34 telas (as notas da versão em
//             Sobre ficam fora: descrevem a mudança); os indicadores de valores não pagos em Hoje, Painel e Financeiro;
//             capturas do menu, da linha de atalhos (768, 1150 e 1280 px) e da aba que "Registrar pagamento" abre.
//   dialogos  390 px nos dois temas e 320 px no claro: título, texto, botões e destaque de cada diálogo — Cancelar
//             atendimento (sem e com valor recebido), Foi realizado, Excluir cliente (sem e com atendimentos), Excluir
//             despesa e, por último (a ação conclui o atendimento), as observações depois de Concluir; capturas.
//   caixa     390 px, tema claro: botões e sobrancelhas — o texto no código, o texto que aparece e o text-transform;
//             capturas do topo das telas e do rodapé dos formulários ("Sair sem salvar").
//   telas     320, 390, 768 e 1280 px, dois temas, 34 telas: rolagem horizontal da página e títulos, sobrancelhas,
//             botões do cabeçalho e do formulário, saudação e abas fora da tela (uma faixa que rola na horizontal conta
//             como um todo); capturas de Hoje, Financeiro › A receber, Painel e do detalhe de um atendimento com saldo.
// Capturas em <saida>/capturas/ (fora do repositório); pranchas: python3 tools/visual/montar_pranchas_b9.py.
// Uso: node tools/visual/medir_b9.mjs [--antes <ref>] [--saida <pasta>] [--so rotulos,dialogos,caixa,telas]
import path from "node:path";
import { mkdirSync, writeFileSync, rmSync, cpSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { servidor, navegador, abrir, configurarAdmin, entrarUI, versaoGit, limpar, RAIZ } from "../../tests/e2e/_ambiente.js";
import { semearDiaB8, AGORA_B8, HOJE_B8 } from "../../tests/e2e/_dia_b8.js";

const arg = (n, d) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : d; };
const REF = arg("--antes", "c898c1e");
const SAIDA = path.resolve(RAIZ, arg("--saida", "docs/evidencias/11.13.0-b9"));
const FASES = arg("--so", "rotulos,caixa,telas,dialogos").split(",");
const TEMAS = ["claro", "escuro"], SENHA = "senha-de-teste-123";
const SEM_ANIMACAO = "*,*::before,*::after{transition:none!important;animation:none!important;caret-color:transparent!important}";
const slug = (r) => r.replace(/[?=/&]/g, "-");
const ROTAS = (ids) => ["hoje", "agenda", "agenda?modo=semana", "agenda?modo=lista", "atendimentos", "atendimento/novo", "atendimento/encaixe", `atendimento/${ids.agendado}/editar`,
  `atendimento/${ids.encaixe}/encaixe`, `atendimento/${ids.parcial}`, `atendimento/${ids.cancelado}`, `atendimento/${ids.falta}`, `atendimento/${ids.parcial}/pagamento`, "clientes", "cliente/novo",
  "servicos", "servico/novo", "painel", "financeiro", "financeiro?aba=recebimentos", "financeiro?aba=pendencias", "despesas", "dados", "desfazer", "privacidade", "usuarios", "config",
  "minha-senha", "auditoria", "instalar", "integridade", "diagnostico", "manutencao", "sobre"];

async function preparar(nav, dir, nome) {
  const srv = await servidor(dir), ctx = await nav.newContext({ viewport: { width: 1280, height: 900 }, timezoneId: "America/Sao_Paulo", locale: "pt-BR", reducedMotion: "reduce" });
  const page = await ctx.newPage(); await page.clock.setFixedTime(new Date(AGORA_B8));
  await abrir(page, srv.url); await configurarAdmin(page); const ids = await semearDiaB8(page);
  await page.evaluate(async (s) => { const U = await import("./js/data/usuarios.js");
    await U.criar({ nome: "Joana Recepção", usuario: "recep", perfil: "recepcao", senha: s });
    await U.criar({ nome: "Bruna Funcionária", usuario: "func", perfil: "funcionario", senha: s }); }, SENHA);
  return { nome, srv, ctx, page, ids };
}
const tema = (page, t) => page.evaluate(async (v) => { const D = await import("./js/data/database.js"); await D.definirConfig("tema", v); }, t);
async function ir(page, rota) {
  await page.evaluate(() => { location.hash = "#/neutra-b9"; }); await page.waitForSelector("#vista .empty-state", { timeout: 15000 });
  await page.evaluate(() => document.querySelectorAll("#vista > *").forEach((e) => e.setAttribute("data-anterior", "")));
  await page.evaluate((h) => { location.hash = h; }, "#/" + rota); await page.waitForSelector("#vista > *:not(.skeleton):not([data-anterior])", { timeout: 15000 });
  await page.addStyleTag({ content: SEM_ANIMACAO }); await page.mouse.move(0, 0); await page.waitForTimeout(120);
}
async function comoPerfil(page, usuario) { await page.evaluate(async () => (await import("./js/data/usuarios.js")).sair()); await entrarUI(page, usuario, SENHA); }

// ------------------------------------------------------------------------------------------------- leituras na página
const limpo = (s) => (s ?? "").replace(/\s+/g, " ").trim();
/** Título (h1), sobrancelha e aba ativa da tela aberta. */
const lerTitulo = (page) => page.evaluate(() => { const t = (e) => e ? e.textContent.replace(/\s+/g, " ").trim() : null;
  return { h1: t(document.querySelector("#vista h1")), sobrancelha: t(document.querySelector("#vista .page-heading .eyebrow, #vista .dash-hero .eyebrow")),
    aba: t(document.querySelector("#vista .tabs a.active")) }; });
/** Texto visível da tela sem as notas da versão (Sobre › Novidades desta versão contam o que mudou e citam os termos). */
const lerTexto = (page) => page.evaluate(() => {
  const notas = [...document.querySelectorAll("#vista section")].filter((s) => s.querySelector("h2")?.textContent.trim() === "Novidades desta versão");
  notas.forEach((s) => { s.style.display = "none"; }); const t = document.body.innerText; notas.forEach((s) => { s.style.display = ""; }); return t; });
/** Indicadores de valores não pagos (rótulo, valor, nota e link) — "Pendências" (antes) ou "A receber" (depois). */
const lerIndicadores = (page, sel) => page.$$eval(sel, (l) => l.map((c) => ({ rotulo: c.querySelector(".stat-label")?.textContent.trim(), valor: c.querySelector("strong")?.textContent.trim(),
  nota: c.querySelector(".stat-note")?.textContent.trim(), link: c.querySelector("a") ? [c.querySelector("a").textContent.trim(), c.querySelector("a").getAttribute("href")] : null }))
  .filter((x) => /receber|pend[eê]ncia/i.test(`${x.rotulo} ${x.nota}`)));
/** O diálogo aberto: título, texto, botões (na ordem), destaque de perigo e o botão com o foco. */
const lerDialogo = (page) => page.evaluate(() => { const m = document.querySelector(".modal"); if (!m) return null;
  return { titulo: m.querySelector("h2")?.textContent.trim(), corpo: [...m.querySelectorAll(":scope > p")].map((p) => p.textContent.replace(/\s+/g, " ").trim()).join(" "),
    botoes: [...m.querySelectorAll(".modal-actions button")].map((b) => b.textContent.trim()), perigo: m.classList.contains("perigo"),
    foco: document.activeElement?.closest(".modal") ? document.activeElement.textContent.trim() : null,
    caixa: (() => { const b = m.getBoundingClientRect(); return { left: Math.round(b.left), right: Math.round(b.right), top: Math.round(b.top), bottom: Math.round(b.bottom) }; })() }; });
/** Layout: rolagem horizontal da página e elementos fora da tela (uma faixa que rola na horizontal conta como um todo). */
const lerLayout = (page) => page.evaluate(() => {
  const vw = document.documentElement.clientWidth, fora = [], faixas = new Set();
  const faixa = (e) => { for (let p = e.parentElement; p && p !== document.body; p = p.parentElement)
    if (/^(auto|scroll)$/.test(getComputedStyle(p).overflowX) && p.scrollWidth > p.clientWidth + 1) return p; return null; };
  const checar = (sel, nome) => document.querySelectorAll(sel).forEach((e) => { if (!e.getClientRects().length) return; const f = faixa(e), b = (f || e).getBoundingClientRect();
    if (f) faixas.add(f.className || f.tagName);
    if (b.left < -1 || b.right > vw + 1) fora.push(`${nome}: «${e.textContent.replace(/\s+/g, " ").trim().slice(0, 40)}» ${Math.round(b.left)}–${Math.round(b.right)}`); });
  checar("#vista h1", "título"); checar("#vista .page-heading .eyebrow, .dash-hero .eyebrow", "sobrancelha"); checar("#vista .form-actions .button", "botão do formulário");
  checar("#vista .heading-actions .button", "botão do cabeçalho"); checar(".dash-greeting", "saudação"); checar("#vista .tabs a, #vista .segmented a", "aba");
  const ativa = document.querySelector("#vista .tabs a.active"), ba = ativa?.getBoundingClientRect(), bf = ativa?.parentElement.getBoundingClientRect();
  return { rolagem: document.documentElement.scrollWidth - vw, fora, faixas: [...faixas],
    abaAtiva: ativa ? { texto: ativa.textContent.trim(), de: Math.round(ba.left), ate: Math.round(ba.right), inteira: ba.left >= bf.left - 1 && ba.right <= Math.min(bf.right, vw) + 1 } : null };
});
/** Caixa: botões e sobrancelhas — texto no código, texto que aparece (innerText segue o text-transform) e a regra. */
const lerCaixa = (page) => page.evaluate(() => [...document.querySelectorAll("#vista .button, #vista .act-btn, #vista .eyebrow, .dash-hero .eyebrow")]
  .filter((e) => e.getClientRects().length).map((e) => ({ tipo: e.classList.contains("eyebrow") ? "sobrancelha" : "botão", codigo: e.textContent.replace(/\s+/g, " ").trim(),
    tela: e.innerText.replace(/\s+/g, " ").trim(), textTransform: getComputedStyle(e).textTransform, letterSpacing: getComputedStyle(e).letterSpacing })).filter((x) => x.codigo));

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
  const ids = D.ids, ambos = (fn) => Promise.all([A, D].map(fn));
  mkdirSync(path.join(SAIDA, "medidas"), { recursive: true });
  const t0 = Date.now(), seg = () => Math.round((Date.now() - t0) / 1000);
  const capturas = (sub) => { const d = path.join(SAIDA, "capturas", sub); rmSync(d, { recursive: true, force: true }); mkdirSync(d, { recursive: true }); return d; };
  const foto = (c, arq, opts = {}) => c.page.screenshot({ path: arq, type: "jpeg", quality: 80, ...opts });
  const gravar = (nome, dados) => writeFileSync(path.join(SAIDA, "medidas", nome), JSON.stringify({ antes: REF, gerado: "node tools/visual/medir_b9.mjs", ...dados }, null, 1));
  /** Clica numa ação de cartão (abre "Mais ações" antes, se a ação estiver lá). */
  const acaoDoCartao = async (page, sel) => { const g = await page.$eval(sel, (b) => b.closest(".appt-more")?.id || "");
    if (g && (await page.getAttribute(`[aria-controls="${g}"]`, "aria-expanded")) !== "true") await page.click(`[aria-controls="${g}"]`);
    await page.click(sel); };

  if (FASES.includes("rotulos")) {
    const out = { descricao: "Menu × título por perfil; atalhos e destino; \"(s)\" e \"pendênci\" no texto de cada tela; indicadores de valores não pagos (1280 px, tema claro)", menu: {}, atalhos: {}, texto: {}, indicadores: {} };
    const dir = capturas("rotulos");
    await ambos((c) => c.page.setViewportSize({ width: 1280, height: 900 })); await ambos((c) => tema(c.page, "claro"));
    for (const c of [A, D]) {
      for (const perfil of ["admin", "recep", "func"]) {
        if (perfil !== "admin") await comoPerfil(c.page, perfil);
        await ir(c.page, "hoje");
        const menu = await c.page.$$eval(".side-nav .nav-link", (l) => l.map((a) => [a.querySelector(".nav-label").textContent.trim(), a.getAttribute("href")]));
        if (perfil === "admin") await foto(c, path.join(dir, `${c.nome}-menu-1280.jpg`), { clip: { x: 0, y: 0, width: 300, height: 900 } });
        const itens = [];
        for (const [rotulo, href] of menu) { await ir(c.page, href.slice(2)); const t = await lerTitulo(c.page); itens.push({ rotulo, href, ...t, igual: rotulo === t.h1 }); }
        (out.menu[perfil] ??= {})[c.nome] = { itens, diferentes: itens.filter((x) => !x.igual).map((x) => `${x.rotulo} → ${x.h1}`) };
        if (perfil !== "admin") await comoPerfil(c.page, "admin");
      }
      await ir(c.page, "hoje");
      const hoje = await c.page.$$eval(".atalhos-hoje .qa", (l) => l.map((a) => [a.textContent.replace(/\s+/g, " ").trim(), a.getAttribute("href")]));
      const mais = await c.page.$$eval("#folha-acoes .qa", (l) => l.map((a) => [a.textContent.replace(/\s+/g, " ").trim(), a.getAttribute("href")]));
      const paleta = await c.page.evaluate(() => (window.__comandos || []).filter((x) => x.url && !x.rotulo.startsWith("Abrir ")).map((x) => [x.rotulo, x.url]));
      // a linha de atalhos onde o rótulo mais longo aperta (768 e 1150 px) e no desktop comum
      for (const w of [768, 1150, 1280]) { await c.page.setViewportSize({ width: w, height: 900 }); await ir(c.page, "hoje");
        await c.page.locator(".atalhos-hoje").screenshot({ path: path.join(dir, `${c.nome}-atalhos-${w}.jpg`), type: "jpeg", quality: 85 }); }
      await c.page.setViewportSize({ width: 1280, height: 900 }); await ir(c.page, "hoje");
      const destino = [];
      for (const [rotulo, href] of hoje) { await ir(c.page, href.replace(/^#\//, "")); const t = await lerTitulo(c.page);
        const secao = await c.page.evaluate(() => [...document.querySelectorAll("#vista form h2, #vista .panel > h2")].map((h) => h.textContent.trim()).find(Boolean) ?? null);
        destino.push({ rotulo, href, ...t, secao }); }
      out.atalhos[c.nome] = { hoje, mais, paleta, destino };
      const porRota = {};
      for (const rota of ROTAS(ids)) { await ir(c.page, rota); const t = await lerTexto(c.page);
        porRota[rota] = { s: (t.match(/\(s\)/gi) || []).length, pendenci: (t.match(/pendênci/gi) || []).length, exemplosS: [...new Set(t.match(/[^\s(]*\(s\)[^\s.,;:]*/gi) || [])].slice(0, 6) }; }
      const soma = (k) => Object.values(porRota).reduce((s, x) => s + x[k], 0);
      out.texto[c.nome] = { total: { s: soma("s"), telasComS: Object.entries(porRota).filter(([, x]) => x.s).map(([r]) => r), pendenci: soma("pendenci"),
        telasComPendenci: Object.entries(porRota).filter(([, x]) => x.pendenci).map(([r]) => r) }, porRota };
      const ind = {};
      await ir(c.page, "hoje"); ind.hoje = await lerIndicadores(c.page, ".dash-metrics .today-card");
      await ir(c.page, "painel"); ind.painel = await lerIndicadores(c.page, ".kpi");
      await ir(c.page, "financeiro"); ind.financeiro = await lerIndicadores(c.page, ".kpi");
      ind.abas = await c.page.$$eval("#vista .tabs a", (l) => l.map((a) => a.textContent.trim()));
      await ir(c.page, `atendimento/${ids.parcial}`); ind.detalhe = await c.page.$$eval(".money-line > span", (l) => l.map((s) => s.textContent.trim()));
      await ir(c.page, `atendimento/${ids.falta}`); ind.detalheFalta = await c.page.$$eval(".money-line > span", (l) => l.map((s) => s.textContent.trim()));
      ind.cartaoFalta = await c.page.$$eval(".appt-pg", (l) => l.map((e) => e.textContent.replace(/\s+/g, " ").trim()));
      out.indicadores[c.nome] = ind;
      await ir(c.page, "financeiro?aba=pendencias"); await foto(c, path.join(dir, `${c.nome}-financeiro-a-receber-1280.jpg`), { clip: { x: 0, y: 0, width: 1280, height: 560 } });
    }
    out.resumo = Object.fromEntries(["antes", "depois"].map((n) => [n, { menuDiferenteDoTitulo: Object.fromEntries(Object.entries(out.menu).map(([p, v]) => [p, v[n].diferentes.length])),
      atalhos: out.atalhos[n].hoje.map(([r]) => r), s: out.texto[n].total.s, telasComS: out.texto[n].total.telasComS.length, pendenci: out.texto[n].total.telasComPendenci }]));
    gravar("rotulos.json", out); console.log(`rotulos: ${JSON.stringify(out.resumo)} (${seg()} s)`);
  }

  if (FASES.includes("caixa")) {
    const out = { descricao: "Botões e sobrancelhas: texto no código × texto que aparece e text-transform (390 px, tema claro)", telas: {} }, dir = capturas("caixa");
    await ambos((c) => c.page.setViewportSize({ width: 390, height: 844 })); await ambos((c) => tema(c.page, "claro"));
    const TELAS = ["hoje", "clientes", "painel", "financeiro", "atendimento/novo", "servico/novo", `atendimento/${ids.parcial}`, "dados"];
    for (const rota of TELAS) { out.telas[rota] = {};
      for (const c of [A, D]) { await ir(c.page, rota); out.telas[rota][c.nome] = await lerCaixa(c.page); await foto(c, path.join(dir, `${c.nome}-${slug(rota.replace(/\d+/g, "ID"))}-topo.jpg`));
        const rodape = c.page.locator("#vista .form-actions").first();
        if (await rodape.count()) { await rodape.scrollIntoViewIfNeeded(); await rodape.screenshot({ path: path.join(dir, `${c.nome}-${slug(rota.replace(/\d+/g, "ID"))}-rodape.jpg`), type: "jpeg", quality: 85 }); } } }
    const todos = (n) => Object.values(out.telas).flatMap((x) => x[n]);
    out.resumo = Object.fromEntries(["antes", "depois"].map((n) => [n, { botoesEmMaiusculas: todos(n).filter((x) => x.tipo === "botão" && x.textTransform === "uppercase").length,
      botoes: todos(n).filter((x) => x.tipo === "botão").length, sobrancelhasEmMaiusculas: todos(n).filter((x) => x.tipo === "sobrancelha" && (x.textTransform === "uppercase" || x.codigo === x.codigo.toUpperCase())).length,
      sobrancelhas: todos(n).filter((x) => x.tipo === "sobrancelha").length, sobrancelhasEscritasEmMaiusculasNoCodigo: todos(n).filter((x) => x.tipo === "sobrancelha" && /[a-zà-ú]/i.test(x.codigo) && x.codigo === x.codigo.toUpperCase()).length }]));
    gravar("caixa.json", out); console.log(`caixa: ${JSON.stringify(out.resumo)} (${seg()} s)`);
  }

  if (FASES.includes("telas")) {
    const out = { descricao: "Layout de 34 telas: rolagem horizontal e elementos fora da tela (uma faixa que rola na horizontal conta como um todo)", cenas: [] }, dir = capturas("telas");
    const FOTOS = ["hoje", "financeiro?aba=pendencias", "painel", `atendimento/${ids.parcial}`];
    for (const t of TEMAS) { await ambos((c) => tema(c.page, t));
      for (const [w, h] of [[320, 640], [390, 844], [768, 1024], [1280, 900]]) { await ambos((c) => c.page.setViewportSize({ width: w, height: h }));
        for (const rota of ROTAS(ids)) { const cena = { tema: t, largura: w, rota };
          for (const c of [A, D]) { await ir(c.page, rota); cena[c.nome] = await lerLayout(c.page);
            if (FOTOS.includes(rota)) await foto(c, path.join(dir, `${c.nome}-${t}-${w}-${slug(rota.replace(/\d+/g, "ID"))}.jpg`)); }
          out.cenas.push(cena); } } }
    out.resumo = Object.fromEntries(["antes", "depois"].map((n) => [n, { cenas: out.cenas.length, comRolagem: out.cenas.filter((x) => x[n].rolagem > 0).length,
      comElementoFora: out.cenas.filter((x) => x[n].fora.length).map((x) => `${x.tema} ${x.largura} ${x.rota}: ${x[n].fora.join("; ")}`),
      abaAReceberCortada: out.cenas.filter((x) => x.rota === "financeiro?aba=pendencias" && x[n].abaAtiva && !x[n].abaAtiva.inteira).map((x) => `${x.tema} ${x.largura}: ${x[n].abaAtiva.texto} ${x[n].abaAtiva.de}–${x[n].abaAtiva.ate}`) }]));
    gravar("telas.json", out); console.log(`telas: ${JSON.stringify(out.resumo)} (${seg()} s)`);
  }

  if (FASES.includes("dialogos")) {
    // por último: as ações abaixo só abrem o diálogo e desistem (Escape), menos "Concluir", que conclui o atendimento
    const out = { descricao: "Diálogos: título, texto, botões, destaque e foco inicial (390 px nos dois temas, 320 px no claro)", cenas: [] }, dir = capturas("dialogos");
    await ambos((c) => c.page.evaluate(async ([id, h]) => (await import("./js/data/financeiro.js")).registrarPagamento(id, "recebimento", 5000, "Pix", h), [ids.agendado, HOJE_B8]));
    const nova = await Promise.all([A, D].map((c) => c.page.evaluate(async () => (await import("./js/data/clientes.js")).salvar({ nome: "Cliente Avulsa B9", telefone: "(11) 90000-0909" }))));
    const ana = await D.page.evaluate(async () => (await (await import("./js/data/database.js")).ler("clientes")).find((c) => c.nome.startsWith("Ana Paula")).id);
    const DIALOGOS = [
      ["cancelar", "Cancelar atendimento (sem valor recebido)", "agenda", (p) => acaoDoCartao(p, `#lista-ag [data-status="${ids.confirmado}:Cancelado"]`)],
      ["cancelar-com-valor", "Cancelar atendimento (com R$ 50,00 recebido)", "agenda", (p) => acaoDoCartao(p, `#lista-ag [data-status="${ids.agendado}:Cancelado"]`)],
      ["foi-realizado", "Foi realizado (pendência de dia anterior)", "agenda", (p) => acaoDoCartao(p, `[data-pendencias] [data-status="${ids.pendAgendado}:Realizado"]`)],
      ["excluir-cliente", "Excluir cliente (sem atendimentos)", (i) => `cliente/${nova[i]}`, (p) => p.click("#excluir-cli")],
      ["excluir-cliente-com-atendimentos", "Excluir cliente (com atendimentos)", `cliente/${ana}`, (p) => p.click("#excluir-cli")],
      ["excluir-despesa", "Excluir despesa", "despesas", (p) => p.click("[data-del]")],
    ];
    for (const [t, w, h] of [["claro", 390, 844], ["escuro", 390, 844], ["claro", 320, 640]]) { await ambos((c) => tema(c.page, t)); await ambos((c) => c.page.setViewportSize({ width: w, height: h }));
      for (const [k, nome, rota, abrirDialogo] of DIALOGOS) { const cena = { tema: t, largura: w, dialogo: k, nome };
        for (const [i, c] of [A, D].entries()) { await ir(c.page, typeof rota === "function" ? rota(i) : rota); await abrirDialogo(c.page); await c.page.waitForSelector(".modal"); await c.page.waitForTimeout(120);
          cena[c.nome] = await lerDialogo(c.page); await foto(c, path.join(dir, `${c.nome}-${t}-${w}-${k}.jpg`));
          await c.page.keyboard.press("Escape"); await c.page.waitForFunction(() => !document.querySelector(".modal")); }
        out.cenas.push(cena); } }
    // observações depois de Concluir (conclui o atendimento: uma vez por cópia, 390 px, tema claro)
    await ambos((c) => tema(c.page, "claro")); await ambos((c) => c.page.setViewportSize({ width: 390, height: 844 }));
    const cena = { tema: "claro", largura: 390, dialogo: "observacoes", nome: "Observações depois de Concluir" };
    for (const c of [A, D]) { await ir(c.page, "hoje"); await acaoDoCartao(c.page, `#lista-hoje [data-status="${ids.andamento}:Realizado"]`); await c.page.waitForSelector(".modal #md-campo"); await c.page.waitForTimeout(120);
      cena[c.nome] = await lerDialogo(c.page); await foto(c, path.join(dir, `${c.nome}-claro-390-observacoes.jpg`)); await c.page.keyboard.press("Escape"); await c.page.waitForFunction(() => !document.querySelector(".modal"));
      cena[`${c.nome}Situacao`] = await c.page.evaluate(async (id) => (await import("./js/data/agenda.js")).obter(id).then((a) => a.status_atendimento), ids.andamento); }
    out.cenas.push(cena);
    out.resumo = Object.fromEntries(["antes", "depois"].map((n) => [n, Object.fromEntries(out.cenas.filter((x) => x.tema === "claro" && x.largura === 390).map((x) => [x.dialogo, `${x[n].titulo} | ${x[n].botoes.join(" / ")}${x[n].perigo ? " (perigo)" : ""}`]))]));
    out.cabemEm320 = Object.fromEntries(["antes", "depois"].map((n) => [n, out.cenas.filter((x) => x.largura === 320).every((x) => x[n].caixa.left >= 0 && x[n].caixa.right <= 320)]));
    gravar("dialogos.json", out); console.log(`dialogos: ${JSON.stringify(out.resumo)} (${seg()} s)`);
  }

  await nav.close(); for (const c of [A, D]) await c.srv.fechar(); limpar(dirAntes, dirDepois);
}
main().catch((e) => { console.error(e); process.exit(1); });
