// Salão.gestão 11.17.0 — UX-16.1: evidências antes (main 056191a, 11.16.0) × depois (árvore de trabalho) da troca de serviço e do pagamento inicial.
// Uso: node tools/visual/evidencia_ux16_1.mjs docs/evidencias/11.17.0-ux16-1   (390×844 e 1280×900; mesmo dia e relógio do B8)
import path from "node:path";
import { mkdirSync, writeFileSync } from "node:fs";
const R = new URL("../../tests/e2e/", import.meta.url).href;
const { servidor, navegador, abrir, configurarAdmin, versaoAtual, versaoGit, limpar } = await import(R + "_ambiente.js");
const { semearDiaB8, AGORA_B8 } = await import(R + "_dia_b8.js");
const SAIDA = path.resolve(process.argv[2] || "ux16_1_evidencias"); mkdirSync(path.join(SAIDA, "capturas"), { recursive: true });
const DIA = "2026-12-14", res = {};
const nav = await navegador();
for (const rot of ["antes", "depois"]) {
  const dir = rot === "antes" ? versaoGit("056191a") : versaoAtual(), srv = await servidor(dir); res[rot] = {};
  for (const vp of [{ n: "390x844", w: 390, h: 844 }, { n: "1280x900", w: 1280, h: 900 }]) {
    const ctx = await nav.newContext({ viewport: { width: vp.w, height: vp.h }, timezoneId: "America/Sao_Paulo", locale: "pt-BR" }), page = await ctx.newPage();
    await page.clock.setFixedTime(new Date(AGORA_B8)); await abrir(page, srv.url); await configurarAdmin(page); const ids = await semearDiaB8(page);
    const ir = async (r, sel) => { await page.evaluate(() => { location.hash = "#/neutra"; }); await page.waitForSelector("#vista .empty-state"); await page.evaluate((r) => { location.hash = r; }, r); await page.waitForSelector(sel);
      await page.addStyleTag({ content: "*{caret-color:transparent!important;scroll-behavior:auto!important;animation:none!important;transition:none!important}" }); await page.evaluate(() => { document.getElementById("alertas").innerHTML = ""; }); };
    const serv = async (s) => { await page.fill("#servico", s); await page.press("#servico", "Tab"); };
    const novo = async (hora) => { await ir("#/atendimento/novo", "#f-at #servico"); const c = await page.$eval('#cliente-existente option[value]:not([value=""])', (o) => o.value); await page.selectOption("#cliente-existente", c); await page.fill("#data", DIA); await page.fill("#inicio", hora); };
    const estado = () => page.evaluate(() => ({ valor: document.querySelector("#valor").value, recebido: document.querySelector("#valor-rec")?.value ?? null, situacao: document.querySelector("#stpg")?.value ?? null, aviso: (() => { const a = document.querySelector("#aviso-preco"); return a && !a.hidden ? a.textContent : null; })() }));
    const foto = async (nome) => { const f = await page.$("#f-at, #f-enc"); await f.evaluate((e) => e.scrollIntoView({ block: "start", behavior: "instant" })); await f.screenshot({ path: path.join(SAIDA, "capturas", `${rot}-${vp.n}-${nome}.png`) }); };
    const salvar = async (hora) => { await page.click('#f-at [type="submit"]'); await Promise.race([page.waitForFunction(() => location.hash.startsWith("#/agenda"), null, { timeout: 8000 }), page.waitForSelector("#alertas .alert.erro", { timeout: 8000 })]).catch(() => {});
      await page.waitForTimeout(300); const erro = await page.$$eval("#alertas .alert.erro", (l) => l.map((e) => e.textContent).join(" "));
      const g = await page.evaluate(async ([d, h]) => { const D = await import("./js/data/database.js"), a = (await D.ler("atendimentos")).find((x) => x.data === d && x.horario_agendado === h); return a ? { valor: a.valor_centavos, recebido: a.valor_recebido_centavos, situacao: a.status_pagamento, servico: a.servico } : null; }, [DIA, hora]);
      return { erro: erro || null, gravado: g }; };
    const r = {};
    await novo("09:00"); await serv("Corte feminino"); await serv("Escova modelada"); r.S1_herdado_A_B = await estado(); await foto("S1-herdado");
    await novo("09:30"); await serv("Corte feminino"); await page.fill("#valor", "250,00"); await serv("Escova modelada"); r.S2_manual = await estado(); await foto("S2-manual");
    await novo("10:00"); await serv("Mechas com tratamento"); await page.selectOption("#forma", "Pix"); await page.selectOption("#stpg", "Pago"); await page.fill("#valor", "1.500"); r.S3_pago_tela = await estado(); await foto("S3-pago"); r.S3_pago_salvo = await salvar("10:00");
    await novo("12:00"); await serv("Corte feminino"); await page.selectOption("#forma", "Pix"); await page.selectOption("#stpg", "Parcial"); await page.fill("#valor-rec", "300,00"); r.S4_parcial_tela = await estado(); await foto("S4-parcial"); r.S4_parcial_salvo = await salvar("12:00");
    await ir(`#/atendimento/${ids.agendado}/editar`, "#f-at #servico"); await serv("Corte feminino"); r.S5_edicao = await estado(); await foto("S5-edicao");
    await ir("#/atendimento/encaixe", "#f-enc #servico"); await serv("Corte feminino"); await serv("Escova modelada"); r.S6_encaixe_herdado = await estado(); await page.fill("#valor", "95,00"); await serv("Corte feminino"); r.S6_encaixe_manual = await estado(); await foto("S6-encaixe");
    res[rot][vp.n] = r; await ctx.close();
  }
  await srv.fechar(); limpar(dir);
}
await nav.close(); writeFileSync(path.join(SAIDA, "cenarios.json"), JSON.stringify(res, null, 2)); console.log(JSON.stringify(res["antes"]["1280x900"], null, 1), "\n----\n", JSON.stringify(res["depois"]["1280x900"], null, 1));
