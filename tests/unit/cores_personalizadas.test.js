// 11.10.7 (B6): cores derivadas da cor principal (js/ui/cores.js) para as 8 cores do relatório da Fase 1 e 50 cores
// aleatórias (semente fixa), nos temas claro e escuro, e a ligação com o CSS (tokens e regras sobre --accent).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { derivarCores, corDoTexto, corDeDestaque, contraste, misturar, rgbParaHex, clarear, TEMAS, COR_PADRAO, BRILHO_HOVER } from "../../js/ui/cores.js";

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const ler = (f) => readFileSync(path.join(RAIZ, f), "utf8");
const CORES_RELATORIO = ["#a85e70", "#e8a0b4", "#f2c94c", "#8fd3ff", "#7cfc00", "#ffffff", "#1e3a8a", "#000000"];
/** Mesmo gerador do teste E2E (mulberry32, semente 0xB6). */
function coresAleatorias(n = 50, semente = 0xb6) {
  let a = semente >>> 0; const r = () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  return Array.from({ length: n }, () => "#" + Array.from({ length: 3 }, () => Math.floor(r() * 256).toString(16).padStart(2, "0")).join(""));
}
const CORES = [...CORES_RELATORIO, ...coresAleatorias()];

test("58 cores (8 do relatório + 50 aleatórias) são distintas e válidas", () => {
  assert.equal(new Set(CORES).size, 58); for (const c of CORES) assert.match(c, /^#[0-9a-f]{6}$/);
});

for (const tema of ["claro", "escuro"]) {
  test(`${tema}: texto ≥ 4,5:1 sobre a cor e sobre --accent-dark; indicador ≥ 3:1 e texto da marca ≥ 4,5:1 contra cada superfície`, () => {
    const falhas = [];
    for (const cor of CORES) {
      const d = derivarCores(cor, tema);
      const accentDark = misturar(cor, TEMAS[tema].escurecer, 0.78);
      if (contraste(d.accentInk, cor) < 4.5) falhas.push(`${cor} texto ${d.accentInk} ${contraste(d.accentInk, cor)}`);
      if (contraste(d.accentDarkInk, accentDark) < 4.5) falhas.push(`${cor} texto ativo ${d.accentDarkInk}`);
      for (const s of d.superficies) {
        if (contraste(d.accentStrong, s) < 3) falhas.push(`${cor} indicador ${d.accentStrong} × ${s}`);
        if (tema === "claro" && contraste(d.accentText, s) < 4.5) falhas.push(`${cor} texto da marca ${d.accentText} × ${s}`); // no escuro não é usado
      }
      // :hover: o filtro só fica se o par clareado continuar ≥ 4,5:1
      const filtro = d.css["--accent-hover"];
      if (filtro !== "none") assert.ok(contraste(clarear(d.accentInk, BRILHO_HOVER), clarear(cor, BRILHO_HOVER)) >= 4.5, `${cor} hover`);
      assert.equal(d.original, cor, "a cor original não muda");
    }
    assert.deepEqual(falhas, []);
  });

  test(`${tema}: sem ajuste quando a cor já atende — indicador é a própria cor e o texto continua claro`, () => {
    for (const cor of CORES) {
      const d = derivarCores(cor, tema), ok = d.superficies.every((s) => contraste(cor, s) >= 3);
      assert.equal(d.accentStrong === cor, ok, `${cor}: indicador ${d.accentStrong}`);
      assert.equal(d.ajustes.indicador, !ok);
      // texto claro (o do tema ou branco) sempre que algum deles atingir 4,5:1
      const claroOk = TEMAS[tema].textoClaro.some((c) => contraste(c, cor) >= 4.5);
      assert.equal(d.ajustes.texto, !claroOk, `${cor}: texto ${d.accentInk}`);
    }
  });
}

test("ajuste mínimo: o indicador derivado fica no limite (um passo de mistura a menos reprova)", () => {
  for (const tema of ["claro", "escuro"]) for (const cor of CORES) {
    const d = derivarCores(cor, tema); if (!d.ajustes.indicador) continue;
    const r = Math.min(...d.superficies.map((s) => contraste(d.accentStrong, s)));
    assert.ok(r >= 3 && r < 3.2, `${tema} ${cor}: ${r} (ajuste maior que o necessário?)`);
  }
});

test("corDoTexto: ordem de preferência e garantia de resposta", () => {
  assert.equal(corDoTexto("#1e3a8a", ["#fffaf4", "#ffffff", "#2b1119", "#000000"]), "#fffaf4");
  assert.equal(corDoTexto("#a85e70", ["#fffaf4", "#ffffff", "#2b1119", "#000000"]), "#ffffff");
  assert.equal(corDoTexto("#f2c94c", ["#fffaf4", "#ffffff", "#2b1119", "#000000"]), "#2b1119");
  // lista sem nenhuma candidata boa: devolve preto ou branco, o maior (≥ 4,58:1)
  const c = corDoTexto("#808080", ["#7f7f7f"]); assert.ok(["#000000", "#ffffff"].includes(c)); assert.ok(contraste(c, "#808080") >= 4.5);
});

test("corDeDestaque: devolve a base quando já passa; senão escurece (claro) ou clareia (escuro) até 3:1", () => {
  assert.deepEqual(corDeDestaque("#1e3a8a", ["#ffffff"], "#000000"), { cor: "#1e3a8a", ajustada: false });
  const a = corDeDestaque("#ffffff", ["#ffffff"], "#000000"); assert.ok(a.ajustada); assert.ok(contraste(a.cor, "#ffffff") >= 3);
  const b = corDeDestaque("#000000", ["#251f1e"], "#ffffff"); assert.ok(b.ajustada); assert.ok(contraste(b.cor, "#251f1e") >= 3);
});

test("cor padrão #a85e70: no claro, fundo e indicador intactos, sem aviso; texto branco (4,67:1, --paper dava 4,496:1)", () => {
  const d = derivarCores(COR_PADRAO, "claro");
  assert.equal(d.original, "#a85e70"); assert.equal(d.accentStrong, "#a85e70"); assert.equal(d.css["--accent-strong"], "#a85e70");
  assert.equal(d.accentInk, "#ffffff"); assert.equal(d.css["--accent-text"], "var(--accent-dark)");
  assert.equal(d.ajustada, false); assert.deepEqual(d.ajustes, { texto: false, textoAtivo: false, indicador: false, textoMarca: false });
  assert.equal(d.css["--accent-fill-border"], null);
  const e = derivarCores(COR_PADRAO, "escuro");
  assert.equal(e.accentStrong, "#a85e70"); assert.equal(e.accentDarkInk, "#fff9f7"); assert.equal(e.ajustada, false);
});

test("entrada inválida não quebra: cor padrão; cor e fundo nunca são alterados nem normalizados", () => {
  for (const x of [undefined, null, "", "#zzz", "red", "#abc"]) assert.equal(derivarCores(x, "claro").original, COR_PADRAO);
  assert.equal(derivarCores("#ABCDEF", "claro").original, "#ABCDEF");
  const cfg = Object.freeze({ cor_principal: "#e8a0b4", tema: "claro", cor_fundo: "#f7efe4" });
  derivarCores(cfg.cor_principal, cfg.tema, cfg.cor_fundo); assert.equal(cfg.cor_principal, "#e8a0b4");
});

test("o fundo escolhido (cor_fundo) entra nas superfícies do claro", () => {
  const d = derivarCores("#a85e70", "claro", "#000000");
  assert.ok(d.superficies.includes(rgbParaHex(misturar("#000000", "#f7ecdd", 0.45))));
});

// ---- ligação com o CSS ------------------------------------------------------------------------------------------
const semComentarios = (t) => t.replace(/\/\*[\s\S]*?\*\//g, "");
const regras = (f) => { const out = [], re = /([^{}]+)\{([^{}]*)\}/g, css = semComentarios(ler(f)); let m; while ((m = re.exec(css))) out.push({ f, sel: m[1].trim().replace(/\s+/g, " "), corpo: m[2] }); return out; };
const TODAS = ["css/style.css", "css/style8.css", "css/ds11.css"].flatMap(regras);
const valor = (bloco, token) => (TODAS.find((r) => r.sel === bloco && new RegExp(`${token}\\s*:`).test(r.corpo))?.corpo.match(new RegExp(`${token}\\s*:\\s*([^;]+);`)) || [])[1]?.trim();

test("as constantes de cores.js são os valores do CSS (claro e escuro)", () => {
  assert.equal(valor(":root", "--paper"), TEMAS.claro.textoClaro[0]);
  assert.equal(valor(":root", "--ink"), TEMAS.claro.textoEscuro[0]);
  assert.equal(valor(":root", "--cream"), TEMAS.claro.creme);
  const D = 'html[data-theme="dark"]';
  assert.equal(valor(D, "--color-on-primary"), TEMAS.escuro.textoClaro[0]);
  assert.equal(valor(D, "--color-background"), TEMAS.escuro.textoEscuro[0]);
  assert.deepEqual(TEMAS.escuro.superficies(), [valor(D, "--color-surface"), valor(D, "--color-background"), valor(D, "--color-surface-alt")]);
  assert.equal(TEMAS.escuro.previa.borda, valor(D, "--color-border")); assert.equal(TEMAS.escuro.previa.texto, valor(D, "--color-text"));
  assert.match(ler("js/ui/shell.js"), /color-mix\(in srgb, \$\{cor\} 78%, #302925\)/); assert.equal(TEMAS.claro.escurecer, "#302925");
});

test("tokens do B6 definidos no :root (fallback da tela de entrada) e usados pelas regras sobre a cor", () => {
  for (const t of ["--accent-ink", "--accent-dark-ink", "--accent-strong", "--accent-text", "--accent-hover"]) assert.ok(valor(":root", t), t);
  assert.equal(valor(":root", "--accent-ink"), "#ffffff");
  const D = 'html[data-theme="dark"]';
  assert.equal(valor(D, "--color-on-accent"), "var(--accent-ink)");
  assert.match(valor(D, "--color-active-border"), /var\(--accent-strong\)/);
  assert.equal(valor(D, "--accent-fill-border"), "var(--color-field-border)");
});

test("nenhuma regra com fundo --accent/--accent-dark usa texto fixo ou --color-on-primary (salvo as sobrescritas listadas)", () => {
  // regras do style8.css com fundo --accent que o ds11.css sobrescreve com fundo --wine (o texto delas não fica sobre a cor)
  const SOBRESCRITAS = [".calendar-count", ".fab"];
  const achados = TODAS.filter((r) => /background(-color)?\s*:\s*var\(--accent(-dark)?\)/.test(r.corpo) && /(^|;)\s*color\s*:/.test(r.corpo))
    .filter((r) => !/color\s*:\s*var\(--(accent-ink|accent-dark-ink|color-on-accent)\)/.test(r.corpo))
    .filter((r) => !SOBRESCRITAS.some((s) => r.sel.includes(s)) && r.f !== "css/style.css") // style.css: camada antiga, toda sobrescrita (tela de entrada usa a cor padrão)
    .map((r) => `${r.f}: ${r.sel.slice(0, 70)}`);
  assert.deepEqual(achados, []);
});

test("opção de tema marcada em Configurações: borda ≥ 3:1 sobre o próprio fundo misturado, nos dois temas (revisão do Codex)", () => {
  const falhas = [];
  for (const cor of [...CORES, "#7b7163"]) {
    const c = derivarCores(cor, "claro"), fundoC = rgbParaHex(misturar(cor, "#ffffff", 0.09));
    if (contraste(c.accentStrong, fundoC) < 3) falhas.push(`claro ${cor}: ${contraste(c.accentStrong, fundoC)}`);
    const e = derivarCores(cor, "escuro"), fundoE = misturar(cor, "#251f1e", 0.18), borda = misturar(e.accentStrong, "#ffffff", 0.45);
    if (contraste(borda, fundoE) < 3) falhas.push(`escuro ${cor}: ${contraste(borda, fundoE)}`);
  }
  assert.deepEqual(falhas, []);
  const regra = TODAS.find((r) => r.sel === 'html[data-theme="dark"] .settings-theme-option:has(input:checked)' && /border-color/.test(r.corpo));
  assert.match(regra.corpo, /border-color:\s*var\(--color-active-border\)/);
});
