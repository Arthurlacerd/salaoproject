// Metas financeiras e reservas. O valor guardado (valorAtual) só muda por movimentação registrada — guardar
// (aporte) ou retirar —, e cada movimentação vai para a loja movimentosMeta e para o histórico. Assim o valor atual
// sempre confere com a soma das movimentações (o Diagnóstico e a restauração verificam).
import { transacao, agoraISO } from "./database.js";
import { registrar } from "./historico.js";
import { normalizarTexto, exigirValido, ErroValidacao } from "../nucleo/validacao.js";
import { paraTexto, somar } from "../nucleo/dinheiro.js";
import { STATUS_META } from "../nucleo/metas.js";

const LOJAS = ["metas", "movimentosMeta", "historico"];
const ordem = { ativa: 0, concluida: 1, cancelada: 2 };

export async function listar() {
  const l = await transacao(["metas"], "readonly", (t) => t.metas.todos());
  return l.sort((a, b) => ordem[a.status] - ordem[b.status] || (a.dataObjetivo || "9999").localeCompare(b.dataObjetivo || "9999") || a.id - b.id);
}
export const obter = (id) => transacao(["metas"], "readonly", (t) => t.metas.obter(id));
export async function movimentos(metaId) {
  const l = await transacao(["movimentosMeta"], "readonly", (t) => t.movimentosMeta.porIndice("metaId", metaId));
  return l.sort((a, b) => (a.data < b.data ? 1 : a.data > b.data ? -1 : b.id - a.id));
}
export const todosMovimentos = () => transacao(["movimentosMeta"], "readonly", (t) => t.movimentosMeta.todos());

function campos(entrada, anterior) {
  return {
    nome: normalizarTexto(entrada.nome),
    valorObjetivo: entrada.valorObjetivo,
    dataInicio: entrada.dataInicio ?? anterior?.dataInicio,
    dataObjetivo: entrada.dataObjetivo || null,
    categoria: entrada.categoria,
    observacao: normalizarTexto(entrada.observacao, { multilinha: true }),
  };
}

/** Cria uma meta. `valorInicial` (o que já está guardado) vira a primeira movimentação. */
export async function criar(entrada) {
  const valorInicial = entrada.valorInicial ?? 0;
  if (!Number.isSafeInteger(valorInicial) || valorInicial < 0) throw new ErroValidacao("Valor já guardado inválido.");
  return transacao(LOJAS, "readwrite", async (t) => {
    const agora = agoraISO();
    const meta = { ...campos(entrada, null), valorAtual: valorInicial, status: "ativa", criadoEm: agora, atualizadoEm: agora };
    exigirValido("metas", { id: 1, ...meta }, "Meta");
    const id = await t.metas.adicionar(meta);
    if (valorInicial > 0) {
      const mv = { metaId: id, tipo: "aporte", valor: valorInicial, data: meta.dataInicio, observacao: "Valor já guardado ao criar a meta", criadoEm: agora };
      exigirValido("movimentosMeta", { id: 1, ...mv }, "Movimentação");
      await t.movimentosMeta.adicionar(mv);
    }
    await registrar(t, { entidade: "meta", entidadeId: id, acao: "criar", resumo: `Meta criada: ${meta.nome} · objetivo ${paraTexto(meta.valorObjetivo)} · guardado ${paraTexto(valorInicial)}`, depois: { ...meta, id } });
    return id;
  });
}

/** Altera nome, objetivo, datas, categoria e observação. O valor guardado não muda aqui (só por movimentação). */
export async function atualizar(id, entrada) {
  return transacao(LOJAS, "readwrite", async (t) => {
    const antes = await t.metas.obter(id);
    if (!antes) throw new ErroValidacao("Meta não encontrada.");
    const depois = { ...antes, ...campos(entrada, antes), atualizadoEm: agoraISO() };
    exigirValido("metas", depois, "Meta");
    await t.metas.salvar(depois);
    await registrar(t, { entidade: "meta", entidadeId: id, acao: "alterar", resumo: `Meta alterada: ${depois.nome}`, antes, depois });
  });
}

export async function alterarStatus(id, status) {
  if (!Object.hasOwn(STATUS_META, status)) throw new ErroValidacao("Situação inválida.");
  return transacao(LOJAS, "readwrite", async (t) => {
    const antes = await t.metas.obter(id);
    if (!antes) throw new ErroValidacao("Meta não encontrada.");
    if (antes.status === status) return;
    const depois = { ...antes, status, atualizadoEm: agoraISO() };
    await t.metas.salvar(depois);
    await registrar(t, { entidade: "meta", entidadeId: id, acao: "alterar", resumo: `Meta ${antes.nome}: ${STATUS_META[antes.status]} → ${STATUS_META[status]}`, antes, depois });
  });
}

/** Guarda (aporte) ou retira dinheiro de uma meta. Retirar mais do que está guardado é recusado (os dados não fechariam). */
export async function movimentar(id, { tipo, valor, data, observacao = "" }) {
  return transacao(LOJAS, "readwrite", async (t) => {
    const meta = await t.metas.obter(id);
    if (!meta) throw new ErroValidacao("Meta não encontrada.");
    const agora = agoraISO();
    const mv = { metaId: id, tipo, valor, data, observacao: normalizarTexto(observacao, { multilinha: true }), criadoEm: agora };
    exigirValido("movimentosMeta", { id: 1, ...mv }, "Movimentação");
    if (tipo === "retirada" && valor > meta.valorAtual) throw new ErroValidacao(`Não é possível retirar mais do que está guardado nesta meta (${paraTexto(meta.valorAtual)}).`);
    const depois = { ...meta, valorAtual: somar([meta.valorAtual, tipo === "aporte" ? valor : -valor]), atualizadoEm: agora };
    exigirValido("metas", depois, "Meta");
    const mvId = await t.movimentosMeta.adicionar(mv);
    await t.metas.salvar(depois);
    await registrar(t, { entidade: "movimentoMeta", entidadeId: mvId, acao: "criar", resumo: `${tipo === "aporte" ? "Guardado" : "Retirado"} ${paraTexto(valor)} na meta ${meta.nome} (agora ${paraTexto(depois.valorAtual)})`, antes: { valorAtual: meta.valorAtual }, depois: { ...mv, id: mvId, valorAtual: depois.valorAtual } });
    return mvId;
  });
}

/** Exclui a meta e suas movimentações, pedido pelo usuário. Tudo (meta + movimentações) fica guardado no histórico. */
export async function remover(id) {
  return transacao(LOJAS, "readwrite", async (t) => {
    const meta = await t.metas.obter(id);
    if (!meta) throw new ErroValidacao("Meta não encontrada.");
    const movs = await t.movimentosMeta.porIndice("metaId", id);
    for (const m of movs) await t.movimentosMeta.remover(m.id);
    await t.metas.remover(id);
    await registrar(t, { entidade: "meta", entidadeId: id, acao: "excluir", resumo: `Meta excluída: ${meta.nome} (tinha ${paraTexto(meta.valorAtual)} guardados, ${movs.length} movimentação(ões))`, antes: { ...meta, movimentos: movs } });
  });
}
