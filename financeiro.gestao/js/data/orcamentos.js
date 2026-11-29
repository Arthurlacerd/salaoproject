// Orçamentos: um limite por categoria de despesa em cada mês financeiro (ano, mes, categoriaId — único).
// Toda definição, alteração ou remoção vai para o histórico com o valor anterior e o novo; isso vale também para
// meses passados (a tela pede confirmação antes). Nenhuma despesa é alterada quando um orçamento muda.
import { transacao, agoraISO } from "./database.js";
import { registrar } from "./historico.js";
import { normalizarTexto, exigirValido, ErroValidacao } from "../nucleo/validacao.js";
import { paraTexto } from "../nucleo/dinheiro.js";
import { rotuloMes, mesValido } from "../nucleo/datas.js";

const LOJAS = ["orcamentos", "categorias", "historico"];

export async function listarMes({ ano, mes }) {
  if (!mesValido({ ano, mes })) throw new ErroValidacao("Período inválido.");
  return transacao(["orcamentos"], "readonly", (t) => t.orcamentos.porIndice("mes", [ano, mes]));
}
export const listarTodos = () => transacao(["orcamentos"], "readonly", (t) => t.orcamentos.todos());

/** Define (cria ou altera) o limite de uma categoria num mês. Devolve o id do orçamento. */
export async function definir({ ano, mes, categoriaId, limite, observacao = "" }) {
  return transacao(LOJAS, "readwrite", async (t) => {
    const cat = await t.categorias.obter(Number(categoriaId));
    if (!cat || cat.tipo !== "despesa") throw new ErroValidacao("O orçamento precisa ser de uma categoria de despesa.");
    const existente = await t.orcamentos.umPorIndice("mesCategoria", [ano, mes, cat.id]);
    const agora = agoraISO();
    const reg = { ...(existente || {}), ano, mes, categoriaId: cat.id, limite, observacao: normalizarTexto(observacao, { multilinha: true }), criadoEm: existente ? existente.criadoEm : agora, atualizadoEm: agora };
    exigirValido("orcamentos", { id: 1, ...reg }, "Orçamento");
    const periodo = rotuloMes({ ano, mes });
    if (existente) {
      if (existente.limite === reg.limite && existente.observacao === reg.observacao) return existente.id;
      await t.orcamentos.salvar(reg);
      await registrar(t, { entidade: "orcamento", entidadeId: existente.id, acao: "alterar", resumo: `Orçamento de ${cat.nome} em ${periodo}: ${paraTexto(existente.limite)} → ${paraTexto(reg.limite)}`, antes: existente, depois: reg });
      return existente.id;
    }
    const id = await t.orcamentos.adicionar(reg);
    await registrar(t, { entidade: "orcamento", entidadeId: id, acao: "criar", resumo: `Orçamento de ${cat.nome} em ${periodo}: ${paraTexto(reg.limite)}`, depois: { ...reg, id } });
    return id;
  });
}

/** Remove o limite (a categoria passa a "sem orçamento" naquele mês). As despesas continuam como estão. */
export async function remover(id) {
  return transacao(LOJAS, "readwrite", async (t) => {
    const antes = await t.orcamentos.obter(id);
    if (!antes) throw new ErroValidacao("Orçamento não encontrado.");
    const cat = await t.categorias.obter(antes.categoriaId);
    await t.orcamentos.remover(id);
    await registrar(t, { entidade: "orcamento", entidadeId: id, acao: "excluir", resumo: `Orçamento removido: ${cat ? cat.nome : "?"} em ${rotuloMes(antes)} (era ${paraTexto(antes.limite)})`, antes });
  });
}

/**
 * Copia os limites de um mês para outro. Só cria os que ainda não existem no destino: nunca sobrescreve um limite
 * já definido. Devolve quantos foram criados.
 */
export async function copiarMes(origem, destino) {
  if (!mesValido(origem) || !mesValido(destino)) throw new ErroValidacao("Período inválido.");
  return transacao(LOJAS, "readwrite", async (t) => {
    const deOrigem = await t.orcamentos.porIndice("mes", [origem.ano, origem.mes]);
    const noDestino = new Set((await t.orcamentos.porIndice("mes", [destino.ano, destino.mes])).map((o) => o.categoriaId));
    let criados = 0;
    for (const o of deOrigem) {
      if (noDestino.has(o.categoriaId)) continue;
      const cat = await t.categorias.obter(o.categoriaId);
      if (!cat || !cat.ativo) continue; // categoria desativada não recebe orçamento novo
      const agora = agoraISO();
      const reg = { ano: destino.ano, mes: destino.mes, categoriaId: o.categoriaId, limite: o.limite, observacao: o.observacao, criadoEm: agora, atualizadoEm: agora };
      exigirValido("orcamentos", { id: 1, ...reg }, "Orçamento");
      const id = await t.orcamentos.adicionar(reg);
      await registrar(t, { entidade: "orcamento", entidadeId: id, acao: "criar", resumo: `Orçamento de ${cat.nome} em ${rotuloMes(destino)}: ${paraTexto(reg.limite)} (copiado de ${rotuloMes(origem)})`, depois: { ...reg, id } });
      criados++;
    }
    return criados;
  });
}
