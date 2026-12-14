#!/usr/bin/env node
// Salão.gestão — medições e comparação visual do B10 (11.14.0): elevação e poluição visual, piloto na tela Hoje
// (G1, G4 e AC2 no que é local; G2, G13 e CF1 ficam para a etapa seguinte).
//
// Abre DUAS cópias do app no Chromium, com os mesmos dados (tests/e2e/_dia_b8.js: um atendimento em cada situação, duas
// pendências de dias anteriores e uma despesa), o mesmo relógio (10/12/2026 10:40, America/São_Paulo) e prefers-reduced-motion:
//   "antes"  = a referência --antes (main da 11.13.1);
//   "depois" = a mesma referência com as pastas css/ e js/ da árvore de trabalho (menos js/versao.js), integridade refeita
//              pelo build oficial — isola o efeito do B10, sem o ruído do número da versão.
// Fases (cada uma grava um JSON em <saida>/medidas/):
//   hoje   320, 390, 768 e 1280 px, tema claro e escuro: sombras md/lg (na primeira tela e na página), sombras por papel
//          (campos, selos, rótulos, tiles, contêineres, atalhos, ações), textos abaixo de 12 px, rolagem horizontal, o botão
//          flutuante × barra inferior, o texto e os controles (iguais antes e depois); capturas da primeira tela e da página.
//   telas  as 34 telas (Hoje e as demais), os dois temas, os quatro tamanhos: "impressão digital" de estilo de TODOS os
//          elementos (sombra, contorno, tamanho da fonte, cores, transformação, exibição) comparada antes × depois. Em
//          toda tela que não é a Hoje, a diferença tem de ser ZERO (o piloto vale só onde o <body> tem a classe tela-hoje, posta pelo roteador); a ferramenta também registra a classe do <body> depois de desenhar cada tela.
// Capturas em <saida>/capturas/ (fora do repositório); pranchas: python3 tools/visual/montar_pranchas_b10.py.
// Uso: node tools/visual/medir_b10.mjs [--antes <ref>] [--saida <pasta>] [--so hoje,telas]
import path from "node:path";
import { mkdirSync, writeFileSync, rmSync, cpSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { pathToFileURL } from "node:url";
import { servidor, navegador, abrir, configurarAdmin, versaoGit, limpar, RAIZ } from "../../tests/e2e/_ambiente.js";
import { semearDiaB8, AGORA_B8 } from "../../tests/e2e/_dia_b8.js";

const arg = (n, d) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : d; };
const REF = arg("--antes", "5f9638a");
const SAIDA = path.resolve(RAIZ, arg("--saida", "docs/evidencias/11.14.0-b10"));
const FASES = arg("--so", "hoje,telas").split(",");
const TEMAS = ["claro", "escuro"], VP = { 320: 700, 390: 844, 768: 1024, 1280: 900 };
const SEM_ANIMACAO = "*,*::before,*::after{transition:none!important;animation:none!important;caret-color:transparent!important}";
const slug = (r) => r.replace(/[?=/&]/g, "-");
const ROTAS = (ids) => ["hoje", "agenda", "agenda?modo=semana", "agenda?modo=lista", "atendimentos", "atendimento/novo", "atendimento/encaixe", `atendimento/${ids.agendado}/editar`,
  `atendimento/${ids.encaixe}/encaixe`, `atendimento/${ids.parcial}`, `atendimento/${ids.cancelado}`, `atendimento/${ids.falta}`, `atendimento/${ids.parcial}/pagamento`, "clientes", "cliente/novo",
  "servicos", "servico/novo", "painel", "financeiro", "financeiro?aba=recebimentos", "financeiro?aba=pendencias", "despesas", "dados", "desfazer", "privacidade", "usuarios", "config",
  "minha-senha", "auditoria", "instalar", "integridade", "diagnostico", "manutencao", "sobre"];

async function preparar(nav, dir, nome) {
  const srv = await servidor(dir), ctx = await nav.newContext({ viewport: { width: 1280, height: 900 }, timezoneId: "America/Sao_Paulo", locale: "pt-BR", reducedMotion: "reduce", deviceScaleFactor: 2 });
  const page = await ctx.newPage(); await page.clock.setFixedTime(new Date(AGORA_B8));
  await abrir(page, srv.url); await configurarAdmin(page); const ids = await semearDiaB8(page);
  return { nome, srv, ctx, page, ids };
}
const tema = (page, t) => page.evaluate(async (v) => { const D = await import("./js/data/database.js"); await D.definirConfig("tema", v); }, t);
async function ir(page, rota) {
  await page.evaluate(() => { location.hash = "#/neutra-b10"; }); await page.waitForSelector("#vista .empty-state", { timeout: 15000 });
  await page.evaluate(() => document.querySelectorAll("#vista > *").forEach((e) => e.setAttribute("data-anterior", "")));
  await page.evaluate((h) => { location.hash = h; }, "#/" + rota); await page.waitForSelector("#vista > *:not(.skeleton):not([data-anterior])", { timeout: 15000 });
  await page.addStyleTag({ content: SEM_ANIMACAO }); await page.mouse.move(0, 0); await page.waitForTimeout(150);
  // formulários de atendimento: o aviso de conflito (#conflito) é calculado depois, com atraso (debounce) — espera assentar, igual nas duas cópias, para não medir no meio da troca
  if (await page.$("#conflito")) await page.waitForTimeout(900);
}

// ------------------------------------------------------------------------------------------------- leituras na página
/** Sombras (md/lg e por papel), textos pequenos, rolagem, botão flutuante, texto e controles da tela aberta. */
const lerHoje = (page, vh) => page.evaluate((vh) => {
  const vis = (e) => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); return r.width > 0 && r.height > 0 && s.visibility !== "hidden" && s.display !== "none"; };
  const cls = (e) => e.tagName.toLowerCase() + (typeof e.className === "string" && e.className.trim() ? "." + e.className.trim().split(/\s+/).slice(0, 2).join(".") : "");
  // maior deslocamento (x/y) entre TODAS as sombras da lista (separadas por vírgulas fora de parênteses); o anel de foco (0 0 0 Npx) tem deslocamento 0
  const desloc = (b) => { if (!b || b === "none") return 0; const partes = []; let d = 0, a = ""; for (const ch of b) { if (ch === "(") d++; if (ch === ")") d--; if (ch === "," && d === 0) { partes.push(a); a = ""; } else a += ch; } partes.push(a);
    return Math.max(0, ...partes.map((t) => { const n = [...t.matchAll(/(-?[\d.]+)px/g)].map((m) => +m[1]); return n.length >= 2 ? Math.max(Math.abs(n[0]), Math.abs(n[1])) : 0; })); };
  const md = [], pequenos = {}; let comSombraNaTela = 0, comSombraNaPagina = 0;
  for (const e of document.querySelectorAll("body *")) {
    if (!vis(e)) continue; const s = getComputedStyle(e), r = e.getBoundingClientRect(), naTela = r.bottom > 0 && r.top < vh;
    if (s.boxShadow !== "none" && desloc(s.boxShadow) > 0) { comSombraNaPagina++; if (naTela) comSombraNaTela++; if (desloc(s.boxShadow) >= 4) md.push({ el: cls(e), deslocamento: desloc(s.boxShadow), naTela }); }
    const f = parseFloat(s.fontSize); if (f > 0 && f < 12 && [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) pequenos[cls(e) + " " + f] = (pequenos[cls(e) + " " + f] || 0) + 1;
  }
  // TODAS as ocorrências visíveis de cada papel: { n, valores: [deslocamentos únicos, ordenados] } (antes media só a primeira)
  const papel = (q) => { const t = [...document.querySelectorAll(q)].filter(vis); return t.length ? { n: t.length, valores: [...new Set(t.map((e) => desloc(getComputedStyle(e).boxShadow)))].sort((a, b) => a - b) } : null; };
  const papeis = Object.fromEntries([".dash-hero", ".qa", ".dash-main > .panel:not(.next-card)", ".today-card", ".dash-side > .panel", ".mini-stats > div", ".ico-tile", ".eyebrow", ".badge", ".appt", ".act-btn:not(.act-primary)",
    ".brand-mark", ".net-pill", ".profile-chip", ".appbar .icon-button", ".global-search input", ".bottom-nav", ".next-card", ".next-card .act-primary", ".appt .act-primary", ".fab", ".header-new"].map((q) => [q, papel(q)]));
  const fab = document.querySelector(".fab"), nav = document.querySelector(".bottom-nav");
  const fabToca = fab && vis(fab) && nav && vis(nav) ? (() => { const a = fab.getBoundingClientRect(), b = nav.getBoundingClientRect(); return !(a.bottom <= b.top || a.top >= b.bottom || a.right <= b.left || a.left >= b.right); })() : null;
  const ind = [...document.querySelectorAll(".dash-metrics .today-card")].map((c) => getComputedStyle(c).backgroundColor);
  return { md, comSombraNaTela, comSombraNaPagina, pequenos, rolagem: document.documentElement.scrollWidth - innerWidth, papeis, fabToca, fundosDosIndicadores: ind,
    texto: document.querySelector("#vista").innerText.replace(/\s+/g, " ").trim(), controles: document.querySelectorAll("#vista a, #vista button, #vista input, #vista select").length,
    marca: document.body.classList.contains("tela-hoje") };
}, vh);
/** "Impressão digital" de estilo: uma entrada por elemento do <body>, com IDENTIDADE ESTRUTURAL (caminho: tag, id, classes e posição entre irmãos equivalentes) e os estilos calculados.
 *  A classe de escopo `tela-hoje` do próprio <body> não entra na identidade (ela é verificada à parte, em `corpo`); qualquer outra diferença de estrutura é falha. */
export const PROPS = [
  // as 15 propriedades da primeira versão (nenhuma foi retirada)
  "boxShadow", "borderTopWidth", "borderRightWidth", "borderBottomWidth", "borderLeftWidth", "borderTopColor", "fontSize", "fontWeight", "color", "backgroundColor", "transform", "display", "textTransform", "opacity", "outlineStyle",
  // ampliação: bordas (cores e estilos de todos os lados, raios), contorno, decoração do texto, filtros, tipografia e caixa
  "borderRightColor", "borderBottomColor", "borderLeftColor", "borderTopStyle", "borderRightStyle", "borderBottomStyle", "borderLeftStyle",
  "borderTopLeftRadius", "borderTopRightRadius", "borderBottomRightRadius", "borderBottomLeftRadius",
  "outlineWidth", "outlineColor", "outlineOffset",
  "textDecorationLine", "textDecorationColor", "textDecorationStyle", "textDecorationThickness", "textUnderlineOffset",
  "filter", "backdropFilter", "mixBlendMode",
  "fontFamily", "fontStyle", "lineHeight", "letterSpacing", "textAlign", "whiteSpace", "textOverflow", "wordSpacing",
  "backgroundImage", "visibility", "position", "overflowX", "overflowY", "zIndex", "cursor",
  "width", "height", "paddingTop", "paddingRight", "paddingBottom", "paddingLeft", "marginTop", "marginRight", "marginBottom", "marginLeft", "gap",
];
const impressao = (page) => page.evaluate((PROPS) => {
  const lin = [], sig = (e) => { const cl = typeof e.className === "string" ? e.className.trim().split(/\s+/).filter((c) => c && !(e === document.body && c === "tela-hoje")) : []; return e.tagName.toLowerCase() + (e.id ? "#" + e.id : "") + (cl.length ? "." + cl.join(".") : ""); };
  const visita = (e, caminho) => { const s = getComputedStyle(e); lin.push({ c: caminho, v: PROPS.map((p) => s[p]) });
    const cont = new Map(); for (const f of e.children) { const g = sig(f), n = cont.get(g) || 0; cont.set(g, n + 1); visita(f, `${caminho} > ${g}[${n}]`); } };
  visita(document.body, sig(document.body) + "[0]");
  return { P: PROPS, lin, corpo: document.body.className, rolagem: document.documentElement.scrollWidth - innerWidth };
}, PROPS);
/** Compara duas impressões PELA IDENTIDADE ESTRUTURAL, nunca só pela posição: elementos que existem só de um lado (ou em outro lugar da árvore) são falha estrutural e NÃO têm o estilo comparado
 *  com o de outro elemento; os elementos comuns têm todas as propriedades comparadas. `mudou` = diferenças de estilo; `estrutural` = elementos só de um lado. */
export function comparar(a, b) {
  const mb = new Map(b.lin.map((y) => [y.c, y])), ma = new Map(a.lin.map((x) => [x.c, x]));
  const soAntes = a.lin.filter((x) => !mb.has(x.c)).map((x) => x.c), soDepois = b.lin.filter((y) => !ma.has(y.c)).map((y) => y.c);
  // mesma identidade em ordem diferente (irmãos trocados de lugar) também é diferença estrutural
  const oa = a.lin.filter((x) => mb.has(x.c)).map((x) => x.c), ob = b.lin.filter((y) => ma.has(y.c)).map((y) => y.c), reordenados = oa.filter((c, i) => c !== ob[i]).length;
  const exemplos = [], porProp = {}; let mudou = 0;
  for (const x of a.lin) { const y = mb.get(x.c); if (!y) continue; a.P.forEach((p, j) => { if (x.v[j] !== y.v[j]) { mudou++; porProp[p] = (porProp[p] || 0) + 1; if (exemplos.length < 6) exemplos.push(`${x.c.split(" > ").slice(-2).join(" > ")} ${p}: ${x.v[j]} → ${y.v[j]}`); } }); }
  const estrutural = soAntes.length + soDepois.length + reordenados, motivo = estrutural ? `estrutura diferente: ${soAntes.length} só antes, ${soDepois.length} só depois, ${reordenados} fora de ordem` : undefined;
  return { mudou, estrutural, soAntes: soAntes.slice(0, 4), soDepois: soDepois.slice(0, 4), porProp, exemplos, rolagem: [a.rolagem, b.rolagem], motivo, elementos: [a.lin.length, b.lin.length] };
}

async function main() {
  const dirAntes = versaoGit(REF); if (!dirAntes) throw new Error("referência não encontrada: " + REF);
  const dirDepois = versaoGit(REF);
  for (const d of ["css", "js"]) rmSync(path.join(dirDepois, d), { recursive: true, force: true });
  cpSync(path.join(RAIZ, "css"), path.join(dirDepois, "css"), { recursive: true });
  cpSync(path.join(RAIZ, "js"), path.join(dirDepois, "js"), { recursive: true, filter: (f) => !f.endsWith(path.join("js", "versao.js")) });
  cpSync(path.join(dirAntes, "js/versao.js"), path.join(dirDepois, "js/versao.js"));
  execFileSync("python3", [path.join(RAIZ, "tools/construir_pwa.py"), "--raiz", dirDepois, "--quieto"], { stdio: "inherit" });
  mkdirSync(path.join(SAIDA, "medidas"), { recursive: true }); mkdirSync(path.join(SAIDA, "capturas"), { recursive: true });
  const nav = await navegador(), A = await preparar(nav, dirAntes, "antes"), D = await preparar(nav, dirDepois, "depois");
  const grava = (nome, dados) => writeFileSync(path.join(SAIDA, "medidas", nome + ".json"), JSON.stringify(dados, null, 1));
  try {
    if (FASES.includes("hoje")) {
      const saida = {};
      for (const t of TEMAS) for (const w of Object.keys(VP)) { const r = {};
        for (const X of [A, D]) { await tema(X.page, t); await X.page.setViewportSize({ width: +w, height: VP[w] }); await ir(X.page, "hoje");
          r[X.nome] = await lerHoje(X.page, VP[w]);
          await X.page.screenshot({ path: path.join(SAIDA, "capturas", `hoje-${X.nome}-${t}-${w}-completa.png`), fullPage: true });
          await X.page.evaluate(() => scrollTo(0, 0)); await X.page.screenshot({ path: path.join(SAIDA, "capturas", `hoje-${X.nome}-${t}-${w}-1atela.png`) }); }
        r.igual = { texto: r.antes.texto === r.depois.texto, controles: r.antes.controles === r.depois.controles }; saida[`${t}-${w}`] = r;
        console.log(`hoje ${t} ${w}: md antes ${r.antes.md.length} → depois ${r.depois.md.length} (${r.depois.md.map((x) => x.el).join(",")}); sombras na 1ª tela ${r.antes.comSombraNaTela} → ${r.depois.comSombraNaTela}; <12px ${Object.keys(r.antes.pequenos).length} → ${Object.keys(r.depois.pequenos).length}; rolagem ${r.depois.rolagem}; texto/controles iguais ${r.igual.texto}/${r.igual.controles}`); }
      grava("hoje", saida);
    }
    if (FASES.includes("telas")) {
      const rotas = ROTAS(A.ids), saida = {}; let falhas = 0;
      for (const t of TEMAS) for (const w of Object.keys(VP)) { await Promise.all([A, D].map(async (X) => { await tema(X.page, t); await X.page.setViewportSize({ width: +w, height: VP[w] }); }));
        for (const [ri, r] of rotas.entries()) { const f = {};
          for (const X of [A, D]) { await ir(X.page, ROTAS(X.ids)[ri]); f[X.nome] = await impressao(X.page); if (r === "hoje" && w === "1280" || r === "painel" && w === "390") await X.page.screenshot({ path: path.join(SAIDA, "capturas", `tela-${X.nome}-${slug(r)}-${t}-${w}.png`) }); }
          const c = comparar(f.antes, f.depois), ehHoje = r === "hoje"; saida[`${t}|${w}|${r}`] = { ehHoje, corpoAntes: f.antes.corpo, corpoDepois: f.depois.corpo, elementos: c.elementos, estrutural: c.estrutural, soAntes: c.soAntes, soDepois: c.soDepois, mudou: c.mudou, porProp: c.porProp, exemplos: c.exemplos, rolagem: c.rolagem, motivo: c.motivo };
          if (f.antes.corpo !== "" || f.depois.corpo !== (ehHoje ? "tela-hoje" : "")) { falhas++; console.log(`CLASSE DO CORPO INESPERADA — ${t} ${w} ${r}: antes "${f.antes.corpo}", depois "${f.depois.corpo}"`); }
          if (!ehHoje && (c.mudou !== 0 || c.estrutural !== 0)) { falhas++; console.log(`DIFERENÇA FORA DA HOJE — ${t} ${w} ${r}: estilo ${c.mudou}, estrutura ${c.estrutural} ${c.motivo || ""} ${[...c.soAntes, ...c.soDepois].join(" | ")} ${c.exemplos.join(" | ")}`); }
          if (ehHoje && c.estrutural !== 0) { falhas++; console.log(`ESTRUTURA DIFERENTE NA HOJE — ${t} ${w}: ${c.motivo} ${[...c.soAntes, ...c.soDepois].join(" | ")}`); } }
        console.log(`telas ${t} ${w}: ${rotas.length} telas comparadas`); }
      const fora = Object.entries(saida).filter(([k, v]) => !v.ehHoje), hoje = Object.entries(saida).filter(([k, v]) => v.ehHoje);
      saida._resumo = { telasForaDaHoje: fora.length, comDiferenca: fora.filter(([, v]) => v.mudou !== 0 || v.estrutural !== 0).length, elementosAlteradosForaDaHoje: fora.reduce((s, [, v]) => s + Math.max(0, v.mudou), 0), diferencasEstruturaForaDaHoje: fora.filter(([, v]) => v.estrutural !== 0).length, estruturaDiferenteNaHoje: hoje.filter(([, v]) => v.estrutural !== 0).length, propriedadesComparadas: PROPS.length, elementosMedidos: fora.reduce((s, [, v]) => s + v.elementos[0], 0),
        classeResidualForaDaHoje: fora.filter(([, v]) => v.corpoDepois !== "").length, hojeComClasse: hoje.filter(([, v]) => v.corpoDepois === "tela-hoje").length, hojeComDiferenca: hoje.filter(([, v]) => v.mudou !== 0).length, hojeTotal: hoje.length };
      grava("telas", saida); console.log("resumo:", JSON.stringify(saida._resumo)); if (falhas) process.exitCode = 1;
    }
  } finally { await nav.close(); await A.srv.fechar(); await D.srv.fechar(); limpar(dirAntes, dirDepois); }
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) main().catch((e) => { console.error(e); process.exit(1); }); // importável (comparar) sem rodar a medição
