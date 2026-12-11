// Salão.gestão — dados de teste do B8 (11.12.0): um dia cheio de salão, com um atendimento em CADA situação que os cartões
// da agenda mostram, mais duas pendências de dias anteriores. Gravados pelas funções do próprio app (mesmas regras de
// validação, conflito de horário e pagamento). Usado por tests/e2e/fase1_b8_hierarquia.test.js e
// tools/visual/medir_b8.mjs. (Arquivo auxiliar: o nome começa com "_" e não termina em .test.js, então não roda sozinho.)
export const HOJE_B8 = "2026-12-10";
/** Relógio dos testes: 10:40 de quinta-feira — há atendimento realizado, em andamento, próximo e futuro. */
export const AGORA_B8 = HOJE_B8 + "T10:40:00-03:00";

/** Grava o dia e devolve os ids por apelido (veja a lista abaixo). */
export async function semearDiaB8(page, hoje = HOJE_B8) {
  return page.evaluate(async (h) => {
    const Cli = await import("./js/data/clientes.js"), Ag = await import("./js/data/agenda.js"), Fin = await import("./js/data/financeiro.js"), Srv = await import("./js/data/servicos.js");
    for (const [nome, categoria, duracao_min, preco_centavos] of [["Mechas com tratamento", "Cabelo", 60, 125000], ["Corte feminino", "Cabelo", 60, 22000], ["Escova modelada", "Cabelo", 60, 9000], ["Manicure e pedicure", "Unhas", 60, 6000], ["Coloração completa", "Cabelo", 120, 32000], ["Design de sobrancelhas", "Estética facial", 60, 4500]])
      await Srv.salvar({ nome, categoria, duracao_min, preco_centavos, ativo: true });
    const c = {}; for (const [k, nome, telefone, nasc] of [["ana", "Ana Paula Ferreira de Albuquerque", "(11) 98877-1122"], ["bia", "Beatriz Santos", "(11) 97766-2233"], ["carla", "Carla Mendes", "(11) 96655-3344"],
      ["dani", "Daniela Rocha", "(11) 95544-4455"], ["edu", "Eduarda Lima", "(11) 94433-5566"], ["fer", "Fernanda Souza", "(11) 93322-6677"], ["gabi", "Gabriela Nunes", "(11) 92211-7788"], ["helena", "Helena Prado", "(11) 91100-8899", "1990-12-10"]])
      c[k] = await Cli.salvar({ nome, telefone, data_nascimento: nasc || null });
    const novo = (k, data, hora, servico, dur, valor) => Ag.salvar({ cliente_id: c[k], data, horario_agendado: hora, duracao_min: dur, servico, valor_centavos: valor, forma_pagamento: "Pix" });
    const ir = async (id, ...st) => { for (const s of st) await Ag.mudarStatus(id, s); return id; };
    const ids = {};
    ids.falta = await ir(await novo("gabi", h, "07:00", "Design de sobrancelhas", 60, 4500), "Falta");                                          // Falta
    ids.pago = await ir(await novo("ana", h, "08:00", "Mechas com tratamento", 60, 125000), "Confirmado", "Em atendimento", "Realizado");   // Realizado, pago (VIP)
    await Fin.registrarPagamento(ids.pago, "recebimento", 125000, "Crédito", h);
    ids.parcial = await ir(await novo("bia", h, "09:00", "Corte feminino", 60, 22000), "Confirmado", "Em atendimento", "Realizado");        // Realizado, parcial: Receber
    await Fin.registrarPagamento(ids.parcial, "recebimento", 5000, "Pix", h);
    ids.andamento = await ir(await novo("carla", h, "10:00", "Escova modelada", 60, 9000), "Confirmado", "Em atendimento");                 // Em atendimento: Concluir
    ids.confirmado = await ir(await novo("dani", h, "11:00", "Manicure e pedicure", 60, 6000), "Confirmado");                               // Confirmado (o próximo)
    ids.agendado = await novo("edu", h, "13:00", "Coloração completa", 120, 32000);                                                          // Agendado
    ids.cancelado = await ir(await novo("fer", h, "15:00", "Corte feminino", 60, 22000), "Cancelado");                                       // Cancelado
    ids.encaixe = await Ag.registrarEncaixe({ cliente_id: c.helena, data: h, servico: "Escova modelada", valor_centavos: 9000, inicio_real: "09:30", fim_real: "10:00" }); // encaixe já concluído, sem pagamento
    ids.pendAgendado = await novo("helena", "2026-12-08", "14:00", "Corte feminino", 60, 22000);                                              // pendência: Agendado no passado
    ids.pendConfirmado = await ir(await novo("bia", "2026-12-09", "17:00", "Escova modelada", 60, 9000), "Confirmado");                      // pendência: Confirmado no passado
    await Fin.salvarDespesa({ descricao: "Produtos de coloração", categoria: "Produtos e materiais", data: h, valor_centavos: 4800, forma_pagamento: "Pix" });
    return ids;
  }, hoje);
}
