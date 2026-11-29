// Regras do orçamento na interface: despesa não planejada (aviso + "Registrar mesmo assim"), nunca bloquear,
// próximo do limite, troca de mês, mês financeiro com outro dia de início e alteração de orçamento passado.
import { test, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import * as A from "./_ambiente.js";

const T = (nome, fn) => test(nome, { skip: A.semNavegador }, fn);
let dir, srv, nav, ctx, page;
const sp = (s) => s.replace(/[  ]/g, " ").replace(/\s+/g, " ").trim();
before(async () => { if (A.semNavegador) return; dir = A.copiaDoApp(); srv = await A.servidor({ app: dir }); nav = await A.navegador(); });
after(async () => { if (A.semNavegador) return; await nav.close(); await srv.fechar(); A.limpar(dir); });
beforeEach(async () => { if (A.semNavegador) return; if (ctx) await ctx.close(); ctx = await nav.newContext({ viewport: { width: 390, height: 844 } }); page = await ctx.newPage(); await A.abrirApp(page, srv.url); });

const em = (fn, arg) => page.evaluate(fn, arg);
const ids = () => em(async () => Object.fromEntries((await (await import("./js/data/categorias.js")).listar()).map((c) => [c.nome, c.id])));
const hoje = () => em(async () => (await import("./js/nucleo/datas.js")).hojeISO());
async function novaDespesaPelaTela({ descricao, valor, categoria, data = null }) {
  await A.irPara(page, "#/despesas", "despesas");
  await page.click('.tela-cabecalho [data-acao="nova-despesa"]');
  const f = page.locator('form[name="despesa"]');
  await f.locator('[name="descricao"]').fill(descricao);
  await f.locator('[name="valor"]').fill(valor);
  await f.locator('[name="categoriaId"]').selectOption(String((await ids())[categoria]));
  if (data) await f.locator('[name="data"]').fill(data);
  return f;
}

T("despesa sem orçamento: prévia avisa, modal ⚠️ DESPESA NÃO PLANEJADA e 'Registrar mesmo assim' grava", async () => {
  const f = await novaDespesaPelaTela({ descricao: "Remédio", valor: "35,90", categoria: "Saúde" });
  await page.waitForSelector('[data-previa][data-nivel="nao_planejado"]');
  await f.locator('[data-acao="salvar"]').click();
  const m = page.locator(".modal-nao-planejada");
  await m.waitFor();
  const txt = sp(await m.textContent());
  assert.ok(txt.includes("⚠️ DESPESA NÃO PLANEJADA") && txt.includes("Esta categoria não possui limite definido para este período."), txt);
  const g = await A.geracao(page);
  await m.locator('[data-acao="registrar-mesmo-assim"]').click();
  await A.esperarTela(page, "despesas", g);
  const d = await em(async () => (await (await import("./js/data/despesas.js")).listarTodos()).map((x) => [x.descricao, x.valor, x.orcamentoRelacionado]));
  assert.deepEqual(d, [["Remédio", 3590, null]], "gravada, marcada como não planejada (sem orçamento relacionado)");
  await A.irPara(page, "#/inicio", "inicio");
  assert.match(sp(await A.textoDe(page, '.linha-categoria[data-nivel="nao_planejado"]')), /Saúde.*Sem orçamento/);
});

T("'Voltar' no aviso de despesa não planejada não grava nada e mantém o formulário preenchido", async () => {
  const f = await novaDespesaPelaTela({ descricao: "Livro", valor: "50", categoria: "Educação" });
  await f.locator('[data-acao="salvar"]').click();
  await page.locator('.modal-nao-planejada [data-acao="voltar"]').click();
  assert.equal(await f.locator('[name="descricao"]').inputValue(), "Livro");
  assert.equal(await em(async () => (await (await import("./js/data/despesas.js")).listarTodos()).length), 0);
});

T("o excesso nunca bloqueia: três despesas somando R$ 600 num limite de R$ 290 são todas gravadas; o limite não muda", async () => {
  const c = await ids(), dia = await hoje();
  await em(async ([c, dia]) => {
    const O = await import("./js/data/orcamentos.js"), N = await import("./js/nucleo/datas.js"), m = N.mesFinanceiro(dia, 1);
    await O.definir({ ano: m.ano, mes: m.mes, categoriaId: c.Gasolina, limite: 29000 });
  }, [c, dia]);
  for (const [i, v] of ["200", "200,00", "200,0"].entries()) {
    const f = await novaDespesaPelaTela({ descricao: "Posto", valor: v, categoria: "Gasolina" });
    await f.locator('[data-acao="salvar"]').click();
    await page.waitForSelector('form[name="despesa"]', { state: "detached" }); // gravou (o formulário fechou)
    if (i > 0) { // 2ª e 3ª passam do limite: resultado em modal
      await page.waitForSelector(".modal-resultado");
      await page.click('.modal-resultado [data-acao="ok"]');
      await page.waitForSelector(".modal-resultado", { state: "detached" });
    }
  }
  const r = await em(async () => ({ d: (await (await import("./js/data/despesas.js")).listarTodos()).map((x) => x.valor), o: (await (await import("./js/data/orcamentos.js")).listarTodos()).map((x) => x.limite) }));
  assert.deepEqual(r, { d: [20000, 20000, 20000], o: [29000] });
  await A.irPara(page, "#/orcamento", "orcamento");
  assert.match(sp(await A.textoDe(page, `.linha-orcamento[data-categoria-id="${c.Gasolina}"]`)), /R\$ 600,00 \/ R\$ 290,00.*\+R\$ 310,00 acima do limite/);
});

T("próximo do limite (R$ 250 de R$ 290 = 86%): situação 'dentro', R$ 40 disponíveis e aviso 🟡", async () => {
  const c = await ids(), dia = await hoje();
  await em(async ([c, dia]) => { const O = await import("./js/data/orcamentos.js"), N = await import("./js/nucleo/datas.js"), m = N.mesFinanceiro(dia, 1); await O.definir({ ano: m.ano, mes: m.mes, categoriaId: c.Gasolina, limite: 29000 }); }, [c, dia]);
  const f = await novaDespesaPelaTela({ descricao: "Posto", valor: "250", categoria: "Gasolina" });
  await page.waitForSelector('[data-previa][data-nivel="atencao"]');
  await f.locator('[data-acao="salvar"]').click();
  const toast = page.locator(".toast-aviso");
  await toast.waitFor();
  assert.match(sp(await toast.textContent()), /🟡 Gasolina: 86,2% do orçamento — R\$ 40,00 disponíveis/);
  assert.equal(await page.locator(".modal-resultado").count(), 0, "sem excesso, sem modal de excesso");
});

T("troca de mês: orçamento e despesas de cada mês ficam separados; o seletor navega entre eles", async () => {
  const c = await ids();
  const r = await em(async (c) => {
    const N = await import("./js/nucleo/datas.js"), O = await import("./js/data/orcamentos.js"), D = await import("./js/data/despesas.js");
    const atual = N.mesFinanceiro(N.hojeISO(), 1), ant = N.somarMeses(atual, -1);
    await O.definir({ ano: atual.ano, mes: atual.mes, categoriaId: c.Gasolina, limite: 29000 });
    await D.criar({ descricao: "Posto mês passado", valor: 28000, categoriaId: c.Gasolina, data: N.montarData(ant.ano, ant.mes, 15), tipo: "variavel", recorrente: false, observacao: "" });
    await D.criar({ descricao: "Posto este mês", valor: 30000, categoriaId: c.Gasolina, data: N.montarData(atual.ano, atual.mes, 1), tipo: "variavel", recorrente: false, observacao: "" });
    return { ant: N.rotuloMes(ant) };
  }, c);
  await A.irPara(page, "#/inicio", "inicio");
  assert.match(sp(await A.textoDe(page, '.linha-categoria[data-nivel="excedido"]')), /R\$ 300,00 \/ R\$ 290,00/);
  const g = await A.geracao(page);
  await page.click('[data-acao="mes-anterior"]');
  await A.esperarTela(page, "inicio", g);
  assert.equal(sp(await A.textoDe(page, ".seletor-mes-rotulo strong")), r.ant);
  assert.match(sp(await A.textoDe(page, '.linha-categoria[data-nivel="nao_planejado"]')), /Gasolina.*R\$ 280,00.*Sem orçamento/, "no mês anterior não havia orçamento");
  assert.equal(await page.locator('[data-acao="mes-atual"]').count(), 1, "botão para voltar ao mês atual");
  // o mês escolhido acompanha a navegação entre telas (Despesas mostra o mesmo mês)
  await A.irPara(page, "#/despesas", "despesas");
  assert.equal(sp(await A.textoDe(page, ".seletor-mes-rotulo strong")), r.ant);
  assert.ok((await A.textoDe(page, ".lancamentos")).includes("Posto mês passado"));
});

T("mês financeiro começando no dia 5: a despesa do dia 4 entra no mês anterior; nenhum lançamento é alterado", async () => {
  const c = await ids();
  const r = await em(async (c) => {
    const N = await import("./js/nucleo/datas.js"), D = await import("./js/data/despesas.js"), Cfg = await import("./js/data/configuracoes.js");
    const atual = N.mesFinanceiro(N.hojeISO(), 1);
    await D.criar({ descricao: "Dia 4", valor: 1000, categoriaId: c.Lazer, data: N.montarData(atual.ano, atual.mes, 4), tipo: "variavel", recorrente: false, observacao: "" });
    const antes = JSON.stringify(await D.listarTodos());
    await Cfg.definir("diaInicioMes", 5);
    return { antes, depois: JSON.stringify(await D.listarTodos()), chave: N.chaveMes(N.somarMeses(atual, -1)), atual: N.chaveMes(atual) };
  }, c);
  assert.equal(r.depois, r.antes, "mudar o início do mês não altera nenhum registro");
  await A.irPara(page, `#/despesas?mes=${r.atual}`, "despesas");
  assert.ok(!(await A.textoDe(page, ".lancamentos")).includes("Dia 4"));
  assert.match(sp(await A.textoDe(page, ".seletor-mes-rotulo small")), /^05\/\d\d a 04\/\d\d$/);
  await A.irPara(page, `#/despesas?mes=${r.chave}`, "despesas");
  assert.ok((await A.textoDe(page, ".lancamentos")).includes("Dia 4"));
  const h = await em(async () => (await (await import("./js/data/historico.js")).listar({ entidade: "configuracao" })).map((x) => [x.antes.valor, x.depois.valor]));
  assert.deepEqual(h, [[1, 5]], "mudança registrada no histórico");
});

T("alterar o orçamento de um mês passado pede confirmação e fica no histórico com o valor anterior e o novo", async () => {
  const c = await ids();
  const ant = await em(async (c) => {
    const N = await import("./js/nucleo/datas.js"), O = await import("./js/data/orcamentos.js"), m = N.somarMeses(N.mesFinanceiro(N.hojeISO(), 1), -1);
    await O.definir({ ano: m.ano, mes: m.mes, categoriaId: c.Lazer, limite: 15000 });
    return N.chaveMes(m);
  }, c);
  await A.irPara(page, `#/orcamento?mes=${ant}`, "orcamento");
  await page.click(`.linha-orcamento[data-categoria-id="${c.Lazer}"]`);
  const f = page.locator('form[name="orcamento"]');
  assert.ok((await f.textContent()).includes("já terminou"));
  await f.locator('[name="limite"]').fill("180");
  await f.locator('[data-acao="salvar"]').click();
  await page.locator('dialog.modal [data-acao="cancelar"]').last().click(); // primeiro: cancela a confirmação
  assert.equal(await em(async () => (await (await import("./js/data/orcamentos.js")).listarTodos())[0].limite), 15000, "sem confirmação, nada muda");
  await f.locator('[data-acao="salvar"]').click();
  const g = await A.geracao(page);
  await page.locator('dialog.modal [data-acao="confirmar"]').last().click();
  await A.esperarTela(page, "orcamento", g);
  const h = await em(async () => (await (await import("./js/data/historico.js")).listar({ entidade: "orcamento" })).map((x) => [x.acao, x.antes && x.antes.limite, x.depois && x.depois.limite]));
  assert.deepEqual(h[0], ["alterar", 15000, 18000]);
});
