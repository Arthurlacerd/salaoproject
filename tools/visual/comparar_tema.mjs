#!/usr/bin/env node
// Salão.gestão — comparação visual ANTES × DEPOIS (estilos computados + capturas), criada para o B5 (11.10.6).
//
// Abre DUAS cópias do app lado a lado no Chromium ("antes" e "depois", descritas abaixo), com os
// mesmos dados e o mesmo relógio, e executa nas duas, passo a passo, as mesmas ações. Em cada cena compara, elemento a
// elemento, TODAS as propriedades computadas (getComputedStyle, sem as variáveis CSS), inclusive ::before, ::after e
// ::placeholder; nas cenas de estado, força :hover e :focus/:focus-visible (CDP) em cada elemento interativo e compara
// o elemento e seus descendentes. As variáveis CSS do <html> são comparadas à parte (tokens acrescentados/removidos).
// Também captura a tela (Playwright) nas duas versões e compara os pixels.
//
// Uso (na raiz do projeto):
//   node tools/visual/comparar_tema.mjs [--antes <ref git>] [--saida <pasta>] [--rapido] [--arvore]
//     --antes   referência da versão de comparação (padrão: 9a2ce1b, main da 11.10.5)
//     --saida   pasta das evidências (padrão: docs/evidencias/11.10.6-b5)
//     --rapido  sem as cenas de estado (:hover/:focus) — só para iterar
//     --controle "depois" = a própria referência "antes" (antes × antes): mede o ruído do método
//     --arvore  "depois" = a árvore de trabalho inteira. Sem esta opção (padrão), "depois" = a referência "antes" com
//               SÓ a pasta css/ da árvore de trabalho (hashes refeitos pelo build oficial): isola o efeito do CSS, sem
//               o ruído do número da versão (rodapé, Sobre, Diagnóstico, Configurações e Manutenção mostram a versão)
// Saída: <saida>/medidas/{resumo,diferencas,tokens,pixels}.json e <saida>/capturas/{antes,depois}/escuro-<largura>-<rota>.jpg
import path from "node:path";
import { mkdirSync, writeFileSync, rmSync, cpSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { servidor, navegador, abrir, configurarAdmin, versaoGit, versaoAtual, limpar, RAIZ } from "../../tests/e2e/_ambiente.js";

const arg = (n, d) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : d; };
const REF = arg("--antes", "9a2ce1b8901f85515fc87c65e170c62124ca9ac1");
const SAIDA = path.resolve(RAIZ, arg("--saida", "docs/evidencias/11.10.6-b5"));
const RAPIDO = process.argv.includes("--rapido"), ARVORE = process.argv.includes("--arvore"), CONTROLE = process.argv.includes("--controle");
const SO = arg("--so", null) ? new RegExp(arg("--so")) : null; // só para iterar: filtra rotas e componentes pelo nome
const HOJE = "2026-12-10";
// As 22 rotas da comparação (as 20 de tests/e2e/responsivo.test.js + Auditoria e Integridade dos dados)
const ROTAS = ["hoje", "agenda", "agenda?modo=semana", "atendimentos", "atendimento/novo", "clientes", "servicos", "financeiro", "financeiro?aba=recebimentos", "financeiro?aba=pendencias", "painel", "despesas", "usuarios", "dados", "config", "manutencao", "diagnostico", "sobre", "instalar", "desfazer", "auditoria", "integridade"];
// Telas extras (só estilos computados; sem captura): detalhes, formulários e páginas que as 22 não cobrem
const EXTRAS = ["cliente/1", "cliente/novo", "servico/novo", "atendimento/1", "atendimento/1/editar", "atendimento/1/pagamento", "atendimento/encaixe", "privacidade"];
const LARGURAS = [[1280, 900], [390, 844]];
const TEMAS = ["claro", "escuro"];

/** Mesmos dados realistas do teste B1 (tests/e2e/fase1_b1_contraste_escuro.test.js). */
async function semearRico(p) {
  await p.evaluate(async (h) => {
    const Cli = await import("./js/data/clientes.js"), Ag = await import("./js/data/agenda.js"), Fin = await import("./js/data/financeiro.js"), Srv = await import("./js/data/servicos.js"), U = await import("./js/data/usuarios.js");
    const servs = [["Corte feminino","Cabelo",60,9000],["Coloração completa","Cabelo",120,22000],["Escova modelada","Cabelo",45,6000],["Manicure","Unhas",40,3500],["Pedicure","Unhas",50,4500],["Design de sobrancelhas","Estética",30,4000],["Hidratação profunda","Cabelo",60,12000]];
    for (const [nome,categoria,duracao_min,preco_centavos] of servs) await Srv.salvar({ nome, categoria, duracao_min, preco_centavos, ativo: true });
    const cl = [["Ana Paula Ferreira","(11) 98877-1122","1990-12-10"],["Beatriz Santos","(11) 97766-2233",null],["Carla Mendes de Oliveira Albuquerque","(11) 96655-3344","1985-03-02"],["Daniela Rocha","(11) 95544-4455",null],["Eduarda Lima","(11) 94433-5566","1999-07-21"],["Fernanda Costa","(11) 93322-6677",null],["Gabriela Martins","(11) 92211-7788",null],["Helena Souza","(11) 91100-8899",null]];
    const ids = []; for (const [nome, telefone, data_nascimento] of cl) ids.push(await Cli.salvar({ nome, telefone, data_nascimento }));
    const novo = (c, d, hr, srv, v, dur = 60) => Ag.salvar({ cliente_id: ids[c], data: d, horario_agendado: hr, duracao_min: dur, servico: srv, valor_centavos: v, forma_pagamento: "Pix" });
    const st = async (id, ...ss) => { for (const s of ss) await Ag.mudarStatus(id, s); };
    let a = await novo(0, h, "08:00", "Coloração completa", 120000, 120); await st(a, "Confirmado", "Em atendimento", "Realizado"); await Fin.registrarPagamento(a, "recebimento", 120000, "Pix", h);
    a = await novo(1, h, "10:30", "Coloração completa", 22000, 90); await st(a, "Confirmado", "Em atendimento", "Realizado"); await Fin.registrarPagamento(a, "recebimento", 10000, "Crédito", h);
    a = await novo(2, h, "13:00", "Corte feminino", 9000); await st(a, "Confirmado");
    a = await novo(3, h, "14:00", "Manicure", 3500, 40); await st(a, "Confirmado", "Em atendimento");
    a = await novo(4, h, "15:30", "Escova modelada", 6000, 45);
    a = await novo(5, h, "16:30", "Design de sobrancelhas", 4000, 30); await st(a, "Confirmado");
    a = await novo(6, h, "18:00", "Hidratação profunda", 12000); await st(a, "Cancelado");
    a = await novo(7, "2026-12-08", "09:00", "Pedicure", 4500);
    a = await novo(1, "2026-12-09", "11:00", "Manicure", 3500); await st(a, "Confirmado");
    a = await novo(2, "2026-12-05", "10:00", "Corte feminino", 9000); await st(a, "Confirmado", "Em atendimento", "Realizado");
    a = await novo(3, "2026-12-03", "15:00", "Coloração completa", 22000, 120); await st(a, "Confirmado", "Em atendimento", "Realizado"); await Fin.registrarPagamento(a, "recebimento", 22000, "Débito", "2026-12-03");
    a = await novo(4, "2026-11-28", "14:00", "Hidratação profunda", 12000); await st(a, "Falta");
    a = await novo(0, "2026-11-20", "10:00", "Escova modelada", 6000); await st(a, "Confirmado", "Em atendimento", "Realizado"); await Fin.registrarPagamento(a, "recebimento", 6000, "Dinheiro", "2026-11-20");
    a = await novo(5, "2026-10-15", "10:00", "Corte feminino", 9000); await st(a, "Confirmado", "Em atendimento", "Realizado"); await Fin.registrarPagamento(a, "recebimento", 9000, "Pix", "2026-10-15");
    a = await novo(6, "2026-12-11", "09:00", "Manicure", 3500); a = await novo(7, "2026-12-12", "14:00", "Coloração completa", 22000, 120); await st(a, "Confirmado");
    a = await novo(2, "2026-12-15", "10:00", "Pedicure", 4500);
    for (const [descricao, categoria, data, v] of [["Produtos de coloração","Produtos e materiais",h,48000],["Aluguel dezembro","Aluguel","2026-12-05",250000],["Conta de energia","Água e energia","2026-12-02",31000],["Impulsionamento Instagram","Marketing","2026-11-25",15000]]) await Fin.salvarDespesa({ descricao, categoria, data, valor_centavos: v, forma_pagamento: "Pix" });
    await U.criar({ nome: "Joana Recepção", usuario: "joana", perfil: "recepcao", senha: "senha-de-teste-123" });
  }, HOJE);
}

/** Coletor (roda no navegador): todas as propriedades computadas de cada elemento a partir de uma raiz. */
const COLETOR = `window.__b5 = (() => {
  const PROPS = Array.from(getComputedStyle(document.documentElement)).filter((n) => !n.startsWith("--")).sort();
  const nome = (e) => e.tagName.toLowerCase() + (e.id ? "#" + e.id : "") + (typeof e.className === "string" && e.className.trim() ? "." + e.className.trim().split(/\\s+/).slice(0, 3).join(".") : "");
  const valores = (cs) => PROPS.map((p) => cs.getPropertyValue(p)).join("\u0001"); // uma string por elemento (menos tráfego no CDP)
  const PSEUDO = ["::before", "::after"];
  function coletar(raiz, limite) {
    const lista = raiz ? [raiz, ...raiz.querySelectorAll("*")] : [document.documentElement, document.body, ...document.body.querySelectorAll("*")];
    const out = [];
    for (const [i, e] of (limite ? lista.slice(0, limite) : lista).entries()) {
      out.push([i + " " + nome(e), valores(getComputedStyle(e))]);
      for (const ps of PSEUDO) { const c = getComputedStyle(e, ps); if (c.content && c.content !== "none" && c.content !== "normal") out.push([i + " " + nome(e) + ps, valores(c)]); }
      if (e.matches("input, textarea")) out.push([i + " " + nome(e) + "::placeholder", valores(getComputedStyle(e, "::placeholder"))]);
    }
    return out;
  }
  const tokens = () => { const cs = getComputedStyle(document.documentElement), o = {}; for (const n of Array.from(cs)) if (n.startsWith("--")) o[n] = cs.getPropertyValue(n).trim(); return o; };
  // elementos interativos (e linhas de tabela, por causa de tbody tr:hover), marcados para o CDP achá-los
  const INTER = "a[href], button, input, select, textarea, summary, label, tbody tr, [tabindex], .chip, .nav-link, .qa, .appt, .act-btn, .settings-theme-option, .settings-toggle-row, #paleta-lista li";
  const marcar = (escopo) => { document.querySelectorAll("[data-b5i]").forEach((e) => e.removeAttribute("data-b5i"));
    const l = [...new Set([...document.querySelectorAll(escopo)].flatMap((r) => [...(r.matches(INTER) ? [r] : []), ...r.querySelectorAll(INTER)]))];
    l.forEach((e, i) => e.setAttribute("data-b5i", String(i))); return l.map(nome); };
  return { PROPS, coletar, tokens, marcar };
})();`;

const sha = (b) => createHash("sha256").update(b).digest("hex").slice(0, 16);
const slug = (r) => r.replace(/[?=/]/g, "-");

async function preparar(nav, raiz) {
  const srv = await servidor(raiz);
  const ctx = await nav.newContext({ viewport: { width: 1280, height: 900 }, timezoneId: "America/Sao_Paulo", locale: "pt-BR" });
  const page = await ctx.newPage(); await page.clock.setFixedTime(new Date(HOJE + "T14:20:00-03:00"));
  await abrir(page, srv.url); await configurarAdmin(page); await semearRico(page);
  const cdp = await ctx.newCDPSession(page); await cdp.send("DOM.enable"); await cdp.send("CSS.enable");
  return { srv, ctx, page, cdp };
}

async function main() {
  const dirAntes = versaoGit(REF); if (!dirAntes) throw new Error("referência não encontrada: " + REF);
  let dirDepois;
  if (CONTROLE) dirDepois = versaoGit(REF); // controle: a mesma versão dos dois lados (mede o ruído do próprio método)
  else if (ARVORE) dirDepois = versaoAtual();
  else { // base + css/ da árvore de trabalho; o build oficial refaz a integridade (js/versao.js) dessa cópia
    dirDepois = versaoGit(REF); rmSync(path.join(dirDepois, "css"), { recursive: true, force: true }); cpSync(path.join(RAIZ, "css"), path.join(dirDepois, "css"), { recursive: true });
    execFileSync("python3", [path.join(RAIZ, "tools/construir_pwa.py"), "--raiz", dirDepois, "--quieto"], { stdio: "inherit" });
  }
  const nav = await navegador();
  const A = await preparar(nav, dirAntes), D = await preparar(nav, dirDepois), AMBOS = [A, D];
  rmSync(path.join(SAIDA, "capturas"), { recursive: true, force: true });
  for (const l of ["antes", "depois"]) mkdirSync(path.join(SAIDA, "capturas", l), { recursive: true });
  mkdirSync(path.join(SAIDA, "medidas"), { recursive: true });

  const resumo = { antes: REF, depois: CONTROLE ? "controle: a mesma referência (antes × antes)" : ARVORE ? "árvore de trabalho inteira" : `${REF.slice(0, 7)} + css/ da árvore de trabalho (build oficial)`, data_relogio: HOJE, rotas: ROTAS, extras: EXTRAS, larguras: LARGURAS.map((l) => l[0]), cenas: [] };
  const diferencas = [], pixels = [], tokens = {}, t0 = Date.now(), seg = () => Math.round((Date.now() - t0) / 1000);
  const cada = (fn) => Promise.all(AMBOS.map(fn));

  const tema = (t) => cada(({ page }) => page.evaluate(async (v) => { const Db = await import("./js/data/database.js"); await Db.definirConfig("tema", v); }, t));
  async function ir(rota) {
    await cada(async ({ page, srv }) => {
      await page.evaluate(() => { location.hash = "#/neutra-b5"; }); await page.waitForSelector("#vista .empty-state", { timeout: 15000 });
      await page.evaluate(() => document.querySelectorAll("#vista > *").forEach((e) => e.setAttribute("data-anterior", "")));
      await page.goto(srv.url + "#/" + rota); await page.waitForSelector("#vista > *:not(.skeleton):not([data-anterior])", { timeout: 15000 });
      await page.addStyleTag({ content: "*,*::before,*::after{transition:none!important;animation:none!important;caret-color:transparent!important}" });
      await page.evaluate(() => document.fonts.ready); await page.evaluate(COLETOR);
    });
  }
  /** Compara uma coleta das duas versões; registra as diferenças. */
  function comparar(cena, a, d, props) {
    const r = { cena, elementos: a.length, valores: a.length * props.length, diferentes: 0 };
    if (a.length !== d.length) { r.estrutura = `${a.length} × ${d.length} elementos`; diferencas.push({ cena, estrutura: r.estrutura }); }
    for (let i = 0; i < Math.min(a.length, d.length); i++) {
      if (a[i][0] !== d[i][0]) { diferencas.push({ cena, estrutura: `${a[i][0]} × ${d[i][0]}` }); r.diferentes++; continue; }
      if (a[i][1] === d[i][1]) continue;
      const va = a[i][1].split("\u0001"), vd = d[i][1].split("\u0001");
      for (let k = 0; k < props.length; k++) if (va[k] !== vd[k]) { r.diferentes++; diferencas.push({ cena, elemento: a[i][0], propriedade: props[k], antes: va[k], depois: vd[k] }); }
    }
    resumo.cenas.push(r); return r;
  }
  let PROPS = null;
  /** Espera o DOM parar de mudar (gráficos e listas que se redesenham depois da carga): 300 ms sem mutação, até 5 s. */
  const estavel = () => cada(({ page }) => page.evaluate(() => new Promise((ok) => { let t = setTimeout(fim, 300); const lim = setTimeout(fim, 5000);
    const mo = new MutationObserver(() => { clearTimeout(t); t = setTimeout(fim, 300); }); mo.observe(document.documentElement, { subtree: true, childList: true, attributes: true, characterData: true });
    function fim() { mo.disconnect(); clearTimeout(t); clearTimeout(lim); ok(); } })));
  const coletar = async (cena) => { await estavel(); const [a, d] = await cada(({ page }) => page.evaluate(() => ({ props: __b5.PROPS, dados: __b5.coletar() }))); PROPS = a.props; return comparar(cena, a.dados, d.dados, a.props); };
  /** Pixels diferentes entre duas capturas PNG: quantidade, maior diferença de canal, caixa e o elemento no centro dela. */
  const difPixels = (x, y) => D.page.evaluate(async ([x, y]) => {
    const img = async (b) => createImageBitmap(await (await fetch("data:image/png;base64," + b)).blob());
    const [i1, i2] = [await img(x), await img(y)]; if (i1.width !== i2.width || i1.height !== i2.height) return { n: -1, tamanho: `${i1.width}x${i1.height} × ${i2.width}x${i2.height}` };
    const px = (i) => { const c = new OffscreenCanvas(i.width, i.height), g = c.getContext("2d"); g.drawImage(i, 0, 0); return g.getImageData(0, 0, i.width, i.height).data; };
    const [p1, p2] = [px(i1), px(i2)]; let n = 0, dmax = 0, x0 = 1e9, x1 = -1, y0 = 1e9, y1 = -1;
    for (let k = 0; k < p1.length; k += 4) { const d = Math.max(Math.abs(p1[k] - p2[k]), Math.abs(p1[k+1] - p2[k+1]), Math.abs(p1[k+2] - p2[k+2])); if (!d) continue;
      n++; dmax = Math.max(dmax, d); const q = k / 4, cx = q % i1.width, cy = Math.floor(q / i1.width); x0 = Math.min(x0, cx); x1 = Math.max(x1, cx); y0 = Math.min(y0, cy); y1 = Math.max(y1, cy); }
    if (!n) return { n };
    const e = document.elementFromPoint((x0 + x1) / 2 - scrollX, (y0 + y1) / 2 - scrollY);
    return { n, delta_max: dmax, caixa: `x ${x0}–${x1}, y ${y0}–${y1}`, elemento: e ? e.tagName.toLowerCase() + (e.className && typeof e.className === "string" ? "." + e.className.trim().split(/\s+/).join(".") : "") : null };
  }, [x.toString("base64"), y.toString("base64")]);
  const foto = () => cada(({ page }) => page.screenshot({ fullPage: true, animations: "disabled", caret: "hide" }));
  async function capturar(nome, salvar) {
    const [pa, pd] = await foto();
    const reg = { nome, antes: sha(pa), depois: sha(pd), iguais: pa.equals(pd) };
    if (!reg.iguais) {
      const dp = await difPixels(pa, pd); reg.pixels_diferentes = dp.n; Object.assign(reg, { delta_max: dp.delta_max, caixa: dp.caixa, elemento_na_caixa: dp.elemento, tamanho: dp.tamanho });
      // texto diferente entre as duas cópias (endereço/porta do servidor local, uso de armazenamento…) não é diferença de estilo
      const [ta, td] = await cada(({ page }) => page.evaluate(() => document.body.innerText.split("\n")));
      const so = (x, y) => x.filter((l) => !y.includes(l)); reg.texto_diferente = { antes: so(ta, td), depois: so(td, ta) };
      if (reg.texto_diferente.antes.length || reg.texto_diferente.depois.length) reg.classificacao = "conteúdo variável entre as duas cópias (não é estilo)";
      else { // mesmo texto e mesmos estilos computados: captura de novo (até 2 vezes). Diferença de estilo persiste; oscilação de rasterização some.
        for (let k = 1; k <= 2 && !reg.classificacao; k++) { const [qa, qd] = await foto(); if (qa.equals(qd)) reg.classificacao = `oscilação de rasterização: igual na ${k}ª nova captura`; }
        // Δ de 1/255 num canal, em poucos pixels de borda anti-serrilhada: acontece também no controle antes × antes
        // (--controle; medidas/controle-antes-x-antes/), entre duas instâncias do navegador com o MESMO código
        if (!reg.classificacao && reg.delta_max === 1 && reg.pixels_diferentes <= 20) reg.classificacao = "ruído de rasterização: Δ máx 1/255 em poucos pixels (ocorre também no controle antes × antes)";
        reg.classificacao ||= "A CLASSIFICAR: persistiu em 3 capturas";
      }
    }
    pixels.push(reg);
    if (salvar) for (const [l, { page }] of [["antes", A], ["depois", D]]) await page.screenshot({ path: path.join(SAIDA, "capturas", l, nome + ".jpg"), type: "jpeg", quality: 70, fullPage: true, animations: "disabled", caret: "hide" });
  }
  /** Estados: :hover e :focus+:focus-visible forçados (CDP) em cada elemento interativo do escopo; compara o elemento e
   *  até 40 descendentes. O shell (menu lateral, barra superior e inferior) entra uma vez por tema e largura (em Hoje);
   *  nas demais rotas, o conteúdo da tela (#vista); nos componentes, o próprio componente. */
  async function estados(cena, escopo = "#vista") {
    await estavel();
    const marcar = async () => { const [na, nd] = await cada(({ page }) => page.evaluate((e) => __b5.marcar(e), escopo));
      const nos = await cada(async ({ cdp }) => { const { root } = await cdp.send("DOM.getDocument", { depth: -1 }); return (await cdp.send("DOM.querySelectorAll", { nodeId: root.nodeId, selector: "[data-b5i]" })).nodeIds; });
      return { na, nd, nos }; };
    let { na, nd, nos } = await marcar();
    if (na.length !== nd.length || nos[0].length !== na.length || nos[1].length !== nd.length) { diferencas.push({ cena: cena + " :estados", estrutura: `${na.length} × ${nd.length} interativos` }); return; }
    const tot = { cena: cena + " :hover/:focus", elementos: 0, valores: 0, diferentes: 0, interativos: na.length, ignorados: [] };
    const forcarEm = (i, classes) => Promise.all(AMBOS.map(({ cdp }, j) => cdp.send("CSS.forcePseudoState", { nodeId: nos[j][i], forcedPseudoClasses: classes })));
    for (let i = 0; i < na.length; i++) for (const forcar of [["hover"], ["focus", "focus-visible"]]) {
      try { await forcarEm(i, forcar); }
      catch (_) { // o DOM trocou o nó (redesenho): marca de novo e tenta uma vez; se não der, registra como ignorado
        await estavel(); ({ na, nd, nos } = await marcar());
        try { if (na.length !== nd.length) throw new Error("estrutura"); await forcarEm(i, forcar); } catch (e) { tot.ignorados.push(`${forcar.join("+")} [${i}] ${na[i] || "?"}`); continue; }
      }
      const [a, d] = await cada(({ page }) => page.evaluate((k) => __b5.coletar(document.querySelector(`[data-b5i="${k}"]`), 40), i));
      await forcarEm(i, []).catch(() => {});
      const r = comparar(`${cena} :${forcar.join("+")} [${i}] ${na[i]}`, a, d, PROPS); resumo.cenas.pop();
      tot.elementos += r.elementos; tot.valores += r.valores; tot.diferentes += r.diferentes;
    }
    resumo.cenas.push(tot);
    if (tot.ignorados.length) process.stdout.write(`  ${cena}: ${tot.ignorados.length} estado(s) ignorado(s) (nó trocado pelo app)\n`);
  }

  for (const t of TEMAS) {
    await tema(t);
    for (const [w, h] of LARGURAS) {
      await cada(({ page }) => page.setViewportSize({ width: w, height: h }));
      for (const rota of [...ROTAS, ...EXTRAS].filter((r) => !SO || SO.test(r))) {
        const cena = `${t} ${w} ${rota}`; await ir(rota);
        const r = await coletar(cena); process.stdout.write(`[${seg()}s] ${cena}: ${r.elementos} el., ${r.diferentes} dif.\n`);
        if (ROTAS.includes(rota)) await capturar(`${t}-${w}-${slug(rota)}`, t === "escuro");
        if (!RAPIDO) await estados(cena, rota === "hoje" ? "body" : "#vista");
        if (rota === "hoje" && w === 1280) { const [ta, td] = await cada(({ page }) => page.evaluate(() => __b5.tokens())); tokens[t] = { antes: ta, depois: td }; }
      }
      // Componentes sobrepostos: diálogos, paleta, busca, folhas, alertas, faixas, mensagens
      const comp = async (nome, acao) => { if (SO && !SO.test(nome.nome)) return; await ir(nome.rota); await cada(({ page }) => acao(page)); await cada(({ page }) => page.evaluate(COLETOR));
        const cena = `${t} ${w} componente: ${nome.nome}`, r = await coletar(cena); process.stdout.write(`${cena}: ${r.elementos} el., ${r.diferentes} dif.\n`);
        await capturar(`${t}-${w}-componente-${slug(nome.nome)}`, t === "escuro"); if (!RAPIDO) await estados(cena, nome.escopo); };
      await comp({ nome: "dialogo-perigo", rota: "servicos", escopo: ".modal-scrim" },(p) => p.evaluate(async () => { const U = await import("./js/ui/util.js"); U.confirmar("Excluir este serviço de teste?"); await new Promise((r) => setTimeout(r, 50)); }));
      await comp({ nome: "dialogo-campo", rota: "usuarios", escopo: ".modal-scrim" }, (p) => p.evaluate(async () => { const U = await import("./js/ui/util.js"); U.pedir("Nova senha", { rotulo: "Senha", tipo: "password" }); await new Promise((r) => setTimeout(r, 50)); }));
      await comp({ nome: "dialogo-comparar", rota: "clientes", escopo: ".modal-scrim" }, (p) => p.evaluate(async () => { const U = await import("./js/ui/util.js"); U.comparar("Conflito de edição", { corpo: "Outra aba salvou antes.", itens: [{ rotulo: "Sua versão", valor: "Texto A" }, { rotulo: "Versão salva", valor: "Texto B" }] }); await new Promise((r) => setTimeout(r, 50)); }));
      await comp({ nome: "paleta", rota: "hoje", escopo: "#paleta" }, async (p) => { await p.keyboard.press("Control+k"); await p.waitForSelector("#paleta:not([hidden])"); await p.keyboard.type("a"); });
      if (w >= 700) await comp({ nome: "busca", rota: "hoje", escopo: ".global-search" }, async (p) => { await p.fill("#busca-global", "Ana"); await p.waitForTimeout(400); });
      if (w < 700) await comp({ nome: "folha-mais", rota: "hoje", escopo: "#folha-mais" }, async (p) => { await p.click("#abrir-mais"); await p.waitForSelector("#folha-mais:not([hidden])"); });
      if (w < 700) await comp({ nome: "folha-acoes", rota: "hoje", escopo: "#folha-acoes" }, async (p) => { await p.click("#abrir-acoes"); await p.waitForSelector("#folha-acoes:not([hidden])"); });
      await comp({ nome: "alertas-e-faixas", rota: "hoje", escopo: "#alertas, .update-banner, .offline-banner" }, (p) => p.evaluate(async () => {
        const U = await import("./js/ui/util.js"); U.toast("Salvo com sucesso."); U.toast("Atenção: confira os dados.", "aviso"); U.toast("Não foi possível salvar.", "erro"); U.avisoConflito("Outra aba alterou este registro.");
        for (const id of ["update-banner", "aviso-backup", "offline-banner"]) { const e = document.getElementById(id); if (e) { e.hidden = false; if (!e.textContent.trim()) e.textContent = "Faça um backup: o último tem mais de 7 dias."; } }
      }));
      await comp({ nome: "privacidade", rota: "painel", escopo: "#vista, #privacidade-btn" }, (p) => p.click("#privacidade-btn"));
      await cada(({ page }) => page.evaluate(() => document.documentElement.classList.remove("privacy")));
    }
  }
  if (!SO || SO.test("entrar")) // Tela de entrada (sem sessão): o app não aplica tema antes do login; com o atributo do escuro forçado cobre .login-page/.login-card
  for (const t of TEMAS) for (const [w, h] of LARGURAS) {
    await cada(async ({ page, srv }) => { await page.setViewportSize({ width: w, height: h }); await page.evaluate(async () => (await import("./js/data/usuarios.js")).sair()); await page.goto(srv.url + "#/entrar"); await page.reload(); await page.waitForSelector('form#f input[name="senha"]');
      await page.evaluate((v) => document.documentElement.setAttribute("data-theme", v), t === "escuro" ? "dark" : "light");
      await page.addStyleTag({ content: "*,*::before,*::after{transition:none!important;animation:none!important;caret-color:transparent!important}" }); await page.evaluate(COLETOR); });
    const cena = `${t} ${w} entrar (sem sessão${t === "escuro" ? ", tema forçado" : ""})`, r = await coletar(cena); process.stdout.write(`${cena}: ${r.elementos} el., ${r.diferentes} dif.\n`);
    await capturar(`${t}-${w}-entrar`, t === "escuro"); if (!RAPIDO) await estados(cena, "body");
    await cada(async ({ page }) => { await page.fill('input[name="usuario"]', "admin"); await page.fill('input[name="senha"]', "senha-de-teste-123"); await page.click('form#f button[type="submit"]'); await page.waitForSelector("#vista"); });
  }

  const tot = (k) => resumo.cenas.reduce((s, c) => s + (c[k] || 0), 0);
  const porTema = (t) => { const cs = resumo.cenas.filter((c) => c.cena.startsWith(t + " ")); return { cenas: cs.length, elementos: cs.reduce((s, c) => s + c.elementos, 0), valores: cs.reduce((s, c) => s + c.valores, 0), diferentes: cs.reduce((s, c) => s + c.diferentes, 0) }; };
  resumo.totais = { elementos: tot("elementos"), valores: tot("valores"), diferentes: tot("diferentes"), claro: porTema("claro"), escuro: porTema("escuro"),
    estados_ignorados: resumo.cenas.reduce((s, c) => s + (c.ignorados ? c.ignorados.length : 0), 0),
    capturas_diferentes_por_classificacao: pixels.filter((p) => !p.iguais).reduce((o, p) => { const k = p.classificacao.replace(/ na \d.ª nova captura| na \dª nova captura/, ""); o[k] = (o[k] || 0) + 1; return o; }, {}),
    capturas: pixels.length, capturas_iguais: pixels.filter((p) => p.iguais).length,
    capturas_claro_iguais: `${pixels.filter((p) => p.nome.startsWith("claro") && p.iguais).length}/${pixels.filter((p) => p.nome.startsWith("claro")).length}`,
    capturas_escuro_iguais: `${pixels.filter((p) => p.nome.startsWith("escuro") && p.iguais).length}/${pixels.filter((p) => p.nome.startsWith("escuro")).length}` };
  const difTokens = {}; for (const [t, { antes, depois }] of Object.entries(tokens)) {
    difTokens[t] = { acrescentados: Object.fromEntries(Object.entries(depois).filter(([k]) => !(k in antes))), removidos: Object.fromEntries(Object.entries(antes).filter(([k]) => !(k in depois))),
      alterados: Object.fromEntries(Object.entries(depois).filter(([k, v]) => k in antes && antes[k] !== v).map(([k, v]) => [k, { antes: antes[k], depois: v }])) }; }
  writeFileSync(path.join(SAIDA, "medidas", "resumo.json"), JSON.stringify(resumo, null, 1));
  writeFileSync(path.join(SAIDA, "medidas", "diferencas.json"), JSON.stringify(diferencas, null, 1));
  writeFileSync(path.join(SAIDA, "medidas", "tokens.json"), JSON.stringify(difTokens, null, 1));
  writeFileSync(path.join(SAIDA, "medidas", "pixels.json"), JSON.stringify(pixels, null, 1));
  console.log(JSON.stringify(resumo.totais, null, 1));
  for (const x of AMBOS) await x.srv.fechar(); await nav.close(); limpar(dirAntes, dirDepois);
}
main().catch((e) => { console.error(e); process.exit(1); });
