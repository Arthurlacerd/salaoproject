// 11.5 (B1) — edição concorrente sem estrutura nova. A "versão" de um registro é o JSON canônico dos campos que a TELA
// DE EDIÇÃO grava. O formulário guarda a versão que leu; a gravação recalcula a versão do registro DENTRO da transação e
// recusa se mudou. Nada novo é gravado (sem campo, índice ou schema novo): a 11.4.0 lê tudo igual.
// Ficam de fora, de propósito: situação e pagamento (mudam por outros fluxos e não são conflito), usuários,
// configurações e os botões de ativar/desativar (semântica diferente).
import { canonico } from "./formatos_backup.js";

export const CAMPOS_EDICAO = {
  clientes: ["nome", "telefone", "data_nascimento", "observacoes", "preferencias"],
  atendimentos: ["cliente_id", "data", "horario_agendado", "duracao_min", "servico", "servico_id", "valor_centavos", "forma_pagamento", "observacoes", "inicio_real", "fim_real"], // 11.8: horários reais do encaixe
  despesas: ["descricao", "categoria", "data", "valor_centavos", "forma_pagamento", "observacoes"],
  servicos: ["nome", "categoria", "descricao", "duracao_min", "preco_centavos", "ativo"],
};

/** Versão de um registro (fonte única: usada ao montar o formulário e ao gravar). Ausente e null contam igual. */
export function versaoDoRegistro(store, r) {
  const o = {}; for (const k of CAMPOS_EDICAO[store]) o[k] = r == null || r[k] === undefined ? null : r[k];
  return canonico(o);
}

export const MSG_CONFLITO = "Este registro foi alterado em outra aba. Nada foi salvo.";
export const MSG_EXCLUIDO = "Este registro foi excluído em outra aba. Nada foi salvo.";
export function erroConflito(excluido = false) { const e = new Error(excluido ? MSG_EXCLUIDO : MSG_CONFLITO); e.codigo = "CONFLITO_EDICAO"; return e; }

/** Chamada DENTRO da transação de gravação, com o registro atual. Sem versaoLida (uso interno ou antigo): não confere. */
export function conferirVersao(store, atual, versaoLida) {
  if (versaoLida == null) return;
  if (!atual) throw erroConflito(true);
  if (versaoDoRegistro(store, atual) !== versaoLida) throw erroConflito(false);
}
