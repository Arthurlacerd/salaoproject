// 11.5 (C3) em Chromium, em 1280, 768 e 390 px: só com o teclado chega-se ao conteúdo (#vista) em até 30 Tabs; a busca
// não abre a paleta só por receber foco; "Pular para o conteúdo" leva o foco ao conteúdo sem mudar a rota; Ctrl+K e
// Escape continuam funcionando; o foco nunca fica perdido no BODY.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { semNavegador, versaoAtual, servidor, navegador, abrir, configurarAdmin, semear, limpar } from "./_ambiente.js";

let dir, srv, nav;
before(async () => { if (semNavegador) return; dir = versaoAtual(); srv = await servidor(dir); nav = await navegador(); });
after(async () => { if (semNavegador) return; await nav.close(); await srv.fechar(); limpar(dir); });
const T = (nome, fn) => test(nome, { skip: semNavegador }, fn);

const foco = (p) => p.evaluate(() => { const a = document.activeElement; return { tag: a ? a.tagName : null, id: a?.id || "", naVista: !!a?.closest?.("#vista") || a?.id === "vista", naPaleta: !!a?.closest?.("#paleta"), paletaAberta: !document.querySelector("#paleta")?.hidden, hash: location.hash }; });
async function prepararTela(largura) {
  const ctx = await nav.newContext({ viewport: { width: largura, height: 900 }, timezoneId: "America/Sao_Paulo", locale: "pt-BR" }), p = await ctx.newPage();
  await abrir(p, srv.url); await configurarAdmin(p); await semear(p);
  await p.evaluate(() => { location.hash = "#/clientes"; }); await p.waitForSelector("#vista h1");
  return { ctx, p };
}
/** Começa do topo da página (como quem acabou de abrir), sem nenhum elemento focado. */
const doTopo = (p) => p.evaluate(() => { document.activeElement?.blur(); window.scrollTo(0, 0); });

for (const largura of [1280, 768, 390]) {
  T(`C3 ${largura}px: #vista em até 30 Tabs, a paleta não abre por foco e o foco nunca fica no BODY`, async () => {
    const { ctx, p } = await prepararTela(largura);
    await doTopo(p); let chegou = 0;
    for (let i = 1; i <= 30; i++) {
      await p.keyboard.press("Tab"); const f = await foco(p);
      assert.notEqual(f.tag, "BODY", `Tab ${i}: foco perdido no BODY`);
      assert.equal(f.paletaAberta, false, `Tab ${i}: a paleta abriu só porque algo recebeu foco (${f.id})`);
      if (f.naVista) { chegou = i; break; }
    }
    assert.ok(chegou > 0, "o conteúdo (#vista) foi alcançado em até 30 Tabs"); assert.equal(await p.evaluate(() => location.hash), "#/clientes");
    await ctx.close();
  });

  T(`C3 ${largura}px: "Pular para o conteúdo" leva o foco ao conteúdo, sem mudar a rota`, async () => {
    const { ctx, p } = await prepararTela(largura);
    await doTopo(p); await p.keyboard.press("Tab");
    assert.equal(await p.evaluate(() => document.activeElement.className), "skip-link", "o primeiro Tab é o atalho");
    await p.keyboard.press("Enter"); const f = await foco(p);
    assert.equal(f.naVista, true, `foco no conteúdo (está em ${f.tag}#${f.id})`); assert.equal(f.hash, "#/clientes", "a rota não mudou");
    // tela sem nenhum focável no conteúdo: a própria #vista recebe o foco
    await p.evaluate(() => { document.getElementById("vista").innerHTML = "<p>texto</p>"; document.activeElement.blur(); });
    await p.focus(".skip-link"); await p.keyboard.press("Enter");
    assert.deepEqual(await p.evaluate(() => [document.activeElement.id, document.getElementById("vista").getAttribute("tabindex")]), ["vista", "-1"]);
    await ctx.close();
  });

  T(`C3 ${largura}px: Ctrl+K abre a paleta; Escape e Ctrl+K fecham e o foco volta (busca ou conteúdo), nunca o BODY`, async () => {
    const { ctx, p } = await prepararTela(largura);
    const buscaVisivel = await p.evaluate(() => document.getElementById("busca-global").getClientRects().length > 0);
    for (const fechar of ["Escape", "Control+k"]) {
      await doTopo(p); await p.keyboard.press("Control+k"); let f = await foco(p);
      assert.equal(f.paletaAberta, true, "Ctrl+K abre"); assert.equal(f.id, "paleta-entrada");
      await p.keyboard.press(fechar); f = await foco(p);
      assert.equal(f.paletaAberta, false, `${fechar} fecha`); assert.notEqual(f.tag, "BODY", `${fechar}: foco perdido`);
      if (buscaVisivel) assert.equal(f.id, "busca-global", `${fechar}: foco volta para a busca`); else assert.equal(f.naVista, true, `${fechar}: sem busca visível, foco vai ao conteúdo`);
      assert.equal(f.paletaAberta, false, "voltar o foco para a busca não reabre a paleta");
    }
    await ctx.close();
  });
}

T("C3 1280px: a busca abre a paleta por clique, Enter e digitação; Enter na paleta executa e navega", async () => {
  const { ctx, p } = await prepararTela(1280);
  await p.click("#busca-global"); assert.equal((await foco(p)).paletaAberta, true, "clique abre"); await p.keyboard.press("Escape");
  await p.focus("#busca-global"); assert.equal((await foco(p)).paletaAberta, false, "foco sozinho não abre");
  await p.keyboard.type("Ma"); let f = await foco(p);
  assert.equal(f.paletaAberta, true, "digitar abre"); assert.equal(f.id, "paleta-entrada"); assert.equal(await p.inputValue("#paleta-entrada"), "Ma", "o que foi digitado vai para a paleta");
  await p.keyboard.press("Escape"); await p.fill("#busca-global", "Maria"); await p.keyboard.press("Escape").catch(() => {});
  await p.evaluate(() => { document.querySelector("#paleta").hidden = true; }); await p.focus("#busca-global"); await p.keyboard.press("Enter");
  f = await foco(p); assert.equal(f.paletaAberta, true, "Enter abre"); assert.equal(await p.inputValue("#paleta-entrada"), "Maria");
  await p.waitForSelector("#paleta-lista li[data-n]"); await p.keyboard.press("Enter");
  await p.waitForFunction(() => document.querySelector("#paleta").hidden && location.hash !== "#/clientes");
  await ctx.close();
});
