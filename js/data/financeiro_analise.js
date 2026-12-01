// Agregações puras do painel financeiro analítico (11.7.0).
// Recebimentos são reconhecidos pela data do lançamento; despesas pela data da despesa;
// frequência e ticket médio usam a data e o valor do atendimento realizado.
const DIAS = ["Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado", "Domingo"];
const DIA = 86400000;

function dataISO(valor) {
  if (typeof valor !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(valor)) return null;
  const [ano, mes, dia] = valor.split("-").map(Number);
  const d = new Date(Date.UTC(ano, mes - 1, dia));
  return d.getUTCFullYear() === ano && d.getUTCMonth() === mes - 1 && d.getUTCDate() === dia ? d : null;
}
function iso(d) {
  return [d.getUTCFullYear(), String(d.getUTCMonth() + 1).padStart(2, "0"), String(d.getUTCDate()).padStart(2, "0")].join("-");
}
function somarDias(d, n) { return new Date(d.getTime() + n * DIA); }
function inicioSemana(d) { return somarDias(d, -((d.getUTCDay() + 6) % 7)); }
function inicioMes(d) { return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1)); }
function proximoMes(d) { return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1)); }
function chave(d, agrupamento) {
  if (agrupamento === "dia") return iso(d);
  if (agrupamento === "semana") return iso(inicioSemana(d));
  return iso(inicioMes(d));
}
function centavos(valor) { return Number.isSafeInteger(valor) && valor > 0 ? valor : 0; }
function dentro(data, de, ate) { return !!data && data >= de && data <= ate; }
function labelData(d) { return iso(d).slice(8, 10) + "/" + iso(d).slice(5, 7); }

export function intervaloAnterior(de, ate) {
  const inicio = dataISO(de), fim = dataISO(ate);
  if (!inicio || !fim || inicio > fim) throw new Error("Informe um período válido.");
  const quantidade = Math.round((fim.getTime() - inicio.getTime()) / DIA) + 1;
  const anteriorAte = somarDias(inicio, -1);
  const anteriorDe = somarDias(anteriorAte, -(quantidade - 1));
  return { de: iso(anteriorDe), ate: iso(anteriorAte) };
}

export function agruparFinanceiro({ de, ate, atendimentos = [], pagamentos = [], despesas = [], agrupamento = "dia" } = {}) {
  const inicio = dataISO(de), fim = dataISO(ate);
  if (!inicio || !fim || inicio > fim) throw new Error("Informe um período válido.");
  if (!["dia", "semana", "mes"].includes(agrupamento)) throw new Error("Agrupamento financeiro inválido.");

  const mapa = new Map();
  for (let cursor = agrupamento === "dia" ? inicio : agrupamento === "semana" ? inicioSemana(inicio) : inicioMes(inicio); cursor <= fim;) {
    const brutoFim = agrupamento === "dia" ? cursor : agrupamento === "semana" ? somarDias(cursor, 6) : somarDias(proximoMes(cursor), -1);
    const a = cursor < inicio ? inicio : cursor;
    const b = brutoFim > fim ? fim : brutoFim;
    const id = iso(cursor);
    const label = agrupamento === "dia" ? labelData(cursor)
      : agrupamento === "semana" ? labelData(a) + "–" + labelData(b)
      : String(cursor.getUTCMonth() + 1).padStart(2, "0") + "/" + cursor.getUTCFullYear();
    mapa.set(id, { inicio: iso(a), fim: iso(b), label, recebidoBruto: 0, estornos: 0, despesas: 0, atendimentos: 0, realizados: 0 });
    cursor = agrupamento === "dia" ? somarDias(cursor, 1) : agrupamento === "semana" ? somarDias(cursor, 7) : proximoMes(cursor);
  }

  const pagamentosPeriodo = [];
  let recebidoBruto = 0, estornos = 0;
  const formas = new Map();
  for (const p of Array.isArray(pagamentos) ? pagamentos : []) {
    const dt = dataISO(p?.data);
    if (!dentro(dt && iso(dt), de, ate)) continue;
    const valor = centavos(p.valor_centavos);
    if (!valor || !["recebimento", "estorno"].includes(p.tipo)) continue;
    pagamentosPeriodo.push(p);
    const b = mapa.get(chave(dt, agrupamento));
    if (!b) continue;
    if (p.tipo === "recebimento") {
      recebidoBruto += valor;
      b.recebidoBruto += valor;
      const forma = typeof p.forma_pagamento === "string" && p.forma_pagamento.trim() ? p.forma_pagamento.trim() : "Não informado";
      formas.set(forma, (formas.get(forma) || 0) + valor);
    } else {
      estornos += valor;
      b.estornos += valor;
    }
  }

  let totalDespesas = 0;
  const categorias = new Map();
  for (const d of Array.isArray(despesas) ? despesas : []) {
    const dt = dataISO(d?.data);
    if (!dentro(dt && iso(dt), de, ate)) continue;
    const valor = centavos(d.valor_centavos);
    if (!valor) continue;
    totalDespesas += valor;
    const b = mapa.get(chave(dt, agrupamento));
    if (b) b.despesas += valor;
    const categoria = typeof d.categoria === "string" && d.categoria.trim() ? d.categoria.trim() : "Outras despesas";
    categorias.set(categoria, (categorias.get(categoria) || 0) + valor);
  }

  let totalAtendimentos = 0, realizados = 0, cancelados = 0, faltas = 0, valorRealizado = 0;
  const frequencia = Array(7).fill(0);
  let pendentes = 0, aReceber = 0;
  for (const a of Array.isArray(atendimentos) ? atendimentos : []) {
    const valor = centavos(a.valor_centavos);
    const recebido = centavos(a.valor_recebido_centavos);
    if (["Realizado", "A classificar"].includes(a.status_atendimento) && ["Pendente", "Parcial"].includes(a.status_pagamento) && valor > recebido) {
      pendentes++;
      aReceber += valor - recebido;
    }
    const dt = dataISO(a?.data);
    if (!dentro(dt && iso(dt), de, ate)) continue;
    totalAtendimentos++;
    const b = mapa.get(chave(dt, agrupamento));
    if (b) b.atendimentos++;
    if (a.status_atendimento === "Cancelado") cancelados++;
    if (a.status_atendimento === "Falta") faltas++;
    if (a.status_atendimento === "Realizado") {
      realizados++;
      valorRealizado += valor;
      frequencia[(dt.getUTCDay() + 6) % 7]++;
      if (b) b.realizados++;
    }
  }

  const serie = [...mapa.values()].map((b) => {
    const recebidoLiquido = b.recebidoBruto - b.estornos;
    return { ...b, recebidoLiquido, resultado: recebidoLiquido - b.despesas };
  });
  return {
    de, ate, agrupamento,
    recebidoBruto, estornos, recebidoLiquido: recebidoBruto - estornos,
    despesas: totalDespesas, resultado: recebidoBruto - estornos - totalDespesas,
    atendimentos: totalAtendimentos, realizados, cancelados, faltas,
    ticketMedio: realizados ? Math.round(valorRealizado / realizados) : 0,
    pendentes, aReceber,
    porForma: [...formas].map(([label, valor]) => ({ label, valor })).sort((a, b) => b.valor - a.valor),
    porCategoria: [...categorias].map(([label, valor]) => ({ label, valor })).sort((a, b) => b.valor - a.valor),
    frequenciaSemana: DIAS.map((dia, i) => ({ dia, atendimentos: frequencia[i] })),
    serie, pagamentos: pagamentosPeriodo
  };
}
