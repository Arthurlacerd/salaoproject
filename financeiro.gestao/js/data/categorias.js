// Categorias de receita e de despesa. Lançamentos e orçamentos guardam o id da categoria (categoriaId): renomear
// uma categoria não altera nenhum lançamento. Uma categoria em uso não pode ser excluída — só desativada (some das
// opções de novos lançamentos, mas o histórico continua íntegro).
import { transacao, agoraISO } from "./database.js";
import { registrar } from "./historico.js";
import { normalizarTexto, chaveNome, exigirValido, ErroValidacao, TIPOS_CATEGORIA } from "../nucleo/validacao.js";

export const ICONE_PADRAO = "🏷️";
const ordenar = (a, b) => a.ordem - b.ordem || a.nome.localeCompare(b.nome, "pt-BR");

export async function listar({ tipo = null, incluirInativas = true } = {}) {
  const todas = await transacao(["categorias"], "readonly", (t) => (tipo ? t.categorias.porIndice("tipo", tipo) : t.categorias.todos()));
  return todas.filter((c) => incluirInativas || c.ativo).sort(ordenar);
}

function nomeRepetido(lista, nome, tipo, ignorarId = null) {
  const k = chaveNome(nome);
  return lista.some((c) => c.tipo === tipo && c.id !== ignorarId && chaveNome(c.nome) === k);
}

export async function criar({ nome, tipo, icone }) {
  if (!Object.hasOwn(TIPOS_CATEGORIA, tipo)) throw new ErroValidacao("Escolha se a categoria é de receita ou de despesa.");
  return transacao(["categorias", "historico"], "readwrite", async (t) => {
    const todas = await t.categorias.todos();
    const agora = agoraISO();
    const reg = { nome: normalizarTexto(nome), tipo, ativo: true, icone: normalizarTexto(icone) || ICONE_PADRAO, ordem: todas.reduce((m, c) => Math.max(m, c.ordem + 1), 0), criadoEm: agora, atualizadoEm: agora };
    exigirValido("categorias", { ...reg, id: 1 }, "Categoria");
    if (nomeRepetido(todas, reg.nome, tipo)) throw new ErroValidacao(`Já existe uma categoria de ${tipo} com esse nome.`);
    const id = await t.categorias.adicionar(reg);
    await registrar(t, { entidade: "categoria", entidadeId: id, acao: "criar", resumo: `Categoria criada: ${reg.nome}`, depois: { ...reg, id } });
    return id;
  });
}

export async function atualizar(id, { nome, icone, ativo }) {
  return transacao(["categorias", "historico"], "readwrite", async (t) => {
    const antes = await t.categorias.obter(id);
    if (!antes) throw new ErroValidacao("Categoria não encontrada.");
    const depois = {
      ...antes,
      nome: nome === undefined ? antes.nome : normalizarTexto(nome),
      icone: icone === undefined ? antes.icone : normalizarTexto(icone) || ICONE_PADRAO,
      ativo: ativo === undefined ? antes.ativo : !!ativo,
      atualizadoEm: agoraISO(),
    };
    exigirValido("categorias", depois, "Categoria");
    if (nomeRepetido(await t.categorias.todos(), depois.nome, depois.tipo, id)) throw new ErroValidacao(`Já existe uma categoria de ${depois.tipo} com esse nome.`);
    await t.categorias.salvar(depois);
    const acao = antes.ativo !== depois.ativo ? (depois.ativo ? "reativada" : "desativada") : "alterada";
    await registrar(t, { entidade: "categoria", entidadeId: id, acao: "alterar", resumo: `Categoria ${acao}: ${depois.nome}`, antes, depois });
  });
}

/** Quantos lançamentos e orçamentos usam a categoria. */
export async function uso(id) {
  return transacao(["receitas", "despesas", "orcamentos"], "readonly", async (t) => ({
    receitas: await t.receitas.contarPorIndice("categoriaId", id),
    despesas: await t.despesas.contarPorIndice("categoriaId", id),
    orcamentos: await t.orcamentos.contarPorIndice("categoriaId", id),
  }));
}

/** Exclui uma categoria SEM uso. Com uso, recusa e orienta a desativar (o histórico nunca perde a referência). */
export async function remover(id) {
  return transacao(["categorias", "receitas", "despesas", "orcamentos", "historico"], "readwrite", async (t) => {
    const antes = await t.categorias.obter(id);
    if (!antes) throw new ErroValidacao("Categoria não encontrada.");
    const n = (await t.receitas.contarPorIndice("categoriaId", id)) + (await t.despesas.contarPorIndice("categoriaId", id)) + (await t.orcamentos.contarPorIndice("categoriaId", id));
    if (n > 0) throw new ErroValidacao(`Esta categoria tem ${n} lançamento(s) ou orçamento(s). Para não perder o histórico, desative-a em vez de excluir.`);
    await t.categorias.remover(id);
    await registrar(t, { entidade: "categoria", entidadeId: id, acao: "excluir", resumo: `Categoria excluída: ${antes.nome}`, antes });
  });
}
