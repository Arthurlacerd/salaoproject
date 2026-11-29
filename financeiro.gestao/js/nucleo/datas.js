// Datas do FINANCEIRO.GESTÃO: sempre texto "AAAA-MM-DD" (data do calendário, sem hora e sem fuso).
// Toda conta de mês é feita com números inteiros sobre o texto, então o resultado não depende do fuso horário.
//
// MÊS FINANCEIRO: o usuário escolhe o dia em que o mês começa (1 a 28). Com início no dia 5, "Novembro/2026" vai de
// 05/11/2026 a 04/12/2026, e 04/11/2026 pertence a "Outubro/2026". Com início no dia 1, é o mês do calendário.

export const ANO_MIN = 1970;
export const ANO_MAX = 2099;
export const DIA_INICIO_MAX = 28; // até 28 para todo mês ter o dia de início (fevereiro)
export const NOMES_MESES = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];

const RE_DATA = /^(\d{4})-(\d{2})-(\d{2})$/;
const RE_MES = /^(\d{4})-(0[1-9]|1[0-2])$/;
const p2 = (n) => String(n).padStart(2, "0");

/** Dias do mês (mes de 1 a 12). */
export function diasNoMes(ano, mes) {
  return [31, (ano % 4 === 0 && ano % 100 !== 0) || ano % 400 === 0 ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][mes - 1];
}

/** "AAAA-MM-DD" existente no calendário, com ano entre ANO_MIN e ANO_MAX. Recusa 31/02, 2026-13-01, "29/11/2026"… */
export function dataValida(s) {
  const m = typeof s === "string" ? RE_DATA.exec(s) : null;
  if (!m) return false;
  const ano = +m[1], mes = +m[2], dia = +m[3];
  return ano >= ANO_MIN && ano <= ANO_MAX && mes >= 1 && mes <= 12 && dia >= 1 && dia <= diasNoMes(ano, mes);
}

export const montarData = (ano, mes, dia) => `${ano}-${p2(mes)}-${p2(dia)}`;

/** Partes de uma data válida (lança erro se inválida — nunca calcula sobre uma data impossível). */
export function partes(s) {
  if (!dataValida(s)) throw new RangeError(`Data inválida: ${String(s)}`);
  const m = RE_DATA.exec(s);
  return { ano: +m[1], mes: +m[2], dia: +m[3] };
}

/** Data de hoje no fuso do aparelho (nunca toISOString, que é UTC e erra a data à noite no Brasil). */
export function hojeISO(agora = new Date()) {
  return montarData(agora.getFullYear(), agora.getMonth() + 1, agora.getDate());
}

/** Instante atual em ISO UTC ("2026-11-29T21:30:00.000Z") — usado em criadoEm, atualizadoEm e no histórico. */
export const agoraISO = (agora = new Date()) => agora.toISOString();

export const ehDiaInicio = (d) => Number.isInteger(d) && d >= 1 && d <= DIA_INICIO_MAX;

/** {ano, mes} válido (mes de 1 a 12, ano no intervalo aceito). */
export function mesValido(m) {
  return !!m && Number.isInteger(m.ano) && Number.isInteger(m.mes) && m.ano >= ANO_MIN && m.ano <= ANO_MAX && m.mes >= 1 && m.mes <= 12;
}

/** Soma n meses a {ano, mes} (n pode ser negativo). */
export function somarMeses({ ano, mes }, n) {
  const t = ano * 12 + (mes - 1) + n;
  return { ano: Math.floor(t / 12), mes: (((t % 12) + 12) % 12) + 1 };
}

/** Diferença em meses (a - b): positivo se a é depois de b. */
export const diferencaMeses = (a, b) => (a.ano * 12 + a.mes) - (b.ano * 12 + b.mes);
export const mesmoMes = (a, b) => !!a && !!b && a.ano === b.ano && a.mes === b.mes;

/** Mês financeiro ao qual uma data pertence, dado o dia de início do mês. */
export function mesFinanceiro(data, diaInicio = 1) {
  if (!ehDiaInicio(diaInicio)) throw new RangeError(`Dia de início do mês inválido: ${String(diaInicio)}`);
  const { ano, mes, dia } = partes(data);
  return dia >= diaInicio ? { ano, mes } : somarMeses({ ano, mes }, -1);
}

/** Primeiro e último dia (inclusive) de um mês financeiro. */
export function intervaloMes({ ano, mes }, diaInicio = 1) {
  if (!ehDiaInicio(diaInicio)) throw new RangeError(`Dia de início do mês inválido: ${String(diaInicio)}`);
  const inicio = montarData(ano, mes, diaInicio);
  if (diaInicio === 1) return { inicio, fim: montarData(ano, mes, diasNoMes(ano, mes)) };
  const prox = somarMeses({ ano, mes }, 1);
  return { inicio, fim: montarData(prox.ano, prox.mes, diaInicio - 1) };
}

/** A data está dentro do intervalo (inclusive)? Comparação de texto "AAAA-MM-DD" = ordem cronológica. */
export const dentroDoIntervalo = (data, { inicio, fim }) => data >= inicio && data <= fim;

/** {ano, mes} -> "2026-11" (usado na URL e como chave). */
export const chaveMes = ({ ano, mes }) => `${ano}-${p2(mes)}`;

/** "2026-11" -> {ano, mes}; qualquer outra coisa (inclusive texto adulterado na URL) -> null. */
export function lerChaveMes(s) {
  const m = typeof s === "string" ? RE_MES.exec(s) : null;
  if (!m) return null;
  const r = { ano: +m[1], mes: +m[2] };
  return mesValido(r) ? r : null;
}

export const nomeMes = (mes) => NOMES_MESES[mes - 1];
/** {ano:2026, mes:11} -> "Novembro/2026" */
export const rotuloMes = ({ ano, mes }) => `${nomeMes(mes)}/${ano}`;
/** "2026-11-29" -> "29/11/2026" */
export const dataBR = (s) => (dataValida(s) ? s.split("-").reverse().join("/") : "—");
/** "2026-11-29" -> "29/11" */
export const diaMesBR = (s) => (dataValida(s) ? `${s.slice(8, 10)}/${s.slice(5, 7)}` : "—");

/** Instante ISO -> "29/11/2026 18:30" no fuso do aparelho. */
export function dataHoraBR(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return `${p2(d.getDate())}/${p2(d.getMonth() + 1)}/${d.getFullYear()} ${p2(d.getHours())}:${p2(d.getMinutes())}`;
}

/** É um instante ISO UTC válido, como os gravados por agoraISO()? */
export function instanteValido(s) {
  return typeof s === "string" && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?Z$/.test(s) && !Number.isNaN(new Date(s).getTime());
}
