// 11.13.0 (B9, H6): quantidades com singular e plural de verdade — nunca "(s)". plural() vale para 0, 1 e muitos (em
// português só 1 vai no singular) e aceita a expressão inteira, para a concordância sair certa. A varredura estática
// garante que nenhum texto do app volte a usar "(s)": o que sobra no código com "(s)" são chamadas de função com um
// parâmetro chamado s, listadas abaixo pelo nome.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const { plural } = await import("../../js/ui/util.js");

test("plural: 0 e muitos no plural, 1 no singular", () => {
  assert.equal(plural(0, "atendimento", "atendimentos"), "0 atendimentos");
  assert.equal(plural(1, "atendimento", "atendimentos"), "1 atendimento");
  assert.equal(plural(2, "atendimento", "atendimentos"), "2 atendimentos");
  assert.equal(plural(15, "problema", "problemas"), "15 problemas");
  assert.equal(plural("1", "cliente", "clientes"), "1 cliente", "número vindo como texto");
});

test("plural: expressão inteira concorda (substantivo, adjetivo e verbo)", () => {
  assert.equal(plural(1, "atendimento realizado", "atendimentos realizados"), "1 atendimento realizado");
  assert.equal(plural(3, "atendimento realizado", "atendimentos realizados"), "3 atendimentos realizados");
  assert.equal(plural(1, "cliente cadastrada", "clientes cadastradas"), "1 cliente cadastrada");
  assert.equal(plural(0, "outro problema", "outros problemas"), "0 outros problemas");
});

test("plural: o número pode vir formatado (ex.: em negrito), a palavra segue o valor", () => {
  assert.equal(plural(1, "agendamento de dia anterior", "agendamentos de dias anteriores", "<strong>1</strong>"), "<strong>1</strong> agendamento de dia anterior");
  assert.equal(plural(2, "agendamento de dia anterior", "agendamentos de dias anteriores", "<strong>2</strong>"), "<strong>2</strong> agendamentos de dias anteriores");
});

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const arquivos = (d) => readdirSync(d).flatMap((n) => { const p = path.join(d, n); return statSync(p).isDirectory() ? arquivos(p) : p.endsWith(".js") ? [p] : []; });
/** "(s)" que NÃO é texto: chamada de função cujo parâmetro se chama s (ex.: esc(s), querySelector(s)). */
const CHAMADAS = new Set(["esc", "slug", "querySelector", "test", "exec", "String", "atob", "salvar", "validarSenha", "objectStore", "hhmm", "rotuloCopia", "tamanhoCopia", "bytesBase64"]);

test('nenhum texto do app usa "(s)" (js/app.js, js/ui e js/data)', () => {
  const achados = [];
  for (const f of [path.join(RAIZ, "js/app.js"), ...arquivos(path.join(RAIZ, "js/ui")), ...arquivos(path.join(RAIZ, "js/data"))]) {
    readFileSync(f, "utf8").split("\n").forEach((linha, i) => {
      for (const m of linha.matchAll(/([A-Za-zÀ-ÿ_$][\wÀ-ÿ$]*)\((?:s|es)\)/g)) if (!CHAMADAS.has(m[1])) achados.push(`${path.relative(RAIZ, f)}:${i + 1}: ${m[0]}`);
    });
  }
  assert.deepEqual(achados, [], 'use plural() (js/ui/util.js) em vez de "(s)"');
});
