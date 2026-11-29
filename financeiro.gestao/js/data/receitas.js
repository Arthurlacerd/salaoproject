// Receitas: salário, renda extra, freelance, transferência recebida, outras.
// tipo: "recebida" (entra no saldo) ou "prevista" (ainda vai entrar: aparece como "a receber").
// recorrente: marca informativa na V1 (a geração automática de lançamentos recorrentes fica para uma próxima versão).
import { repositorio } from "./lancamentos.js";
import { transacao } from "./database.js";

const repo = repositorio({ loja: "receitas", entidade: "receita", rotulo: "Receita" });
export const { listarPeriodo, listarTodos, obter, criar, atualizar, remover } = repo;

/** Marca uma receita prevista como recebida (mantém todo o resto; vai para o histórico como alteração). */
export async function marcarRecebida(id) {
  const r = await transacao(["receitas"], "readonly", (t) => t.receitas.obter(id));
  if (!r) throw new Error("Receita não encontrada.");
  if (r.tipo === "recebida") return;
  await atualizar(id, { ...r, tipo: "recebida" });
}
