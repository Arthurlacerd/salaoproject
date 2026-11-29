// Histórico de alterações (auditoria). Toda gravação do aplicativo registra aqui, NA MESMA TRANSAÇÃO, o que mudou:
// criação, alteração (com o antes e o depois), exclusão (com o registro excluído), restauração, migração.
// Assim nenhum valor financeiro muda sem deixar rastro, inclusive orçamentos de meses passados.
import { transacao, agoraISO, faixa } from "./database.js";
import { normalizarTexto, LIMITES } from "../nucleo/validacao.js";

export const ENTIDADES = {
  receita: "Receita", despesa: "Despesa", categoria: "Categoria", orcamento: "Orçamento", meta: "Meta",
  movimentoMeta: "Movimentação de meta", configuracao: "Configuração", backup: "Backup", sistema: "Sistema",
};
export const ACOES = {
  criar: "Criação", alterar: "Alteração", excluir: "Exclusão", restaurar: "Restauração", migrar: "Migração",
  exportar: "Exportação", copia: "Cópia de segurança",
};

const copiaSimples = (v) => (v == null ? null : JSON.parse(JSON.stringify(v)));

/** Registra uma entrada dentro da transação `t` (que precisa incluir a loja "historico"). */
export function registrar(t, { entidade, entidadeId = null, acao, resumo = "", antes = null, depois = null }) {
  if (!Object.hasOwn(ENTIDADES, entidade)) throw new Error(`Histórico: entidade desconhecida (${entidade})`);
  if (!Object.hasOwn(ACOES, acao)) throw new Error(`Histórico: ação desconhecida (${acao})`);
  const texto = normalizarTexto(resumo).slice(0, LIMITES.resumo).trim();
  return t.historico.adicionar({ quando: agoraISO(), entidade, entidadeId, acao, resumo: texto, antes: copiaSimples(antes), depois: copiaSimples(depois) });
}

/** Início/fim de um dia LOCAL (AAAA-MM-DD) como instante ISO UTC — o mesmo formato gravado em "quando". */
function instanteLocal(data, fimDoDia) {
  const [a, m, d] = data.split("-").map(Number);
  return (fimDoDia ? new Date(a, m - 1, d, 23, 59, 59, 999) : new Date(a, m - 1, d, 0, 0, 0, 0)).toISOString();
}

/** Entradas mais recentes primeiro, com filtros opcionais de entidade e período (datas AAAA-MM-DD locais, inclusive). */
export async function listar({ entidade = null, de = null, ate = null, limite = 300 } = {}) {
  const linhas = await transacao(["historico"], "readonly", (t) =>
    de || ate ? t.historico.porIndice("quando", faixa(de ? instanteLocal(de, false) : "0000", ate ? instanteLocal(ate, true) : "9999")) : t.historico.todos());
  const filtradas = entidade ? linhas.filter((h) => h.entidade === entidade) : linhas;
  return filtradas.sort((a, b) => (a.quando < b.quando ? 1 : a.quando > b.quando ? -1 : b.id - a.id)).slice(0, limite);
}

/** Diferenças entre dois registros (campo, antes, depois), para mostrar uma alteração. */
export function diferencas(antes, depois) {
  if (!antes || !depois) return [];
  const campos = new Set([...Object.keys(antes), ...Object.keys(depois)]);
  const ignorar = new Set(["atualizadoEm", "criadoEm"]);
  return [...campos].filter((c) => !ignorar.has(c) && JSON.stringify(antes[c]) !== JSON.stringify(depois[c])).map((c) => ({ campo: c, antes: antes[c], depois: depois[c] }));
}
