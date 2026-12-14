// 11.13.1 (P3-02): confirmar() não adivinha mais o perigo pelo texto — quem chama diz. Esta varredura estática impede que um
// chamador novo fique sem a sinalização e que uma ação destrutiva seja marcada como comum (ou o contrário):
//  - toda chamada de confirmar() em js/ passa `perigo` de forma explícita (true ou false, ou uma expressão);
//  - toda chamada cujo título ou botão diz Excluir, Remover, Apagar, Cancelar atendimento ou "sem backup" passa perigo: true;
//  - o que recebe perigo: false não tem esse vocabulário (confirmação comum: Confirmar, Corrigir, Registrar, Voltar de versão…).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const arquivos = (d) => readdirSync(d).flatMap((n) => { const p = path.join(d, n); return statSync(p).isDirectory() ? arquivos(p) : p.endsWith(".js") ? [p] : []; });

/** Texto dos argumentos de cada `confirmar(` (parênteses balanceados; ignora o que está dentro de aspas e templates). */
function chamadas(src) {
  const achados = []; const re = /(?<![\w.$])confirmar\(/g; let m;
  while ((m = re.exec(src))) {
    let i = m.index + m[0].length, fundo = 1, opc = -1; const ini = i, pilha = []; // pilha de delimitadores de texto: ", ', ` e ${
    while (i < src.length && fundo > 0) {
      const c = src[i], topo = pilha[pilha.length - 1];
      if (topo === "`") { if (c === "\\") i++; else if (c === "`") pilha.pop(); else if (c === "$" && src[i + 1] === "{") { pilha.push("${"); i++; } }
      else if (topo === '"' || topo === "'") { if (c === "\\") i++; else if (c === topo) pilha.pop(); }
      else { if (c === "{" && !topo && fundo === 1) opc = i; if (c === '"' || c === "'" || c === "`") pilha.push(c); else if (c === "{" && topo === "${") pilha.push("{"); else if (c === "}" && (topo === "${" || topo === "{")) pilha.pop(); else if (c === "(") fundo++; else if (c === ")") fundo--; }
      i++;
    }
    achados.push({ args: src.slice(ini, i - 1), opcoes: opc < 0 ? "" : src.slice(opc, i - 1), linha: src.slice(0, m.index).split("\n").length });
  }
  return achados;
}
const todas = () => ["js/app.js", ...arquivos(path.join(RAIZ, "js/ui")).map((f) => path.relative(RAIZ, f)), ...arquivos(path.join(RAIZ, "js/data")).map((f) => path.relative(RAIZ, f))]
  .flatMap((f) => (f === "js/ui/util.js" ? [] : chamadas(readFileSync(path.join(RAIZ, f), "utf8")).map((c) => ({ ...c, arq: f }))));
/** o objeto de opções: o `{…}` de nível mais alto da chamada (a mensagem e os rótulos podem ter `${…}` dentro). */
const opcoes = (c) => c.opcoes;

test("a varredura enxerga as chamadas de confirmar() (nenhuma some por erro do analisador)", () => {
  const t = todas(); assert.ok(t.length >= 9, `chamadas encontradas: ${t.length}`);
  assert.deepEqual([...new Set(t.map((c) => c.arq))].sort(), ["js/app.js", "js/ui/views.js"]);
});

test("toda chamada de confirmar() diz `perigo` explicitamente", () => {
  const sem = todas().filter((c) => !/\bperigo\s*:/.test(opcoes(c))).map((c) => `${c.arq}:${c.linha}`);
  assert.deepEqual(sem, [], "passe { perigo: true } (ação destrutiva) ou { perigo: false } (confirmação comum)");
});

test("ações destrutivas (excluir, remover, apagar, cancelar atendimento, sem backup) são perigo: true; as comuns não", () => {
  const DESTRUTIVO = /\b(Excluir|Remover|Apagar)\b|Cancelar atendimento|sem backup/i;
  const erradas = [];
  for (const c of todas()) {
    const o = opcoes(c), rotulo = (o.match(/titulo:\s*"([^"]*)"/)?.[1] || "") + " | " + (o.match(/\bok:\s*"([^"]*)"/)?.[1] || "");
    const dinamico = /perigo:\s*"|perigo:\s*[a-z]+\s*in\b|"confPerigo" in/.test(o) || /\bperigo:\s*(?!true|false)/.test(o);
    if (dinamico) continue; // os botões de status (data-conf-perigo) são conferidos no navegador
    const destrutivo = DESTRUTIVO.test(rotulo), marcado = /\bperigo:\s*true\b/.test(o);
    if (destrutivo !== marcado) erradas.push(`${c.arq}:${c.linha} [${rotulo.trim()}] perigo=${marcado}`);
  }
  assert.deepEqual(erradas, []);
  const marcadas = todas().filter((c) => /\bperigo:\s*true\b/.test(opcoes(c))).length; assert.ok(marcadas >= 5, `ações destrutivas marcadas: ${marcadas}`);
});
