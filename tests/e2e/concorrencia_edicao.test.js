// 11.5 (B1) em Chromium, com DUAS ABAS reais do mesmo navegador (mesmo banco): a aba que editou por último não apaga
// em silêncio o que a outra gravou. A aba atrasada recebe «Este registro foi alterado em outra aba. Nada foi salvo.»,
// continua com o texto digitado e pode recarregar os dados. Pagamento e situação NÃO contam como conflito.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { semNavegador, versaoAtual, servidor, navegador, abrir, configurarAdmin, entrar, semear, limpar } from "./_ambiente.js";

let dir, srv, nav;
before(async () => { if (semNavegador) return; dir = versaoAtual(); srv = await servidor(dir); nav = await navegador(); });
after(async () => { if (semNavegador) return; await nav.close(); await srv.fechar(); limpar(dir); });
const T = (nome, fn) => test(nome, { skip: semNavegador }, fn);
const MSG = "Este registro foi alterado em outra aba. Nada foi salvo.";

/** Duas abas logadas no mesmo perfil do navegador, com dados de exemplo (cliente, atendimento, despesa) e um serviço. */
async function duasAbas() {
  const ctx = await nav.newContext({ timezoneId: "America/Sao_Paulo", locale: "pt-BR" }), A = await ctx.newPage();
  await abrir(A, srv.url); await configurarAdmin(A); const ids = await semear(A);
  ids.sid = await A.evaluate(async () => (await import("./js/data/servicos.js")).salvar({ nome: "Hidratação", categoria: "Cabelo", duracao_min: 45, preco_centavos: 8000, ativo: true }));
  ids.did = await A.evaluate(async () => (await import("./js/data/financeiro.js")).listarDespesas()).then((l) => l[0].id);
  const B = await ctx.newPage(); await abrir(B, srv.url); await entrar(B);
  return { ctx, A, B, ids };
}
const ir = async (p, h) => { await p.evaluate((x) => { location.hash = x; }, h); await p.waitForFunction((x) => location.hash === x && document.querySelector("#vista form"), h, { timeout: 30000 }); };
const registro = (p, store, id) => p.evaluate(async ([s, i]) => (await import("./js/data/database.js")).obter(s, i), [store, id]);
const contarAud = (p) => p.evaluate(async () => (await import("./js/data/database.js")).contar("auditoria"));
/** Salva na aba atrasada e confere: aviso de conflito, nada gravado, tela e texto digitados continuam. */
async function salvarComConflito(A, form, campo, digitado, store, id, esperado) {
  const hash = await A.evaluate(() => location.hash), aud = await contarAud(A);
  await A.click(`${form} button[type=submit]`);
  await A.waitForSelector("#alertas .alert.erro[data-conflito]", { timeout: 10000 });
  const aviso = await A.$eval("#alertas .alert[data-conflito]", (e) => e.textContent);
  assert.ok(aviso.includes(MSG), `mensagem de conflito: ${aviso}`);
  assert.ok(aviso.includes("Recarregar dados"), "ação Recarregar dados");
  assert.equal(await A.evaluate(() => location.hash), hash, "a tela continua aberta");
  assert.equal(await A.inputValue(`${form} [name=${campo}]`), digitado, "o texto digitado permanece");
  const r = await registro(A, store, id); for (const [k, v] of Object.entries(esperado)) assert.equal(r[k], v, `${store}.${k}: o que a outra aba gravou continua`);
  assert.equal(await contarAud(A), aud, "nenhuma gravação (nem auditoria) foi feita");
}
async function recarregarESalvar(A, form, campo, valor, hashFinal) {
  await A.$eval(form, (f) => { f.dataset.velho = "1"; });
  await A.click("#alertas .alert[data-conflito] button");
  await A.waitForFunction((f) => !document.querySelector("#alertas .alert[data-conflito]") && document.querySelector(`${f}:not([data-velho])`), form); // a tela foi redesenhada com os dados atuais
  await A.fill(`${form} [name=${campo}]`, valor); await A.click(`${form} button[type=submit]`);
  await A.waitForFunction((h) => h.test(location.hash), new RegExp(hashFinal), { timeout: 10000 });
}

T("B1: cliente — a outra aba gravou pela tela; a aba atrasada não sobrescreve, mantém o texto e recarrega", async () => {
  const { ctx, A, B, ids } = await duasAbas();
  await ir(A, `#/cliente/${ids.cid}/editar`); await ir(B, `#/cliente/${ids.cid}/editar`);
  await B.fill("#f-cli [name=observacoes]", "Gravado pela aba B"); await B.click("#f-cli button[type=submit]"); await B.waitForFunction((c) => location.hash === `#/cliente/${c}`, ids.cid);
  await A.fill("#f-cli [name=observacoes]", "Digitado na aba A");
  await salvarComConflito(A, "#f-cli", "observacoes", "Digitado na aba A", "clientes", ids.cid, { observacoes: "Gravado pela aba B" });
  await A.click("#alertas .alert[data-conflito] button"); await A.waitForFunction(() => document.querySelector("#f-cli [name=observacoes]")?.value === "Gravado pela aba B");
  await A.fill("#f-cli [name=observacoes]", "Aba A depois de recarregar"); await A.click("#f-cli button[type=submit]");
  await A.waitForFunction((c) => location.hash === `#/cliente/${c}`, ids.cid);
  assert.equal((await registro(A, "clientes", ids.cid)).observacoes, "Aba A depois de recarregar");
  await ctx.close();
});

T("B1: atendimento, despesa e serviço — conflito detectado, nada sobrescrito; depois de recarregar grava", async () => {
  const { ctx, A, B, ids } = await duasAbas();
  // atendimento (11.6: o campo Observações saiu do formulário de agendamento — o mesmo cenário usa o campo Serviço)
  await ir(A, `#/atendimento/${ids.aid}/editar`);
  await B.evaluate(async (id) => { const Ag = await import("./js/data/agenda.js"), a = await Ag.obter(id); await Ag.salvar({ ...a, servico: "Serviço B mudou" }); }, ids.aid);
  await A.fill("#f-at [name=servico]", "Serviço A digitou");
  await salvarComConflito(A, "#f-at", "servico", "Serviço A digitou", "atendimentos", ids.aid, { servico: "Serviço B mudou" });
  await recarregarESalvar(A, "#f-at", "servico", "Serviço A gravou", `^#/atendimento/${ids.aid}$`);
  assert.equal((await registro(A, "atendimentos", ids.aid)).servico, "Serviço A gravou");
  // despesa
  await ir(A, `#/despesas?editar=${ids.did}`);
  await B.evaluate(async (id) => { const F = await import("./js/data/financeiro.js"), d = (await F.listarDespesas()).find((x) => x.id === id); await F.salvarDespesa({ ...d, valor_centavos: 7777 }); }, ids.did);
  await A.fill("#f-desp [name=descricao]", "Descrição da A");
  await salvarComConflito(A, "#f-desp", "descricao", "Descrição da A", "despesas", ids.did, { valor_centavos: 7777, descricao: "Shampoo profissional" });
  await recarregarESalvar(A, "#f-desp", "descricao", "Descrição da A", "^#/despesas$");
  const desp = await registro(A, "despesas", ids.did); assert.equal(desp.descricao, "Descrição da A"); assert.equal(desp.valor_centavos, 7777, "o valor da B foi mantido (a A recarregou antes)");
  // serviço
  await ir(A, `#/servico/${ids.sid}`);
  await B.evaluate(async (id) => { const S = await import("./js/data/servicos.js"), s = (await S.listar()).find((x) => x.id === id); await S.salvar({ ...s, preco_centavos: 9900 }); }, ids.sid);
  await A.fill("#f-srv [name=nome]", "Hidratação profunda");
  await salvarComConflito(A, "#f-srv", "nome", "Hidratação profunda", "servicos", ids.sid, { preco_centavos: 9900, nome: "Hidratação" });
  await recarregarESalvar(A, "#f-srv", "nome", "Hidratação profunda", "^#/servicos$");
  const s = await registro(A, "servicos", ids.sid); assert.equal(s.nome, "Hidratação profunda"); assert.equal(s.preco_centavos, 9900);
  await ctx.close();
});

T("B1: registro excluído em outra aba — nada é recriado", async () => {
  const { ctx, A, B, ids } = await duasAbas();
  await ir(A, `#/despesas?editar=${ids.did}`);
  await B.evaluate(async (id) => (await import("./js/data/financeiro.js")).excluirDespesa(id), ids.did);
  await A.fill("#f-desp [name=descricao]", "Editada depois de excluída"); await A.click("#f-desp button[type=submit]");
  await A.waitForSelector("#alertas .alert[data-conflito]");
  assert.match(await A.$eval("#alertas .alert[data-conflito]", (e) => e.textContent), /excluído em outra aba\. Nada foi salvo\./);
  assert.equal(await registro(A, "despesas", ids.did), undefined, "a despesa não voltou a existir");
  assert.equal(await A.inputValue("#f-desp [name=descricao]"), "Editada depois de excluída");
  await ctx.close();
});

T("B1: salvar de novo na mesma aba, pagamento e mudança de situação NÃO são conflito; duplicada 'Salvar mesmo assim' reaproveita a versão", async () => {
  const { ctx, A, B, ids } = await duasAbas();
  // salvar duas vezes seguidas (reabrindo a edição) na mesma aba
  for (const obs of ["primeira", "segunda"]) {
    await ir(A, `#/cliente/${ids.cid}/editar`); await A.fill("#f-cli [name=observacoes]", obs); await A.click("#f-cli button[type=submit]");
    await A.waitForFunction((c) => location.hash === `#/cliente/${c}`, ids.cid);
  }
  assert.equal((await registro(A, "clientes", ids.cid)).observacoes, "segunda");
  // a aba B recebe pagamento e muda a situação do atendimento que a A está editando
  await ir(A, `#/atendimento/${ids.aid}/editar`);
  await B.evaluate(async (id) => { const F = await import("./js/data/financeiro.js"), Ag = await import("./js/data/agenda.js"); await F.registrarPagamento(id, "recebimento", 1000, "Pix", "2026-11-20"); await Ag.mudarStatus(id, "Confirmado"); }, ids.aid);
  await A.fill("#f-at [name=servico]", "Editada com pagamento no meio"); await A.click("#f-at button[type=submit]"); // 11.6: Serviço no lugar de Observações
  await A.waitForFunction((a) => location.hash === `#/atendimento/${a}`, ids.aid, { timeout: 10000 });
  const at = await registro(A, "atendimentos", ids.aid);
  assert.equal(at.servico, "Editada com pagamento no meio"); assert.equal(at.status_atendimento, "Confirmado"); assert.equal(at.valor_recebido_centavos, 6000, "pagamento da outra aba preservado");
  // telefone duplicado: "Salvar mesmo assim" grava com a mesma versão lida (sem falso conflito)
  const outra = await A.evaluate(async () => (await import("./js/data/clientes.js")).salvar({ nome: "Outra Cliente", telefone: "(11) 97777-1111" }));
  await ir(A, `#/cliente/${outra}/editar`); await A.fill("#f-cli [name=telefone]", "(11) 98888-7777"); await A.click("#f-cli button[type=submit]");
  await A.waitForSelector(".modal [data-ok]"); await A.click(".modal [data-ok]");
  await A.waitForFunction((c) => location.hash === `#/cliente/${c}`, outra);
  assert.equal((await registro(A, "clientes", outra)).telefone, "(11) 98888-7777");
  // e, se a outra aba mudou a cliente antes do "Salvar mesmo assim", o conflito vale também nesse caminho
  await ir(A, `#/cliente/${outra}/editar`); await A.fill("#f-cli [name=nome]", "Outra Cliente A");
  await A.click("#f-cli button[type=submit]"); await A.waitForSelector(".modal [data-ok]");
  await B.evaluate(async (id) => { const C = await import("./js/data/clientes.js"), c = await C.detalhe(id); await C.salvar({ ...c, nome: "Outra Cliente B" }, { permitirDuplicada: true }); }, outra);
  await A.click(".modal [data-ok]"); await A.waitForSelector("#alertas .alert[data-conflito]");
  assert.equal((await registro(A, "clientes", outra)).nome, "Outra Cliente B");
  assert.equal(await A.inputValue("#f-cli [name=nome]"), "Outra Cliente A");
  await ctx.close();
});

T("B1: chamada sem versão lida (uso interno, como antes) continua gravando normalmente", async () => {
  const { ctx, A, ids } = await duasAbas();
  const r = await A.evaluate(async (id) => { const C = await import("./js/data/clientes.js"), c = await C.detalhe(id); await C.salvar({ ...c, observacoes: "sem versão" }); return (await C.detalhe(id)).observacoes; }, ids.cid);
  assert.equal(r, "sem versão");
  await ctx.close();
});
