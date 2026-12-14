// 11.14.0 (B10, piloto na tela Hoje): o bloco "14 ─ ELEVAÇÃO" de css/ds11.css só pode valer na tela Hoje. Teste estático:
//  • toda regra da seção 14 começa pelo escopo da Hoje (body.tela-hoje), com ou sem o prefixo do tema escuro;
//  • a seção usa só os tokens do DS11: nenhuma cor solta (hex/rgb), nenhum !important, nenhuma propriedade nova (--x:), nenhuma @media;
//  • COMPORTAMENTO do roteador: o trecho real de js/app.js (marcaHoje, parse, falhaDeRota, rotear, desenharRota) é executado num ambiente simulado
//    (DOM mínimo, rotas, montar() e sessão falsos) para provar, em execução e não só no texto, o ciclo de vida da classe tela-hoje;
//  • a seção 14 é a última do arquivo; sem :has() no escopo; a classe tela-hoje só é posta/retirada por rotear() (js/app.js) e só a rota da Hoje se declara tela: "hoje".
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const css = readFileSync(path.join(RAIZ, "css/ds11.css"), "utf8");
const INICIO = css.indexOf("/* 14 ─ ELEVAÇÃO"); const ESCOPO = "body.tela-hoje";
const secao = css.slice(INICIO).replace(/\/\*[\s\S]*?\*\//g, "");
/** Quebra "a, b:is(c, d), e" nas vírgulas de fora dos parênteses. */
function seletores(txt) { const r = []; let d = 0, atual = ""; for (const ch of txt) { if (ch === "(") d++; if (ch === ")") d--; if (ch === "," && d === 0) { r.push(atual.trim()); atual = ""; } else atual += ch; } r.push(atual.trim()); return r; }
const regras = [...secao.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({ sel: seletores(m[1]), decl: m[2].trim() }));

test("a seção 14 existe, é a última e tem regras", () => {
  assert.ok(INICIO > 0, "marcador da seção 14"); assert.ok(css.indexOf("/* 14 ─", INICIO + 10) === -1, "nenhuma seção depois da 14"); assert.ok(regras.length >= 25, `regras: ${regras.length}`);
});
test("toda regra da seção 14 vale só na tela Hoje", () => {
  const fora = []; for (const r of regras) for (const s of r.sel) if (!(s.startsWith(ESCOPO + " ") || s.startsWith(`html[data-theme="dark"] ${ESCOPO} `))) fora.push(s);
  assert.deepEqual(fora, [], "seletores sem o escopo da Hoje: " + fora.join(" | "));
});
test("a seção 14 usa só tokens: sem cor solta, sem !important, sem propriedade nova, sem @media", () => {
  assert.ok(!/@media|@container|@supports|@import/.test(secao), "sem at-rules");
  assert.ok(!/!important/.test(secao), "sem !important"); assert.ok(!/(^|[^\w-])--[\w-]+\s*:/.test(secao.replace(/var\(--[\w-]+\)/g, "")), "sem definir propriedades novas");
  assert.ok(!/#[0-9a-fA-F]{3,8}\b(?![\w-])/.test(secao.replace(/#vista/g, "")), "sem cor hex"); assert.ok(!/\b(rgb|rgba|hsl|hsla)\(/.test(secao), "sem rgb()/hsl()");
  const sombras = [...secao.matchAll(/box-shadow:\s*([^;}]+)/g)].map((m) => m[1].trim()); for (const v of sombras) assert.ok(v === "none" || v === "var(--shadow-sm)" || v === "var(--shadow-md)", `sombra fora dos tokens: ${v}`);
  const fontes = [...secao.matchAll(/font-size:\s*([^;}]+)/g)].map((m) => m[1].trim()); for (const v of fontes) assert.equal(v, "var(--fs-xs)", `tamanho de fonte fora do token: ${v}`);
});
test("a seção 14 só põe sombra md no cartão do próximo atendimento", () => {
  const md = regras.filter((r) => /box-shadow:\s*var\(--shadow-md\)/.test(r.decl)).flatMap((r) => r.sel);
  assert.deepEqual(md, [`${ESCOPO} .next-card`]);
});
test("a seção 14 não usa :has() em lugar nenhum (nem no escopo)", () => {
  assert.ok(!/:has\(/.test(secao), "a seção 14 não pode depender de :has()"); assert.ok(!/hoje-marca/.test(css) , "o marcador antigo (.hoje-marca) não existe mais no CSS");
});
test("a classe tela-hoje: só js/app.js a controla e só a rota Hoje se declara tela: \"hoje\"", () => {
  const acha = (d) => readdirSync(d).flatMap((n) => { const p = path.join(d, n); return statSync(p).isDirectory() ? acha(p) : p.endsWith(".js") ? [p] : []; });
  const js = acha(path.join(RAIZ, "js")).filter((f) => !f.endsWith("versao.js")), rel = (f) => path.relative(RAIZ, f);
  assert.deepEqual(js.filter((f) => readFileSync(f, "utf8").includes("tela-hoje")).map(rel), ["js/app.js"], "tela-hoje só em js/app.js");
  assert.deepEqual(js.filter((f) => readFileSync(f, "utf8").includes("hoje-marca")).map(rel), [], "sem o marcador antigo");
  assert.deepEqual(js.filter((f) => /tela:\s*"hoje"/.test(readFileSync(f, "utf8"))).map(rel), ["js/ui/views.js"]);
  const v = readFileSync(path.join(RAIZ, "js/ui/views.js"), "utf8"); assert.equal(v.split('tela: "hoje" }').length - 1, 1, "uma única rota se declara Hoje (retorno da rota)");
  const a = readFileSync(path.join(RAIZ, "js/app.js"), "utf8"); assert.equal(a.split('classList.toggle("tela-hoje"').length - 1, 1, "um único ponto altera a classe");
});

// ───────────── comportamento: o roteador REAL de js/app.js, com ambiente simulado ─────────────
const APP = readFileSync(path.join(RAIZ, "js/app.js"), "utf8");
const trecho = (de, ate) => { const a = APP.indexOf(de), b = APP.indexOf(ate, a); assert.ok(a >= 0 && b > a, `trecho não achado: ${de}`); return APP.slice(a, b); };
const FONTE = [APP.split("\n").find((l) => l.startsWith("const marcaHoje")), APP.split("\n").find((l) => l.startsWith("function parse()")),
  trecho("/** 11.14.0 (B10): estado de erro único", "async function marcarContagem")].join("\n");
const adiar = () => { let ok, falha; const p = new Promise((r, f) => { ok = r; falha = f; }); return Object.assign(p, { ok, falha }); };
const tick = () => new Promise((r) => setImmediate(r));

/** Ambiente: <body> com classList, #vista (some se `semVista`), rotas, montar(), sessão e registros do que o roteador fez. */
function ambiente({ hash = "#/hoje", usuario = { id: 1, perfil: "admin" }, sessaoValida = async () => true, montar = async () => {}, rotas, semVista = false, pode = () => true, PERM = {}, graficos } = {}) {
  const log = { erros: [], hash: [], telas: [], encerrou: 0, rodape: 0 }, classes = new Set(), vista = { innerHTML: "" };
  const document = { body: { classList: { toggle(c, on) { on ? classes.add(c) : classes.delete(c); return on; }, contains: (c) => classes.has(c) } }, getElementById: (id) => (id === "vista" && !semVista ? vista : null) };
  const location = { hash, reload() { log.recarregou = true; } }; Object.defineProperty(location, "hash", { get: () => location._h, set: (v) => { location._h = v; log.hash.push(v); } }); location._h = hash;
  const ROTAS = rotas, estado = { atualizacaoPendente: false };
  const tela = (titulo, corpo) => { log.telas.push({ titulo, corpo }); document.body.html = corpo; const el = { querySelector: () => ({}) }; return el; };
  const console_ = { error: (e) => log.erros.push(e) };
  const f = new Function("document", "location", "sessao", "Usr", "ROTAS", "PERM", "pode", "montar", "esqueleto", "esc", "tela", "encerrarSessao", "restaurarPublico", "desfazerPublico", "login", "configuracaoInicial",
    "rede", "avisos", "mostrarAvisoAtualizacao", "marcarContagem", "window", "console", "recarregarNovaVersao", "URLSearchParams", "estado",
    `let atual = 0, formularioSujo = false; const atualizacaoPendente = { valueOf() { return estado.atualizacaoPendente; } }; ${FONTE.replace(/if \(atualizacaoPendente\)/, "if (estado.atualizacaoPendente)")}; return { rotear, marcaHoje };`)(
    document, location, { usuario }, { sessaoAindaValida: sessaoValida, existeAlgum: async () => true }, ROTAS, PERM, pode, montar, () => "<esqueleto>", (t) => String(t), tela,
    () => { log.encerrou++; document.body.classList.toggle("tela-hoje", document.body.classList.contains("tela-hoje")); }, () => {}, () => {}, () => {}, () => {}, () => { log.rodape++; }, () => {}, () => {}, async () => {},
    { scrollTo() {}, desenharGraficos: graficos }, console_, () => {}, URLSearchParams, estado);
  return { ...f, classes, vista, log, document, location, estado, ligada: () => classes.has("tela-hoje") };
}
const hoje = (extra = {}) => async () => ({ html: "<hoje>", tela: "hoje", ...extra }), outra = (html = "<outra>") => async () => ({ html });
const R = (re, fn) => [re, fn];

test("COMPORTAMENTO · a classe só liga DEPOIS de a Hoje ser desenhada com sucesso", async () => {
  let vistaNoLigar; const a = ambiente({ hash: "#/agenda", rotas: [R(/^hoje$/, async () => { vistaNoLigar = a.ligada(); return { html: "<hoje>", tela: "hoje" }; }), R(/^agenda$/, outra())] });
  await a.rotear(); assert.equal(a.ligada(), false, "Agenda: sem escopo");
  a.location.hash = "#/hoje"; await a.rotear(); assert.equal(vistaNoLigar, false, "durante o carregamento da rota ainda não há escopo"); assert.equal(a.ligada(), true); assert.equal(a.vista.innerHTML, "<hoje>");
});
test("COMPORTAMENTO · navegar da Hoje para outra tela retira a classe (já no carregamento) e voltar a põe", async () => {
  let duranteAgenda; const a = ambiente({ rotas: [R(/^hoje$/, hoje()), R(/^agenda$/, async () => { duranteAgenda = a.ligada(); return { html: "<agenda>" }; })] });
  await a.rotear(); assert.equal(a.ligada(), true);
  a.location.hash = "#/agenda"; await a.rotear(); assert.equal(duranteAgenda, false, "a classe sai antes de a nova tela terminar de carregar"); assert.equal(a.ligada(), false); assert.equal(a.vista.innerHTML, "<agenda>");
  a.location.hash = "#/hoje"; await a.rotear(); assert.equal(a.ligada(), true);
  a.location.hash = "#/rota-inexistente"; await a.rotear(); assert.equal(a.ligada(), false, "404 não se declara Hoje"); assert.match(a.vista.innerHTML, /Página não encontrada/);
});
test("COMPORTAMENTO · atualizar a própria Hoje (redesenho no lugar) não desliga a classe durante o carregamento", async () => {
  let duranteRedesenho; let n = 0; const a = ambiente({ rotas: [R(/^hoje$/, async () => { if (++n === 2) duranteRedesenho = a.ligada(); return { html: "<hoje " + n + ">", tela: "hoje" }; })] });
  await a.rotear(); await a.rotear(); assert.equal(duranteRedesenho, true, "sem piscar"); assert.equal(a.ligada(), true);
});
test("COMPORTAMENTO · falha de montar() com a Hoje ativa (destino outra tela): a classe sai, o erro é registrado e mostrado", async () => {
  const b = ambiente({ rotas: [R(/^hoje$/, hoje()), R(/^agenda$/, outra())], montar: async (rota) => { if (rota === "agenda") throw new Error("falha simulada na montagem"); } }); await b.rotear(); assert.equal(b.ligada(), true); const rodapeAntes = b.log.rodape;
  b.location.hash = "#/agenda"; await b.rotear(); assert.equal(b.ligada(), false); assert.match(b.vista.innerHTML, /alert erro.*falha simulada na montagem/); assert.equal(b.log.erros.length, 1, "o erro foi registrado (console.error)");
  assert.equal(b.log.rodape, rodapeAntes, "o resto do fluxo normal (rede, avisos…) não rodou");
  b.location.hash = "#/hoje"; await b.rotear(); assert.equal(b.ligada(), true, "navegação seguinte funciona e religa só ao desenhar a Hoje");
});
test("COMPORTAMENTO · falha de montar() na PRÓPRIA Hoje (redesenho no lugar): a classe sai, sem classe residual", async () => {
  let falhar = false; const a = ambiente({ montar: async () => { if (falhar) throw new Error("montagem quebrou"); }, rotas: [R(/^hoje$/, hoje())] });
  await a.rotear(); assert.equal(a.ligada(), true); falhar = true; await a.rotear(); assert.equal(a.ligada(), false); assert.match(a.vista.innerHTML, /montagem quebrou/); assert.equal(a.log.erros.length, 1);
  falhar = false; await a.rotear(); assert.equal(a.ligada(), true, "recupera");
});
test("COMPORTAMENTO · falha de montar() sem #vista (casca nunca montada): tela de erro controlada, sem classe", async () => {
  const a = ambiente({ semVista: true, montar: async () => { throw new Error("sem casca"); }, rotas: [R(/^hoje$/, hoje())] }); a.classes.add("tela-hoje");
  await a.rotear(); assert.equal(a.ligada(), false); assert.equal(a.log.telas.length, 1); assert.match(a.log.telas[0].corpo, /sem casca/); assert.match(a.log.telas[0].corpo, /Tentar de novo/); assert.equal(a.log.erros.length, 1);
});
test("COMPORTAMENTO · falha no desenho da rota (handler, depois() e desenharGraficos): classe sai, alerta, erro registrado", async () => {
  for (const [nome, rota] of [["handler", async () => { throw new Error("handler quebrou"); }], ["depois", async () => ({ html: "<hoje>", tela: "hoje", depois: async () => { throw new Error("depois quebrou"); } })]]) {
    const a = ambiente({ rotas: [R(/^hoje$/, hoje()), R(/^x$/, rota)] }); await a.rotear(); a.location.hash = "#/x"; await a.rotear();
    assert.equal(a.ligada(), false, nome); assert.match(a.vista.innerHTML, /quebrou/, nome); assert.equal(a.log.erros.length, 1, nome); }
  // desenharGraficos() falha DEPOIS de a Hoje ligar: precisa desligar
  const g = ambiente({ graficos: () => { throw new Error("gráfico quebrou"); }, rotas: [R(/^hoje$/, hoje())] }); await g.rotear(); assert.equal(g.ligada(), false, "desenharGraficos"); assert.match(g.vista.innerHTML, /gráfico quebrou/);
  // Hoje que se declara Hoje, liga e DEPOIS falha em depois(): precisa desligar
  const b = ambiente({ rotas: [R(/^hoje$/, async () => ({ html: "<hoje>", tela: "hoje", depois: async () => { throw new Error("depois quebrou"); } }))] }); await b.rotear();
  assert.equal(b.ligada(), false, "ligou e depois falhou: tem de desligar"); assert.match(b.vista.innerHTML, /depois quebrou/);
});
test("COMPORTAMENTO · redirecionamento, sem permissão, sessão inválida e sem usuário não deixam classe", async () => {
  const a = ambiente({ rotas: [R(/^hoje$/, hoje()), R(/^financeiro$/, async () => ({ redirecionar: "#/agenda" }))] }); await a.rotear(); assert.equal(a.ligada(), true);
  a.location.hash = "#/financeiro"; await a.rotear(); assert.equal(a.ligada(), false); assert.deepEqual(a.log.hash.slice(-1), ["#/agenda"], "o redirecionamento foi pedido");
  const p = ambiente({ pode: () => false, PERM: { agenda: "agenda.ler" }, rotas: [R(/^hoje$/, hoje())] }); p.classes.add("tela-hoje"); p.location.hash = "#/agenda"; await p.rotear(); assert.equal(p.ligada(), false); assert.ok(p.log.hash.includes("#/hoje"), "sem permissão volta à Hoje");
  const s = ambiente({ sessaoValida: async () => false, rotas: [R(/^hoje$/, hoje())] }); s.classes.add("tela-hoje"); await s.rotear(); assert.equal(s.ligada(), false); assert.equal(s.log.encerrou, 1);
  const u = ambiente({ usuario: null, rotas: [R(/^hoje$/, hoje())] }); u.classes.add("tela-hoje"); await u.rotear(); assert.equal(u.ligada(), false);
  const r = ambiente({ sessaoValida: async () => { throw new Error("banco indisponível"); }, rotas: [R(/^hoje$/, hoje())] }); await r.rotear(); // Hoje ativa e a verificação da sessão falha
  r.classes.add("tela-hoje"); await r.rotear(); assert.equal(r.ligada(), false, "falha na verificação da sessão"); assert.match(r.vista.innerHTML, /banco indisponível/); assert.ok(r.log.erros.length >= 1);
});
test("COMPORTAMENTO · resultados obsoletos não ligam, não desligam e não pintam por cima da navegação mais recente", async () => {
  // A (Hoje, lenta) é ultrapassada por B (Agenda): quando A termina, a classe continua desligada e a tela é a da Agenda
  const lenta = adiar(); const a = ambiente({ rotas: [R(/^hoje$/, async () => (await lenta, { html: "<hoje velha>", tela: "hoje" })), R(/^agenda$/, outra("<agenda>"))], hash: "#/agenda" });
  await a.rotear(); a.location.hash = "#/hoje"; const A = a.rotear(); await tick(); a.location.hash = "#/agenda"; await a.rotear(); lenta.ok(); await A;
  assert.equal(a.ligada(), false, "Hoje obsoleta não liga"); assert.equal(a.vista.innerHTML, "<agenda>", "e não pinta");
  // inverso: A (Agenda lenta) é ultrapassada por B (Hoje): quando A termina, a Hoje continua ligada
  const lenta2 = adiar(); const b = ambiente({ rotas: [R(/^hoje$/, hoje()), R(/^agenda$/, async () => (await lenta2, { html: "<agenda velha>" }))] });
  b.location.hash = "#/agenda"; const A2 = b.rotear(); await tick(); b.location.hash = "#/hoje"; await b.rotear(); assert.equal(b.ligada(), true); lenta2.ok(); await A2;
  assert.equal(b.ligada(), true, "Agenda obsoleta não desliga a Hoje"); assert.equal(b.vista.innerHTML, "<hoje>");
  // erro obsoleto: A (lenta) falha depois de B (Hoje) ter sido desenhada: não desliga, não pinta, mas é registrado
  const falha = adiar(); const c = ambiente({ rotas: [R(/^hoje$/, hoje()), R(/^agenda$/, async () => { await falha; })] });
  c.location.hash = "#/agenda"; const A3 = c.rotear(); await tick(); c.location.hash = "#/hoje"; await c.rotear(); falha.falha(new Error("erro velho")); await A3;
  assert.equal(c.ligada(), true); assert.equal(c.vista.innerHTML, "<hoje>"); assert.equal(c.log.erros.length, 1, "o erro obsoleto fica registrado");
  // montar() lento e ultrapassado: o desenho da obsoleta nem começa
  const m = adiar(); let vezes = 0; const d = ambiente({ montar: async (rota) => { if (rota === "agenda") await m; }, rotas: [R(/^hoje$/, hoje()), R(/^agenda$/, async () => { vezes++; return { html: "<agenda>" }; })] });
  d.location.hash = "#/agenda"; const A4 = d.rotear(); await tick(); d.location.hash = "#/hoje"; await d.rotear(); m.ok(); await A4; assert.equal(vezes, 0, "a rota obsoleta não é desenhada"); assert.equal(d.ligada(), true); assert.equal(d.vista.innerHTML, "<hoje>");
  // montar() obsoleto que FALHA: não desliga a Hoje atual
  const m2 = adiar(); const e = ambiente({ montar: async (rota) => { if (rota === "agenda") await m2; }, rotas: [R(/^hoje$/, hoje()), R(/^agenda$/, outra())] });
  e.location.hash = "#/agenda"; const A5 = e.rotear(); await tick(); e.location.hash = "#/hoje"; await e.rotear(); m2.falha(new Error("montagem velha")); await A5; assert.equal(e.ligada(), true); assert.equal(e.log.erros.length, 1);
});
