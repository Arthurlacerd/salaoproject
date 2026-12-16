// Salão.gestão 11.16.0 — UX-15: evidências do cartão de Clientes (estados) e prova de que as demais telas não mudaram.
// Uso: node tools/visual/medir_ux15.mjs --rotulo antes|depois --saida <pasta> [--ref cad369b]
//   antes  = a referência git --ref (padrão: a main da 11.15.0); depois = a árvore de trabalho.
// Para cada largura (320, 390, 760, 761, 800 e 1280 px) e tema (claro, escuro) fotografa o 1º cartão/linha de Clientes em repouso, com o mouse sobre o telefone,
// pressionado e com o foco do teclado (mouse apenas onde há mouse; 800 px é tela de toque), e mede os estilos. Também fotografa 9 outras telas (página inteira, tema claro, rótulo de versão mascarado) em 390×844, 760×1000, 800×1280 e
// 1280×800 — montar_pranchas_ux15.py compara pixel a pixel antes × depois. Mesmo dia e relógio do B8 (tests/e2e/_dia_b8.js).
import path from "node:path";
import { mkdirSync, writeFileSync } from "node:fs";
import { servidor, navegador, abrir, configurarAdmin, versaoAtual, versaoGit, limpar } from "../../tests/e2e/_ambiente.js";
import { semearDiaB8, AGORA_B8 } from "../../tests/e2e/_dia_b8.js";

const arg = (n, d) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : d; };
const ROTULO = arg("--rotulo", "depois"), SAIDA = path.resolve(arg("--saida", "ux15-evidencias")), REF = arg("--ref", "cad369b"), CAP = path.join(SAIDA, "capturas", ROTULO);
mkdirSync(CAP, { recursive: true });
const VPS = [{ n: "320x640", w: 320, h: 640 }, { n: "390x844", w: 390, h: 844 }, { n: "760x1000", w: 760, h: 1000 }, { n: "761x1000", w: 761, h: 1000 }, { n: "800x1280", w: 800, h: 1280, toque: true }, { n: "1280x800", w: 1280, h: 800 }];
const OUTRAS = [["hoje", "hoje"], ["agenda", "agenda"], ["atendimentos", "atendimentos"], ["novo-agendamento", "atendimento/novo"], ["novo-cliente", "cliente/novo"], ["servicos", "servicos"], ["financeiro", "financeiro"], ["despesas", "despesas"], ["config", "config"]];
const dir = ROTULO === "antes" ? versaoGit(REF) : versaoAtual();
if (!dir) throw new Error(`referência ${REF} não encontrada`);
const srv = await servidor(dir), nav = await navegador(), medidas = {};
const LINK = "#vista tbody tr a[href^='#/cliente/']:not([href$='/novo'])", LINHA = "#vista tbody tr:first-child";

const medir = (page) => page.evaluate(() => {
  const tr = document.querySelector("#vista tbody tr"), c = getComputedStyle(tr), a = tr.querySelector("a[href^='#/cliente/']"), s = getComputedStyle(a), ag = tr.querySelector(".row-actions a"), r = ag.getBoundingClientRect();
  return { modo: c.display, transform: c.transform, sombra: c.boxShadow, fundo: c.backgroundColor, cursor: c.cursor, nomeSublinhado: s.textDecorationLine, nomeCor: s.color, anel: `${c.outlineStyle} ${c.outlineWidth} offset ${c.outlineOffset}`, agendarAlvo: [Math.round(r.width), Math.round(r.height)], agendarAria: ag.getAttribute("aria-label") };
});
/** Os rótulos de versão (rodapé «versão 11.15.0 / 11.16.0» e o campo Versão de Configurações) mudam a cada versão por definição; é mascarado para a comparação de pixels medir só o que importa. */
const mascararVersao = (page) => page.evaluate(() => { const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); for (let n = w.nextNode(); n; n = w.nextNode()) n.textContent = n.textContent.replace(/versão\s+\d+\.\d+\.\d+/g, "versão X.Y.Z").replace(/\b11\.1[56]\.0\b/g, "X.Y.Z"); });
const ir = async (page, rota) => { await page.evaluate((r) => { location.hash = "#/" + r; }, rota); await page.waitForTimeout(700); await page.addStyleTag({ content: "caret-color:transparent!important;scroll-behavior:auto!important" }); };

for (const vp of VPS) for (const tema of ["claro", "escuro"]) {
  const ctx = await nav.newContext({ viewport: { width: vp.w, height: vp.h }, timezoneId: "America/Sao_Paulo", locale: "pt-BR", hasTouch: !!vp.toque });
  const page = await ctx.newPage(); await page.clock.setFixedTime(new Date(AGORA_B8)); await abrir(page, srv.url); await configurarAdmin(page); await semearDiaB8(page);
  await page.evaluate(async (t) => { const D = await import("./js/data/database.js"); await D.definirConfig("tema", t); }, tema);
  const chave = `${vp.n}-${tema}`, m = (medidas[chave] = {});
  const foto = async (estado) => { const tr = page.locator(LINHA); await tr.scrollIntoViewIfNeeded(); await page.waitForTimeout(120); const b = await tr.boundingBox(), y = Math.max(0, b.y - 14);
    await page.screenshot({ path: path.join(CAP, `clientes-${chave}-${estado}.png`), clip: { x: 0, y, width: vp.w, height: Math.min(b.height + 34, vp.h - y) } }); };
  await ir(page, "clientes"); await page.waitForSelector(LINHA); await page.mouse.move(0, 0); await page.waitForTimeout(350);
  m.repouso = await medir(page); await foto("repouso");
  if (!vp.toque) {
    const b = await page.locator(LINHA).boundingBox(), tel = await page.locator(`${LINHA} td[data-label="Telefone"]`).boundingBox();
    await page.mouse.move(tel.x + tel.width / 2, tel.y + tel.height / 2); await page.waitForTimeout(400); m.hover = await medir(page); await foto("hover");
    await page.mouse.down(); await page.waitForTimeout(300); m.pressionado = await medir(page); await foto("pressionado"); await page.mouse.up(); await page.waitForTimeout(150);
    await ir(page, "clientes"); await page.waitForSelector(LINHA); await page.mouse.move(0, 0); await page.waitForTimeout(300); void b;
  }
  await page.focus(`${LINHA} a[href^='#/cliente/']`); await page.keyboard.press("Shift+Tab"); await page.keyboard.press("Tab"); await page.waitForTimeout(250);
  m.foco = await medir(page); await foto("foco");
  await page.mouse.move(0, 0); await ctx.close();
}
// demais telas (claro): 390×844 (toque) e 1280×800
for (const [w, h, toque] of [[390, 844, true], [760, 1000, false], [800, 1280, true], [1280, 800, false]]) {
  const ctx = await nav.newContext({ viewport: { width: w, height: h }, timezoneId: "America/Sao_Paulo", locale: "pt-BR", hasTouch: toque });
  const page = await ctx.newPage(); await page.clock.setFixedTime(new Date(AGORA_B8)); await abrir(page, srv.url); await configurarAdmin(page); await semearDiaB8(page);
  for (const [nome, rota] of OUTRAS) { await ir(page, rota); await page.mouse.move(0, 0); await page.waitForTimeout(500); await mascararVersao(page); await page.screenshot({ path: path.join(CAP, `outra-${w}x${h}-${nome}.png`), fullPage: true }); }
  await ctx.close();
}
writeFileSync(path.join(SAIDA, `medidas-${ROTULO}.json`), JSON.stringify(medidas, null, 2));
await nav.close(); await srv.fechar(); limpar(dir);
console.log("ok", ROTULO, Object.keys(medidas).length, "combinações");
