// 11.5 (C2) em Chromium: uma aba logada com um usuário que foi DESATIVADO (ou teve o perfil alterado) em outra aba
// não grava mais nada. Na primeira navegação ou tentativa de escrita, sai, avisa e volta ao login. Login, primeiro
// acesso e restauração continuam funcionando.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { semNavegador, versaoAtual, servidor, navegador, abrir, configurarAdmin, semear, limpar } from "./_ambiente.js";

let dir, srv, nav;
before(async () => { if (semNavegador) return; dir = versaoAtual(); srv = await servidor(dir); nav = await navegador(); });
after(async () => { if (semNavegador) return; await nav.close(); await srv.fechar(); limpar(dir); });
const T = (nome, fn) => test(nome, { skip: semNavegador }, fn);
const MSG = "Sua sessão foi encerrada: este usuário foi desativado ou alterado. Entre novamente.";

/** Aba A: administradora. Aba B: recepção logada. */
async function preparar() {
  const ctx = await nav.newContext({ timezoneId: "America/Sao_Paulo", locale: "pt-BR" }), A = await ctx.newPage();
  await abrir(A, srv.url); await configurarAdmin(A); const ids = await semear(A);
  ids.rid = await A.evaluate(async () => { const U = await import("./js/data/usuarios.js"); await U.criar({ nome: "Recepção Teste", usuario: "recep", perfil: "recepcao", senha: "senha-recep-123" });
    return (await U.listar()).find((u) => u.usuario === "recep").id; });
  const B = await ctx.newPage(); await abrir(B, srv.url); await B.waitForSelector('form#f input[name="senha"]');
  await B.fill('input[name="usuario"]', "recep"); await B.fill('input[name="senha"]', "senha-recep-123"); await B.click('form#f button[type="submit"]'); await B.waitForSelector("#vista");
  return { ctx, A, B, ids };
}
const contagens = (p) => p.evaluate(async () => { const D = await import("./js/data/database.js"), o = {}; for (const s of ["clientes", "atendimentos", "auditoria", "usuarios", "config"]) o[s] = await D.contar(s); return o; });
const ir = async (p, h, sel = "#vista > *:not(.skeleton)") => { await p.evaluate((x) => { location.hash = x; }, h); await p.waitForSelector(sel, { timeout: 30000 }); };
async function telaDeLoginComAviso(B) {
  await B.waitForSelector('form#f input[name="senha"]', { timeout: 30000 });
  assert.equal(await B.textContent(".login-card .alert.aviso"), MSG);
  assert.equal(await B.evaluate(() => sessionStorage.getItem("salao_sessao")), null, "sair() executado");
}

T("C2: login e primeiro acesso continuam gravando normalmente (sem falso encerramento)", async () => {
  const { ctx, A, B } = await preparar(); // primeiro acesso (A) + login de outro usuário (B) já gravaram config, usuários e auditoria
  const r = await B.evaluate(async () => (await import("./js/data/clientes.js")).salvar({ nome: "Cliente da Recepção", telefone: "(11) 94444-0001" }));
  assert.ok(r > 0, "a recepção ativa grava");
  await ir(A, "#/clientes", "#vista h1"); assert.equal(await A.$(".login-card"), null, "a administradora continua logada");
  await ctx.close();
});

T("C2: usuário desativado em outra aba — a tentativa de escrita não grava, sai e volta ao login com o aviso", async () => {
  const { ctx, A, B, ids } = await preparar();
  await ir(B, "#/cliente/novo", "#f-cli"); // a tela já estava aberta antes da desativação
  await A.evaluate(async (id) => (await import("./js/data/usuarios.js")).alternar(id), ids.rid);
  const antes = await contagens(A);
  await B.fill("#f-cli [name=nome]", "Não Deve Gravar"); await B.fill("#f-cli [name=telefone]", "(11) 94444-0002"); await B.click("#f-cli button[type=submit]");
  await telaDeLoginComAviso(B);
  assert.deepEqual(await contagens(A), antes, "nenhuma escrita (nem auditoria)");
  assert.equal(await A.evaluate(async () => (await (await import("./js/data/database.js")).ler("clientes")).some((c) => c.nome === "Não Deve Gravar")), false);
  // depois de sair, a desativada não consegue entrar de novo
  await B.fill('input[name="usuario"]', "recep"); await B.fill('input[name="senha"]', "senha-recep-123"); await B.click('form#f button[type="submit"]');
  await B.waitForSelector(".login-erro"); assert.match(await B.textContent(".login-erro"), /incorretos/);
  await ctx.close();
});

T("C2: a primeira navegação depois da desativação já encerra a sessão", async () => {
  const { ctx, A, B, ids } = await preparar();
  await A.evaluate(async (id) => (await import("./js/data/usuarios.js")).alternar(id), ids.rid);
  await B.evaluate(() => { location.hash = "#/clientes"; });
  await telaDeLoginComAviso(B);
  // o aviso aparece uma vez só
  await B.reload(); await B.waitForSelector('form#f input[name="senha"]'); assert.equal(await B.$(".login-card .alert.aviso"), null);
  await ctx.close();
});

T("C2: perfil alterado em outra aba — escrita direta pelo módulo de dados também é recusada", async () => {
  const { ctx, A, B, ids } = await preparar();
  await A.evaluate(async (id) => { const D = await import("./js/data/database.js"); await D.transacao(["usuarios"], "readwrite", async (t) => { const u = await t.usuarios.get(id); u.perfil = "funcionario"; await t.usuarios.salvar(u); }); }, ids.rid);
  const antes = await contagens(A);
  const r = await B.evaluate(async () => { try { await (await import("./js/data/clientes.js")).salvar({ nome: "Perfil Antigo", telefone: "(11) 94444-0003" }); return "gravou"; } catch (e) { return e.codigo; } });
  assert.equal(r, "SESSAO_ENCERRADA");
  await telaDeLoginComAviso(B);
  assert.deepEqual(await contagens(A), antes);
  await ctx.close();
});

T("C2: restauração de backup (com usuários) termina normalmente e registra o estado posterior", async () => {
  const { ctx, A } = await preparar();
  const r = await A.evaluate(async () => {
    const Bkp = await import("./js/data/backup.js"), Rst = await import("./js/data/restauracao.js"), b = await Bkp.montar();
    const texto = JSON.stringify(b), rel = await Rst.analisarTexto(texto);
    const out = await Rst.restaurar(rel, { prova: { usuario: "admin", senha: "senha-de-teste-123" } });
    const copia = (await Bkp.snapshots()).find((s) => s.id === out.copia.id);
    return { sub: out.usuariosSubstituidos, estadoApos: !!copia?.estado_apos, sessao: sessionStorage.getItem("salao_sessao") };
  });
  assert.deepEqual(r, { sub: true, estadoApos: true, sessao: null });
  await ctx.close();
});
