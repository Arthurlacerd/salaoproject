// Conjunto de dados SINTÉTICO e válido (formato gravado no banco), para os testes de validação e backup.
// Nenhum dado real: nomes e valores inventados.
export const T = "2026-11-29T12:00:00.000Z";
export function dadosValidos() {
  const cat = (id, nome, tipo, icone, ordem) => ({ id, nome, tipo, ativo: true, icone, ordem, criadoEm: T, atualizadoEm: T });
  return {
    categorias: [cat(1, "Gasolina", "despesa", "⛽", 0), cat(2, "Alimentação", "despesa", "🍔", 1), cat(3, "Salário", "receita", "💼", 2)],
    receitas: [{ id: 1, descricao: "Salário de novembro", valor: 200000, categoriaId: 3, data: "2026-11-05", tipo: "recebida", recorrente: true, observacao: "", criadoEm: T, atualizadoEm: T }],
    despesas: [
      { id: 1, descricao: "Posto", valor: 30000, categoriaId: 1, data: "2026-11-10", tipo: "variavel", recorrente: false, observacao: "", orcamentoRelacionado: 1, criadoEm: T, atualizadoEm: T },
      { id: 2, descricao: "Almoço", valor: 3590, categoriaId: 2, data: "2026-11-11", tipo: "variavel", recorrente: false, observacao: "com nota\nfiscal", orcamentoRelacionado: null, criadoEm: T, atualizadoEm: T },
    ],
    orcamentos: [{ id: 1, ano: 2026, mes: 11, categoriaId: 1, limite: 29000, observacao: "", criadoEm: T, atualizadoEm: T }],
    metas: [{ id: 1, nome: "Reserva de emergência", valorObjetivo: 600000, valorAtual: 180000, dataInicio: "2026-01-01", dataObjetivo: "2027-06-30", categoria: "reserva", status: "ativa", observacao: "", criadoEm: T, atualizadoEm: T }],
    movimentosMeta: [
      { id: 1, metaId: 1, tipo: "aporte", valor: 200000, data: "2026-01-01", observacao: "Valor inicial", criadoEm: T },
      { id: 2, metaId: 1, tipo: "retirada", valor: 20000, data: "2026-06-01", observacao: "", criadoEm: T },
    ],
    historico: [{ id: 1, quando: T, entidade: "despesa", entidadeId: 1, acao: "criar", resumo: "Despesa criada", antes: null, depois: { valor: 30000 } }],
    configuracoes: [{ chave: "moeda", valor: "BRL" }, { chave: "diaInicioMes", valor: 1 }, { chave: "percentualAlerta", valor: 80 }, { chave: "saldoInicial", valor: 0 }, { chave: "lembreteBackupDias", valor: 7 }],
  };
}
