// Valores monetários do FINANCEIRO.GESTÃO.
//
// REGRA: todo valor é um INTEIRO em CENTAVOS (R$ 10,50 = 1050). Somas, diferenças e comparações são feitas
// com inteiros; o ponto flutuante nunca participa de uma conta financeira. Só a interface converte para reais,
// e apenas para exibir. Este módulo não acessa DOM nem banco: é testado diretamente no Node.

/** Maior valor aceito: R$ 999.999.999,99 (bem abaixo de Number.MAX_SAFE_INTEGER, então somas continuam exatas). */
export const MAX_CENTAVOS = 99_999_999_999;

/** É um inteiro seguro de centavos dentro dos limites? (`negativo` permite valores < 0; `zero` permite 0) */
export function ehCentavos(v, { negativo = false, zero = true } = {}) {
  if (!Number.isSafeInteger(v)) return false;
  if (v < 0 && !negativo) return false;
  if (v === 0 && !zero) return false;
  return Math.abs(v) <= MAX_CENTAVOS;
}

const PADROES = [
  // pt-BR com ponto de milhar: "2.000", "2.000,5", "1.234.567,89"
  { re: /^\d{1,3}(\.\d{3})+(,\d{1,2})?$/, milhar: ".", decimal: "," },
  // pt-BR com espaço de milhar: "1 234,56"
  { re: /^\d{1,3}( \d{3})+(,\d{1,2})?$/, milhar: " ", decimal: "," },
  // sem milhar, vírgula decimal: "2000", "2000,5", "0,10"
  { re: /^\d+(,\d{1,2})?$/, milhar: null, decimal: "," },
  // ponto decimal com 1 ou 2 casas: "10.5", "10.50" (sem ambiguidade com o milhar, que tem 3 dígitos)
  { re: /^\d+\.\d{1,2}$/, milhar: null, decimal: "." },
];

/**
 * Converte o texto digitado em centavos (inteiro). Devolve NaN quando o texto não é um valor válido.
 * Aceita "2000", "2.000,00", "R$ 1.234,56", "0,5", "10.50" e espaço como separador de milhar.
 * Recusa negativos, mais de 2 casas decimais, notação científica, formatos ambíguos ("1,234.56") e valores
 * acima de MAX_CENTAVOS. A conversão é feita sobre os dígitos do texto, sem ponto flutuante.
 */
export function paraCentavos(texto) {
  // Um número recebido aqui é tratado como o texto que ele vira: 10 -> "10" (R$ 10,00); 0.1 + 0.2 -> NaN.
  const t = String(texto ?? "").trim().replace(/[  ]/g, " ").replace(/^R\$\s*/i, "").trim();
  if (!t) return NaN;
  const p = PADROES.find((x) => x.re.test(t));
  if (!p) return NaN;
  const semMilhar = p.milhar ? t.split(p.milhar).join("") : t;
  const [inteiro, fracao = ""] = semMilhar.split(p.decimal);
  const digitos = inteiro.replace(/^0+(?=\d)/, "");
  if (digitos.length > 9) return NaN; // acima de R$ 999.999.999
  const centavos = Number(digitos) * 100 + Number(fracao.padEnd(2, "0"));
  return ehCentavos(centavos) ? centavos : NaN;
}

/** Centavos -> texto para um campo de edição, sem símbolo: 123456 -> "1.234,56". Só inteiros. */
export function paraTexto(c) {
  if (!Number.isSafeInteger(c)) return "";
  const neg = c < 0, a = Math.abs(c), resto = a % 100, reais = (a - resto) / 100;
  return (neg ? "-" : "") + String(reais).replace(/\B(?=(\d{3})+(?!\d))/g, ".") + "," + String(resto).padStart(2, "0");
}

const formatadores = new Map();
/** Centavos -> moeda para exibir ("R$ 1.234,56"). A divisão por 100 acontece só aqui, para exibição. */
export function formatar(c, moeda = "BRL") {
  if (!Number.isSafeInteger(c)) return "—";
  let f = formatadores.get(moeda);
  if (!f) {
    f = new Intl.NumberFormat("pt-BR", { style: "currency", currency: moeda, minimumFractionDigits: 2, maximumFractionDigits: 2 });
    formatadores.set(moeda, f);
  }
  return f.format(c / 100);
}

/** Igual a formatar(), com sinal explícito: "+R$ 10,00" / "−R$ 10,00" / "R$ 0,00". */
export function formatarComSinal(c, moeda = "BRL") {
  if (!Number.isSafeInteger(c)) return "—";
  if (c === 0) return formatar(0, moeda);
  return (c > 0 ? "+" : "−") + formatar(Math.abs(c), moeda);
}

/** Soma exata de centavos. Lança erro se algum item não for inteiro seguro (nunca soma algo inválido em silêncio). */
export function somar(valores) {
  let s = 0;
  for (const v of valores) {
    if (!Number.isSafeInteger(v)) throw new TypeError(`Valor monetário inválido na soma: ${String(v)}`);
    s += v;
    if (!Number.isSafeInteger(s)) throw new RangeError("Soma fora do limite seguro");
  }
  return s;
}

/** Percentual de `parte` sobre `total`, com 1 casa (ex.: 103,4). Conta inteira até a divisão final. null se total = 0. */
export function percentual(parte, total) {
  if (!Number.isSafeInteger(parte) || !Number.isSafeInteger(total)) throw new TypeError("percentual: use centavos inteiros");
  if (total === 0) return null;
  return Math.round((parte * 1000) / total) / 10;
}

/** 86.2 -> "86,2%"; null -> "—". */
export function formatarPercentual(p) {
  if (p == null || !Number.isFinite(p)) return "—";
  return p.toLocaleString("pt-BR", { maximumFractionDigits: 1 }) + "%";
}

/** Divisão inteira arredondada para CIMA (ex.: quanto guardar por mês para atingir uma meta). */
export function dividirParaCima(valor, partes) {
  if (!Number.isSafeInteger(valor) || !Number.isSafeInteger(partes) || partes <= 0) throw new TypeError("dividirParaCima: inteiros, partes > 0");
  const resto = valor % partes;
  return (valor - resto) / partes + (resto > 0 ? 1 : 0);
}
