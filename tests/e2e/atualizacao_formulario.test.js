// 11.5 (C1) em Chromium, com atualização REAL do service worker (nova versão publicada, outra aba/ação ativa o novo
// SW): formulário com alteração não salva não é recarregado no meio da digitação. Aparece «Há alterações não salvas.
// A atualização está aguardando sua decisão.»; continuar editando mantém o texto; salvar ou navegar recarrega para a
// nova versão; descartar recarrega na hora; sem alteração, o recarregamento continua automático como antes.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { readFileSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { semNavegador, versaoAtual, servidor, navegador, abrir, configurarAdmin, semear, limpar, RAIZ, VERSAO } from "./_ambiente.js";

const [ma, mi, pa] = VERSAO.split(".").map(Number), PROXIMA = `${ma}.${mi}.${pa + 1}`;
let a, b, nav;
before(() => { if (semNavegador) return; a = versaoAtual(); b = versaoAtual();
  const f = path.join(b, "js/versao.js"); writeFileSync(f, readFileSync(f, "utf8").replace(`"versao": "${VERSAO}"`, `"versao": "${PROXIMA}"`));
  execFileSync("python3", [path.join(RAIZ, "tools/construir_pwa.py"), "--raiz", b, "--quieto"]); });
before(async () => { if (semNavegador) return; nav = await navegador(); });
after(async () => { if (semNavegador) return; await nav.close(); limpar(a, b); });
const T = (nome, fn) => test(nome, { skip: semNavegador }, fn);
const AVISO = "Há alterações não salvas. A atualização está aguardando sua decisão.";

/** Aparelho na versão em teste, logado, com dados; devolve helpers. */
async function aparelho() {
  const s = await servidor(a), ctx = await nav.newContext({ timezoneId: "America/Sao_Paulo", locale: "pt-BR" }), p = await ctx.newPage();
  await abrir(p, s.url); await configurarAdmin(p); const ids = await semear(p);
  await p.reload(); await p.waitForSelector("#vista > *:not(.skeleton)"); // app reaberto já controlado pelo SW (uso normal; na 1ª abertura não há recarga automática)
  const versao = () => p.evaluate(() => globalThis.SALAO_VERSAO.versao);
  const marcar = () => p.evaluate(() => { window.__semRecarga = 1; }), recarregou = () => p.evaluate(() => !window.__semRecarga);
  /** Publica a próxima versão e faz o novo SW assumir (como quando outra aba aplica a atualização). */
  const novaVersaoAssume = async () => {
    s.publicar(b);
    await p.evaluate(async () => { const reg = await navigator.serviceWorker.getRegistration(); await reg.update();
      const w = reg.installing || reg.waiting; if (w && w.state !== "installed") await new Promise((ok) => w.addEventListener("statechange", () => w.state === "installed" && ok()));
      window.__controllerTrocou = new Promise((ok) => navigator.serviceWorker.addEventListener("controllerchange", ok, { once: true }));
      reg.waiting.postMessage("pular-espera"); });
  };
  const ir = async (h, sel) => { await p.evaluate((x) => { location.hash = x; }, h); await p.waitForSelector(sel, { timeout: 30000 }); };
  return { s, ctx, p, ids, versao, marcar, recarregou, novaVersaoAssume, ir, fechar: async () => { await ctx.close(); await s.fechar(); } };
}
async function esperaAvisoSemRecarga(x, campo, texto) {
  await x.p.waitForSelector("#alertas [data-atualizacao-pendente]", { timeout: 30000 });
  await x.p.evaluate(() => window.__controllerTrocou); await x.p.waitForTimeout(1500); // tempo de sobra para um recarregamento indevido
  assert.equal(await x.recarregou(), false, "não recarregou com o formulário alterado");
  assert.equal(await x.versao(), VERSAO, "a tela continua a da versão aberta");
  assert.ok((await x.p.textContent("#alertas [data-atualizacao-pendente]")).startsWith(AVISO));
  assert.equal(await x.p.inputValue(campo), texto, "o texto digitado permanece");
}
const esperaNovaVersao = (x) => x.p.waitForFunction((v) => globalThis.SALAO_VERSAO?.versao === v && document.querySelector("#vista"), PROXIMA, { timeout: 30000 });

T("C1: novo cliente alterado → aviso, texto mantido; Continuar editando; salvar recarrega para a nova versão e grava", async () => {
  const x = await aparelho();
  try {
    await x.ir("#/cliente/novo", "#f-cli"); await x.p.fill("#f-cli [name=nome]", "Cliente Durante Atualização"); await x.p.fill("#f-cli [name=telefone]", "(11) 96666-0001");
    await x.marcar(); await x.novaVersaoAssume();
    await esperaAvisoSemRecarga(x, "#f-cli [name=nome]", "Cliente Durante Atualização");
    await x.p.click("#alertas [data-atualizacao-pendente] button:has-text('Continuar editando')");
    assert.equal(await x.p.$("#alertas [data-atualizacao-pendente]"), null); await x.p.waitForTimeout(800);
    assert.equal(await x.recarregou(), false, "continuar editando não recarrega"); assert.equal(await x.p.inputValue("#f-cli [name=nome]"), "Cliente Durante Atualização");
    await x.p.fill("#f-cli [name=observacoes]", "mais texto depois do aviso");
    await x.p.click("#f-cli button[type=submit]"); await esperaNovaVersao(x);
    const c = await x.p.evaluate(async () => (await (await import("./js/data/database.js")).ler("clientes")).find((c) => c.nome === "Cliente Durante Atualização"));
    assert.equal(c?.observacoes, "mais texto depois do aviso", "o que foi digitado foi gravado antes de atualizar");
  } finally { await x.fechar(); }
});

T("C1: novo agendamento alterado → aviso; Descartar e atualizar recarrega na hora", async () => {
  const x = await aparelho();
  try {
    await x.ir("#/atendimento/novo", "#f-at"); await x.p.fill("#f-at [name=servico]", "Serviço não salvo"); // 11.6: Observações saiu do formulário
    await x.marcar(); await x.novaVersaoAssume();
    await esperaAvisoSemRecarga(x, "#f-at [name=servico]", "Serviço não salvo");
    await x.p.click("#alertas [data-atualizacao-pendente] button:has-text('Descartar e atualizar')"); await esperaNovaVersao(x);
  } finally { await x.fechar(); }
});

T("C1: edição de cliente alterada → aviso; Continuar editando e depois navegar recarrega para a nova versão (o app antigo não desenha a tela)", async () => {
  const x = await aparelho();
  try {
    await x.ir(`#/cliente/${x.ids.cid}/editar`, "#f-cli"); await x.p.fill("#f-cli [name=preferencias]", "Preferência em edição");
    await x.marcar(); await x.novaVersaoAssume();
    await esperaAvisoSemRecarga(x, "#f-cli [name=preferencias]", "Preferência em edição");
    await x.p.click("#alertas [data-atualizacao-pendente] button:has-text('Continuar editando')");
    await x.p.evaluate(() => { location.hash = "#/agenda"; }); await esperaNovaVersao(x);
    assert.equal(await x.p.evaluate(() => location.hash), "#/agenda");
  } finally { await x.fechar(); }
});

T("C1: formulário sem alteração (e busca/modal não contam) → recarrega automaticamente, como antes", async () => {
  const x = await aparelho();
  try {
    await x.ir("#/clientes", "#f-busca"); await x.p.fill("#f-busca input", "Maria"); // busca não conta como alteração
    await x.ir("#/cliente/novo", "#f-cli"); // formulário aberto, nada digitado
    await x.marcar(); await x.novaVersaoAssume(); await esperaNovaVersao(x);
    assert.equal(await x.p.$("#alertas [data-atualizacao-pendente]"), null, "sem aviso");
  } finally { await x.fechar(); }
});

T("C1: só a busca alterada (sem formulário protegido) → recarrega automaticamente", async () => {
  const x = await aparelho();
  try {
    await x.ir("#/clientes", "#f-busca"); await x.p.fill("#f-busca input", "Maria");
    await x.marcar(); await x.novaVersaoAssume(); await esperaNovaVersao(x);
  } finally { await x.fechar(); }
});
