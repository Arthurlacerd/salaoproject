// Regras comuns de gravação de receitas e despesas (receitas.js e despesas.js configuram este repositório).
// Um lançamento é sempre gravado como o usuário informou: o sistema nunca recusa uma despesa por estar acima do
// orçamento, nunca a apaga e nunca altera o orçamento para esconder o excesso.
import { transacao, agoraISO, faixa } from "./database.js";
import { registrar } from "./historico.js";
import { normalizarTexto, exigirValido, ErroValidacao } from "../nucleo/validacao.js";
import { paraTexto } from "../nucleo/dinheiro.js";
import { dataBR } from "../nucleo/datas.js";

const ordemRecente = (a, b) => (a.data < b.data ? 1 : a.data > b.data ? -1 : b.id - a.id);

/**
 * @param {object} cfg
 * @param {"receitas"|"despesas"} cfg.loja
 * @param {"receita"|"despesa"} cfg.entidade   também é o tipo de categoria exigido
 * @param {string} cfg.rotulo                  "Receita" | "Despesa"
 * @param {string[]} cfg.lojasExtras           lojas lidas por `completar` na mesma transação
 * @param {(t, registro, anterior) => Promise<void>} [cfg.completar]  campos derivados (ex.: orçamento relacionado)
 */
export function repositorio({ loja, entidade, rotulo, lojasExtras = [], completar = null }) {
  const lojas = [...new Set([loja, "categorias", "historico", ...lojasExtras])];

  function montar(entrada, anterior) {
    const agora = agoraISO();
    const r = {
      ...(anterior || {}),
      descricao: normalizarTexto(entrada.descricao),
      valor: entrada.valor,
      categoriaId: Number(entrada.categoriaId),
      data: entrada.data,
      tipo: entrada.tipo,
      recorrente: !!entrada.recorrente,
      observacao: normalizarTexto(entrada.observacao, { multilinha: true }),
      criadoEm: anterior ? anterior.criadoEm : agora,
      atualizadoEm: agora,
    };
    return r;
  }
  async function conferirCategoria(t, r, anterior) {
    const c = await t.categorias.obter(r.categoriaId);
    if (!c || c.tipo !== entidade) throw new ErroValidacao(`Escolha uma categoria de ${entidade}.`);
    // categoria desativada: não aceita lançamentos novos, mas um lançamento antigo pode ser editado sem trocá-la
    if (!c.ativo && !(anterior && anterior.categoriaId === r.categoriaId)) throw new ErroValidacao(`A categoria "${c.nome}" está desativada. Reative-a em Configurações › Categorias ou escolha outra.`);
    return c;
  }
  const resumo = (r, c) => `${r.descricao} · ${paraTexto(r.valor)} · ${dataBR(r.data)} · ${c ? c.nome : "?"}`;

  return {
    /** Lançamentos com data entre inicio e fim (inclusive), mais recentes primeiro. */
    async listarPeriodo({ inicio, fim }) {
      const l = await transacao([loja], "readonly", (t) => t[loja].porIndice("data", faixa(inicio, fim)));
      return l.sort(ordemRecente);
    },
    async listarTodos() { return (await transacao([loja], "readonly", (t) => t[loja].todos())).sort(ordemRecente); },
    obter: (id) => transacao([loja], "readonly", (t) => t[loja].obter(id)),

    async criar(entrada) {
      return transacao(lojas, "readwrite", async (t) => {
        const r = montar(entrada, null);
        if (completar) await completar(t, r, null);
        exigirValido(loja, { ...r, id: 1 }, rotulo);
        const c = await conferirCategoria(t, r, null);
        const id = await t[loja].adicionar(r);
        await registrar(t, { entidade, entidadeId: id, acao: "criar", resumo: `${rotulo} criada: ${resumo(r, c)}`, depois: { ...r, id } });
        return id;
      });
    },

    async atualizar(id, entrada) {
      return transacao(lojas, "readwrite", async (t) => {
        const anterior = await t[loja].obter(id);
        if (!anterior) throw new ErroValidacao(`${rotulo} não encontrada (pode ter sido excluída).`);
        const r = montar(entrada, anterior);
        if (completar) await completar(t, r, anterior);
        exigirValido(loja, r, rotulo);
        const c = await conferirCategoria(t, r, anterior);
        await t[loja].salvar(r);
        await registrar(t, { entidade, entidadeId: id, acao: "alterar", resumo: `${rotulo} alterada: ${resumo(r, c)}`, antes: anterior, depois: r });
      });
    },

    /** Exclusão pedida pelo usuário (com confirmação na tela). O registro completo fica no histórico. */
    async remover(id) {
      return transacao(lojas, "readwrite", async (t) => {
        const anterior = await t[loja].obter(id);
        if (!anterior) throw new ErroValidacao(`${rotulo} não encontrada (pode ter sido excluída).`);
        const c = await t.categorias.obter(anterior.categoriaId);
        await t[loja].remover(id);
        await registrar(t, { entidade, entidadeId: id, acao: "excluir", resumo: `${rotulo} excluída: ${resumo(anterior, c)}`, antes: anterior });
      });
    },
  };
}
