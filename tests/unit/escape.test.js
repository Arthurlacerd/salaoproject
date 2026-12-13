// 11.5 (A1): nenhum dado vindo de registro gravado entra no HTML das telas sem esc(). A validação na gravação não
// substitui o escape na saída. Teste estático sobre js/ui/views.js, com as exceções justificadas listadas abaixo.
import { test } from "node:test";
import assert from "node:assert/strict";
import { ler } from "./_app.js";

const CAMPOS = ["nome", "telefone", "servico", "observacoes", "observacao", "descricao", "categoria", "forma_pagamento", "horario_agendado", "fim", "status_atendimento",
  "status_pagamento", "perfil", "usuario", "data", "data_nascimento", "ultima_visita", "cliente_nome", "atendimento_id", "resumo", "acao", "quando", "criado_em", "motivo",
  "origem", "preferencias", "data_atendimento", "sugestao", "versao_app", "valor"];
const REG = new RegExp(String.raw`\b(a|c|s|u|x|p|it|d|e|v|cl|ult|b|l|r|rel|pg)\.(${CAMPOS.join("|")})\b`, "g");
/** Exceções justificadas, pelo texto da LINHA: o valor não vira HTML ali, ou é escapado no destino. */
const EXCECOES = [
  [/PROX\[a\.status_atendimento\]/, "tabela fixa do código, indexada pela situação"],
  [/r\.push\(\{ rotulo: `/, "resultados da busca global: texto escapado no destino (shell.js, pintar: esc(rotulo), esc(detalhe))"],
  [/b\.textContent = c \?/, "aviso de conflito de horário: gravado com textContent"],
  [/location\.hash = id \?/, "destino de navegação (location.hash), não é HTML"],
  // 11.13.0 (B9, H4): os diálogos dizem qual registro (nome, data, descrição): texto puro, que o modal escapa
  [/confirmar\(`\$\{c\.nome\} será excluída do cadastro/, "texto do modal de confirmação: o modal escapa o corpo (util.js, esc(corpo))"],
  [/comparar\("Esta cliente não pode ser excluída", \{ corpo: `\$\{c\.nome\} tem/, "texto do aviso (comparar): o modal escapa o corpo (util.js, esc(corpo))"],
  [/const quem = `\$\{a\.cliente_nome\} em/, "texto dos diálogos dos cartões: entra em data-conf com esc() (bt) e o modal escapa o corpo de novo"],
  [/confirmar\(x \? `A despesa "\$\{x\.descricao\}"/, "texto do modal de confirmação: o modal escapa o corpo (util.js, esc(corpo))"],
  [/Referências \(não aplicadas automaticamente\)/, "texto do modal (pedir): o modal escapa o corpo"],
  [/Remover a data de nascimento inválida/, "texto do modal de confirmação: o modal escapa o corpo"],
  [/toast\("Ignoradas: "/, "aviso da importação de CSV (11.5, B3): toast() grava com textContent (util.js)"],
];

/** Todas as expressões ${...} do arquivo, em qualquer profundidade (inclusive dentro de templates aninhados). */
function interpolacoes(src) {
  const out = []; let i = 0;
  while ((i = src.indexOf("${", i)) !== -1) { let prof = 0, j = i + 2;
    for (; j < src.length; j++) { const ch = src[j]; if (ch === "{") prof++; else if (ch === "}") { if (prof === 0) break; prof--; } }
    out.push({ pos: i, expr: src.slice(i + 2, j) }); i += 2; }
  return out;
}
/** A referência está em posição de SAÍDA (vira texto da página), e não numa condição, comparação ou argumento de função?
 *  Saída: início da expressão, ou depois de "?", ":", "+" ou "||", opcionalmente dentro de dataBR(...)/.slice(0, 5). */
function emSaida(expr, idx, ref) {
  let ini = idx; const antesData = expr.slice(0, ini); if (/dataBR\($/.test(antesData)) ini -= "dataBR(".length;
  const antes = expr.slice(0, ini).trimEnd(), depois = expr.slice(idx + ref.length).replace(/^\)(\.slice\(0, 5\))?/, "").trimStart();
  const posicaoDeSaida = antes === "" || /(\?|:|\+|\|\|)$/.test(antes);
  const terminaSaida = depois === "" || /^(:|\+|\||`|\))/.test(depois) && !/^\)\s*\./.test(depois);
  let prof = 0; for (const ch of expr.slice(0, ini)) { if (ch === "(") prof++; else if (ch === ")") prof--; } // argumento de outra função (ex.: opts, limitesData)?
  return prof === 0 && posicaoDeSaida && terminaSaida && !/^(===|!==|\?|&&|\.length|\.some|\.filter)/.test(depois) && !/^\|\|[^?:]*\?/.test(depois);
}
/** Dentro de esc(...)? (há um esc( aberto e não fechado antes da referência) */
function dentroDeEsc(expr, idx) {
  const antes = expr.slice(0, idx); let k = antes.lastIndexOf("esc(");
  while (k !== -1) { let prof = 0; for (const ch of antes.slice(k + 3)) { if (ch === "(") prof++; else if (ch === ")") prof--; } if (prof > 0) return true; k = antes.lastIndexOf("esc(", k - 1); }
  return false;
}

test("A1: campos de registros gravados só entram no HTML com esc() (views.js)", () => {
  const src = ler("js/ui/views.js"), falhas = [];
  for (const { pos, expr } of interpolacoes(src)) {
    const linhaTexto = src.split("\n")[src.slice(0, pos).split("\n").length - 1];
    if (EXCECOES.some(([re]) => re.test(linhaTexto))) continue;
    for (const m of expr.matchAll(REG)) {
      if (dentroDeEsc(expr, m.index) || !emSaida(expr, m.index, m[0])) continue;
      const linha = src.slice(0, pos).split("\n").length; falhas.push(`views.js:${linha}: ${m[0]} em \${${expr.trim().slice(0, 80)}}`);
    }
  }
  assert.deepEqual(falhas, [], "interpolações sem esc():\n" + falhas.join("\n"));
});
test("A1: o próprio detector acusa um campo sem esc() (controle do teste)", () => {
  const ruim = "`<td>${a.horario_agendado}</td><td>${esc(a.servico)}</td>`";
  const achados = interpolacoes(ruim).flatMap(({ expr }) => [...expr.matchAll(REG)].filter((m) => !dentroDeEsc(expr, m.index) && emSaida(expr, m.index, m[0])).map((m) => m[0]));
  assert.deepEqual(achados, ["a.horario_agendado"]);
});
