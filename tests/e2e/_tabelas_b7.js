// Salão.gestão — dados de teste do B7 (11.11.0): preenchem as SEIS tabelas da auditoria (Clientes, Serviços, Financeiro ›
// Recebimentos, Despesas, Usuários e Integridade dos dados) com conteúdo realista e longo (nome composto, tags, valores de
// quatro dígitos, estorno, ações de duas palavras). Gravados pelas funções do próprio app; os registros com data
// inválida da Integridade são gravados direto no banco (como uma versão antiga poderia ter deixado), igual a
// tests/e2e/integridade.test.js. Usado por tests/e2e/fase0_ux.test.js e tools/visual/medir_tabelas.mjs.
// (Arquivo auxiliar: o nome começa com "_" e não termina em .test.js, então não roda sozinho como teste.)
export const HOJE_B7 = "2026-12-10";

/** As seis tabelas: rota, texto do cabeçalho da coluna de valor (null = a tabela não tem) e se as linhas têm ações. */
export const TABELAS_B7 = [
  { rota: "clientes", valor: "Total recebido", acoes: true },
  { rota: "servicos", valor: "Preço", acoes: true },
  { rota: "financeiro?p=ano&aba=recebimentos", valor: "Valor", acoes: false }, // só consulta: a tabela não tem ações
  { rota: "despesas", valor: "Valor", acoes: true },
  { rota: "usuarios", valor: null, acoes: true },                             // sem coluna de valor
  { rota: "integridade", valor: "Valor gravado", acoes: true },
];

/** Uma usuária de recepção (a linha da administradora não tem ações) e dois registros antigos com data inválida. */
export async function semearExtrasB7(page) {
  await page.evaluate(async () => {
    const U = await import("./js/data/usuarios.js"), D = await import("./js/data/database.js"), agora = "2026-11-20 10:00:00";
    await U.criar({ nome: "Joana Recepção de Oliveira", usuario: "joana.recepcao", perfil: "recepcao", senha: "senha-de-teste-123" });
    await D.transacao(["clientes", "despesas"], "readwrite", async (t) => {
      await t.clientes.adicionar({ nome: "Separador Errado", telefone: "(11) 95555-1212", data_nascimento: "1990/05/17", criado_em: agora });
      await t.despesas.adicionar({ descricao: "Despesa antiga", categoria: "Outras despesas", data: "ontem", valor_centavos: 990, forma_pagamento: "Pix", criado_em: agora });
    });
  });
}

/** Conjunto completo usado pela ferramenta de medição. */
export async function semearTabelas(page, hoje = HOJE_B7) {
  await page.evaluate(async (h) => {
    const Cli = await import("./js/data/clientes.js"), Ag = await import("./js/data/agenda.js"), Fin = await import("./js/data/financeiro.js"), Srv = await import("./js/data/servicos.js");
    for (const [nome, categoria, duracao_min, preco_centavos] of [["Coloração completa com tonalizante", "Cabelo", 120, 22000], ["Corte feminino", "Cabelo", 60, 9000], ["Design de sobrancelhas", "Estética facial", 30, 4000], ["Manicure", "Unhas", 40, 3500]]) await Srv.salvar({ nome, categoria, duracao_min, preco_centavos, ativo: true });
    const ids = []; for (const [nome, telefone] of [["Ana Paula Ferreira de Albuquerque", "(11) 98877-1122"], ["Beatriz Santos", "(11) 97766-2233"], ["Carla Mendes", "(11) 96655-3344"]]) ids.push(await Cli.salvar({ nome, telefone }));
    const novo = (c, d, hr, v) => Ag.salvar({ cliente_id: ids[c], data: d, horario_agendado: hr, duracao_min: 60, servico: "Coloração completa com tonalizante", valor_centavos: v, forma_pagamento: "Pix" });
    const feito = async (id) => { for (const s of ["Confirmado", "Em atendimento", "Realizado"]) await Ag.mudarStatus(id, s); };
    let a = await novo(0, h, "08:00", 125000); await feito(a); await Fin.registrarPagamento(a, "recebimento", 125000, "Crédito", h);
    a = await novo(1, h, "10:00", 22000); await feito(a); await Fin.registrarPagamento(a, "recebimento", 5000, "Pix", h); await Fin.registrarPagamento(a, "estorno", 1000, "Pix", h);
    a = await novo(2, "2026-12-03", "15:00", 9000); await feito(a); await Fin.registrarPagamento(a, "recebimento", 9000, "Dinheiro", "2026-12-03");
    for (const [descricao, categoria, data, v] of [["Produtos de coloração e descolorante", "Produtos e materiais", h, 148000], ["Aluguel do salão em dezembro", "Aluguel", "2026-12-05", 250000]]) await Fin.salvarDespesa({ descricao, categoria, data, valor_centavos: v, forma_pagamento: "Pix" });
  }, hoje);
  await semearExtrasB7(page);
}
