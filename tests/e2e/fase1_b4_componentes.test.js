// 11.10.5 — Fase 1 da auditoria UX/UI, bloco B4 sem G3 (CP1, U1, CP3, AC5). Regressão, em Chromium:
//  - CP1: <button class="text-link"> sem fundo nem borda nativos, com a mesma fonte do link real, contraste ≥ 4,5:1,
//    altura ≥ 24 px, foco visível por teclado e variante de perigo (Desativar, Excluir) nos temas claro e escuro,
//    em 390, 768, 1024 e 1280 px; em tela de toque, área de toque ampliada;
//  - U1: a tela de Usuários mostra o nome do perfil (Recepção, Funcionário, Administrador) e nunca o valor gravado;
//    o seletor não corta o texto; o valor persistido continua "recepcao"/"funcionario";
//  - CP3: o aviso "Atualizar agora" usa o diálogo do app (não o do navegador): foco preso, Escape e Cancelar não
//    atualizam, o foco volta ao botão, confirmar pede a atualização;
//  - AC5: as abas do Financeiro marcam só a aba ativa com aria-current="page".
// G3 (hierarquia dos KPIs) não faz parte deste bloco.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { semNavegador, versaoAtual, servidor, navegador, abrir, configurarAdmin, limpar, gravarSaida } from "./_ambiente.js";

const LARGURAS = [390, 768, 1024, 1280];
const ROTAS = ["servicos", "despesas", "usuarios", "dados", "manutencao"];
const HOJE = "2026-12-10";
let dir, srv, nav, ctx, page; const resultado = { cp1: [], u1: {}, cp3: {}, ac5: [] };
const T = (nome, fn) => test(nome, { skip: semNavegador }, fn);

async function semearB4(p) {
  await p.evaluate(async (h) => {
    const Srv = await import("./js/data/servicos.js"), Fin = await import("./js/data/financeiro.js"), U = await import("./js/data/usuarios.js"), B = await import("./js/data/backup.js");
    for (const [nome, categoria, duracao_min, preco_centavos] of [["Corte feminino", "Cabelo", 60, 9000], ["Manicure", "Unhas", 40, 3500]]) await Srv.salvar({ nome, categoria, duracao_min, preco_centavos, ativo: true });
    const inativo = await Srv.salvar({ nome: "Hidratação profunda", categoria: "Cabelo", duracao_min: 60, preco_centavos: 12000, ativo: true }); await Srv.alternar(inativo);
    await Fin.salvarDespesa({ descricao: "Produtos de coloração", categoria: "Produtos e materiais", data: h, valor_centavos: 48000, forma_pagamento: "Pix" });
    await U.criar({ nome: "Joana Recepção", usuario: "joana", perfil: "recepcao", senha: "senha-de-teste-123" });
    await U.criar({ nome: "Paulo Funcionário", usuario: "paulo", perfil: "funcionario", senha: "senha-de-teste-123" });
    await B.snapshot("manual");
  }, HOJE);
}

before(async () => {
  if (semNavegador) return;
  dir = versaoAtual(); srv = await servidor(dir); nav = await navegador();
  ctx = await nav.newContext({ viewport: { width: 390, height: 844 }, timezoneId: "America/Sao_Paulo", locale: "pt-BR" });
  page = await ctx.newPage(); await page.clock.setFixedTime(new Date(HOJE + "T14:20:00-03:00"));
  await abrir(page, srv.url); await configurarAdmin(page); await semearB4(page);
});
after(async () => { if (semNavegador) return; gravarSaida("fase1_b4_componentes.json", resultado); await nav.close(); await srv.fechar(); limpar(dir); });

async function ir(rota, p = page) {
  await p.evaluate(() => { location.hash = "#/neutra-b4"; }); await p.waitForSelector("#vista .empty-state", { timeout: 15000 });
  await p.evaluate(() => document.querySelectorAll("#vista > *").forEach((e) => e.setAttribute("data-anterior", "")));
  await p.goto(srv.url + "#/" + rota); await p.waitForSelector("#vista > *:not(.skeleton):not([data-anterior])", { timeout: 15000 });
  await p.addStyleTag({ content: "*,*::before,*::after{transition:none!important;animation:none!important}" }); await p.waitForTimeout(80);
}
const tema = (t) => page.evaluate(async (v) => (await import("./js/data/database.js")).definirConfig("tema", v), t);

// Contraste real: compõe as camadas de fundo (com transparência) até a primeira opaca (mesma régua do bloco B1).
const LIB = `window.__c = (() => {
  const cor = (s) => { let m = s.match(/^rgba?\\(([^)]+)\\)/); if (m) { const v = m[1].split(/[ ,/]+/).filter(Boolean).map(Number); return [v[0]/255, v[1]/255, v[2]/255, v[3] ?? 1]; }
    m = s.match(/^color\\(srgb ([^)]+)\\)/); if (m) { const v = m[1].split(/[ /]+/).filter(Boolean).map(Number); return [v[0], v[1], v[2], v[3] ?? 1]; }
    if (s === "transparent") return [0,0,0,0]; throw new Error("cor? " + s); };
  const sobre = (f, b) => { const a = f[3] + b[3] * (1 - f[3]); if (!a) return [0,0,0,0]; return [0,1,2].map((i) => (f[i]*f[3] + b[i]*b[3]*(1-f[3])) / a).concat(a); };
  const fundo = (e) => { const pilha = []; for (let x = e; x; x = x.parentElement) { const b = cor(getComputedStyle(x).backgroundColor); if (b[3] > 0) pilha.push(b); if (b[3] >= 0.999) break; }
    let r = [1,1,1,1]; if (!pilha.length || pilha[pilha.length-1][3] < 0.999) { const h = cor(getComputedStyle(document.documentElement).backgroundColor); r = h[3] >= .999 ? h : [1,1,1,1]; }
    for (let i = pilha.length - 1; i >= 0; i--) r = sobre(pilha[i], r); return r; };
  const lum = (c) => c.slice(0,3).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
  const razao = (a, b) => { const x = lum(a), y = lum(b); return Math.round(((Math.max(x,y)+.05)/(Math.min(x,y)+.05))*100)/100; };
  const hex = (c) => "#" + c.slice(0,3).map((v) => Math.round(v*255).toString(16).padStart(2,"0")).join("");
  const texto = (e) => { const bg = fundo(e), fg = sobre(cor(getComputedStyle(e).color), bg); return { r: razao(fg, bg), fg: hex(fg), bg: hex(bg) }; };
  return { cor, fundo, razao, texto, hex };
})();`;

/** Todos os <button class="text-link"> visíveis em #vista e no aviso de atualização, com a medida de cada um. */
const medirBotoes = (p = page) => p.evaluate(LIB + `;(() => {
  const vis = (e) => e.getClientRects().length > 0 && getComputedStyle(e).visibility !== "hidden";
  const link = [...document.querySelectorAll("#vista a.text-link")].find(vis);
  return [...document.querySelectorAll("#vista button.text-link, #update-banner button.text-link")].filter(vis).map((b) => { const cs = getComputedStyle(b), r = b.getBoundingClientRect();
    return { texto: b.textContent.trim(), perigo: b.classList.contains("text-link-danger"), fundo: cs.backgroundColor, borda: cs.borderTopWidth + " " + cs.borderTopStyle,
      fonte: cs.fontFamily, peso: cs.fontWeight, tamanho: cs.fontSize, padding: cs.padding, altura: Math.round(r.height * 10) / 10, cor: cs.color, contraste: __c.texto(b).r,
      fonteLink: link ? getComputedStyle(link).fontFamily : null, corLink: link ? getComputedStyle(link).color : null }; });
})()`);

/** Matiz (graus, HSL) de "rgb(r, g, b)" e a menor distância entre dois matizes. */
const matiz = (c) => { const [r, g, b] = c.match(/\d+(\.\d+)?/g).slice(0, 3).map((v) => +v / 255), mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  if (!d) return 0; const h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; return (h * 60 + 360) % 360; };
const distanciaMatiz = (a, b) => { const x = Math.abs(matiz(a) - matiz(b)) % 360; return Math.min(x, 360 - x); };

T("CP1: <button class=\"text-link\"> sem fundo nem borda nativos, legível e com variante de perigo (claro e escuro; 390–1280 px)", async () => {
  const falhas = [];
  try {
    for (const t of ["claro", "escuro"]) {
      await tema(t);
      for (const w of LARGURAS) {
        await page.setViewportSize({ width: w, height: 900 });
        for (const rota of ROTAS) {
          await ir(rota); assert.equal(await page.getAttribute("html", "data-theme"), t === "escuro" ? "dark" : "light");
          const bs = await medirBotoes(); resultado.cp1.push({ tema: t, largura: w, rota, botoes: bs });
          assert.ok(bs.length > 0, `${rota}: nenhum botão text-link visível`);
          for (const b of bs) {
            const id = `${t} ${w}px #/${rota} «${b.texto}»`;
            if (!/rgba\(0, 0, 0, 0\)|transparent/.test(b.fundo)) falhas.push(`${id}: fundo ${b.fundo}`);
            if (!/^0px/.test(b.borda) && !/none/.test(b.borda)) falhas.push(`${id}: borda ${b.borda}`);
            if (!/DM Sans/.test(b.fonte)) falhas.push(`${id}: fonte ${b.fonte}`);
            if (b.fonteLink && b.fonte !== b.fonteLink) falhas.push(`${id}: fonte diferente do link real (${b.fonte} × ${b.fonteLink})`);
            if (b.contraste < 4.5) falhas.push(`${id}: contraste ${b.contraste}`);
            if (b.altura < 24) falhas.push(`${id}: altura ${b.altura}px < 24`);
            if (/^(Desativar|Excluir)$/.test(b.texto) && !b.perigo) falhas.push(`${id}: ação destrutiva sem a variante de perigo`);
            if (b.perigo && b.corLink && b.cor === b.corLink) falhas.push(`${id}: perigo com a mesma cor do link comum`);
            // revisão de Design: no escuro, o perigo é um tom quente bem separado do rosa do link (matiz ≥ 25°)
            if (b.perigo && b.corLink && t === "escuro" && distanciaMatiz(b.cor, b.corLink) < 25) falhas.push(`${id}: perigo (${b.cor}) perto do link (${b.corLink}) no matiz`);
          }
        }
      }
    }
    assert.deepEqual(falhas, []);
  } finally { await tema("claro"); await page.setViewportSize({ width: 390, height: 844 }); }
});

T("CP1: foco por teclado visível nos botões text-link (claro e escuro)", async () => {
  try {
    for (const t of ["claro", "escuro"]) {
      await tema(t); await ir("servicos");
      for (const sel of ["button.text-link-danger[data-alt]", "button.text-link:not(.text-link-danger)[data-alt]"]) {
        await page.locator("#vista h1").first().click(); // começa de um ponto neutro
        // Tab até o botão: o foco chega por teclado (:focus-visible)
        let alvo = null;
        for (let i = 0; i < 60 && !alvo; i++) { await page.keyboard.press("Tab"); alvo = await page.evaluate((s) => document.activeElement?.matches(s) ? document.activeElement.textContent.trim() : null, sel); }
        assert.ok(alvo, `${t}: ${sel} não recebe foco pelo Tab`);
        const f = await page.evaluate(() => { const e = document.activeElement, cs = getComputedStyle(e); return { visivel: e.matches(":focus-visible"), estilo: cs.outlineStyle, largura: parseFloat(cs.outlineWidth), cor: cs.outlineColor }; });
        assert.ok(f.visivel, `${t} «${alvo}»: :focus-visible`); assert.notEqual(f.estilo, "none", `${t} «${alvo}»: sem contorno de foco`);
        assert.ok(f.largura >= 2, `${t} «${alvo}»: contorno de ${f.largura}px`);
      }
    }
  } finally { await tema("claro"); }
});

T("CP1: em tela de toque, o botão text-link ganha área de toque maior (sem mudar o desenho)", async () => {
  const c2 = await nav.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, timezoneId: "America/Sao_Paulo", locale: "pt-BR" });
  try {
    const p = await c2.newPage(); await p.clock.setFixedTime(new Date(HOJE + "T14:20:00-03:00"));
    await abrir(p, srv.url); await configurarAdmin(p); await semearB4(p); await ir("servicos", p);
    const bs = await medirBotoes(p); assert.ok(bs.length > 0);
    for (const b of bs) { assert.equal(b.padding, "8px 4px", `«${b.texto}»`); assert.ok(b.altura >= 32, `«${b.texto}» ${b.altura}px`); assert.match(b.fundo, /rgba\(0, 0, 0, 0\)|transparent/); }
  } finally { await c2.close(); }
});

T("U1: Usuários mostra o nome do perfil, nunca o valor gravado; o seletor não corta o texto; o valor persistido não muda", async () => {
  for (const w of [390, 1280]) {
    await page.setViewportSize({ width: w, height: 900 }); await ir("usuarios");
    const u = await page.evaluate(() => {
      const perfis = [...document.querySelectorAll('#vista td[data-label="Perfil"]')].map((e) => e.textContent.trim());
      const s = document.querySelector('#f-usr select[name="perfil"]'), cs = getComputedStyle(s);
      return { perfis, opcoes: [...s.options].map((o) => [o.value, o.textContent.trim()]), selecionado: s.options[s.selectedIndex].textContent.trim(),
        corta: s.scrollWidth > s.clientWidth + 1, larguraSelect: s.getBoundingClientRect().width, textoDoCampo: (() => { const c = document.createElement("canvas").getContext("2d"); c.font = cs.font; return c.measureText(s.options[s.selectedIndex].textContent).width; })(),
        paddingH: parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight) };
    });
    resultado.u1[w] = u;
    assert.deepEqual([...u.perfis].sort(), ["Administrador", "Funcionário", "Recepção"]);
    for (const v of u.perfis) assert.doesNotMatch(v, /^(admin|recepcao|funcionario)$/);
    assert.deepEqual(u.opcoes, [["recepcao", "Recepção"], ["funcionario", "Funcionário"]], "valores gravados mantidos; rótulos curtos");
    assert.ok(!u.corta, `${w}px: seletor com texto cortado`);
    assert.ok(u.textoDoCampo + u.paddingH <= u.larguraSelect, `${w}px: «${u.selecionado}» (${u.textoDoCampo}px + ${u.paddingH}px) não cabe em ${u.larguraSelect}px`);
  }
  // revisão de Design: em 768 px os rótulos completos não alargam a tabela além da 11.10.4 (698 px com estes 3 usuários);
  // a coluna de ações pode quebrar "Redefinir senha" em duas linhas; em 1024 px ou mais nada quebra
  for (const [w, max] of [[768, 698], [1024, 0], [1280, 0]]) {
    await page.setViewportSize({ width: w, height: 900 }); await ir("usuarios");
    const t = await page.evaluate(() => { const wr = document.querySelector("#vista .table-wrap"); return { sw: wr.scrollWidth, cw: wr.clientWidth, alturas: [...document.querySelectorAll("#vista .row-actions button.text-link")].map((b) => b.getBoundingClientRect().height) }; });
    resultado.u1["tabela" + w] = t;
    if (max) assert.ok(t.sw <= max, `${w}px: tabela de Usuários com ${t.sw}px (11.10.4: ${max}px)`);
    else { assert.ok(t.sw <= t.cw, `${w}px: tabela rola na horizontal`); for (const h of t.alturas) assert.ok(h < 30, `${w}px: ação quebrou em duas linhas (${h}px)`); }
  }
  await page.setViewportSize({ width: 390, height: 844 });
  // cria pelo formulário: o valor gravado continua o interno
  await page.fill('#f-usr input[name="nome"]', "Rita Teste"); await page.fill('#f-usr input[name="usuario"]', "rita");
  await page.selectOption('#f-usr select[name="perfil"]', "funcionario"); await page.fill('#f-usr input[name="senha"]', "senha-de-teste-123");
  await page.click('#f-usr button[type="submit"]'); await page.waitForSelector('#vista td[data-label="Usuário"]:text-is("rita")');
  const gravado = await page.evaluate(async () => (await (await import("./js/data/usuarios.js")).listar()).map((u) => [u.usuario, u.perfil]));
  assert.deepEqual(gravado.find((x) => x[0] === "rita"), ["rita", "funcionario"]);
  assert.deepEqual(gravado.find((x) => x[0] === "joana"), ["joana", "recepcao"]);
  const linha = await page.textContent('#vista tr:has(td:text-is("rita")) td[data-label="Perfil"]'); assert.equal(linha.trim(), "Funcionário");
});

async function avisoAtualizacao() {
  await page.evaluate(async () => {
    window.__mocksB4 = { getRegistration: navigator.serviceWorker.getRegistration }; window.__pedidosSW = []; window.__dialogoNativo = 0;
    Object.defineProperty(navigator.serviceWorker, "getRegistration", { configurable: true, value: async () => ({ waiting: { postMessage: (m) => window.__pedidosSW.push(m) } }) });
    window.__swAguardando = {};
    await (await import("./js/data/database.js")).definirConfig("backup_antes_atualizar", "0");
  });
  await ir("hoje"); await page.waitForSelector("#update-banner:not([hidden]) #botao-atualizar");
}
async function desfazerAviso() {
  await page.evaluate(async () => {
    const m = window.__mocksB4; if (m) { Object.defineProperty(navigator.serviceWorker, "getRegistration", { configurable: true, value: m.getRegistration }); delete window.__mocksB4; }
    delete window.__swAguardando; window.__atualizacaoPedida = false; document.getElementById("update-banner").hidden = true;
    await (await import("./js/data/database.js")).definirConfig("backup_antes_atualizar", "1");
  }).catch(() => {});
}
const copias = () => page.evaluate(async () => (await (await import("./js/data/backup.js")).snapshots()).length);

T("CP3: Atualizar agora sem backup usa o diálogo do app; Escape e Voltar não atualizam e o foco volta ao botão", async () => {
  let nativos = 0; const contar = (d) => { nativos++; d.dismiss().catch(() => {}); }; page.on("dialog", contar);
  try {
    await avisoAtualizacao(); const antes = await copias();
    for (const modo of ["Escape", "Voltar"]) { // 11.13.0 (B9, H4): o botão que desiste é "Voltar"
      await page.focus("#botao-atualizar"); await page.keyboard.press("Enter");
      const dlg = page.locator('.modal[role="alertdialog"]'); await dlg.waitFor();
      const d = await page.evaluate(() => { const m = document.querySelector('.modal[role="alertdialog"]'), t = document.getElementById(m.getAttribute("aria-labelledby"));
        return { modal: m.getAttribute("aria-modal"), titulo: t && t.textContent.trim(), botoes: [...m.querySelectorAll("button")].map((b) => b.textContent.trim()).filter(Boolean),
          focoDentro: m.contains(document.activeElement), perigo: m.classList.contains("perigo") }; });
      resultado.cp3[modo] = d;
      assert.equal(d.modal, "true"); assert.equal(d.titulo, "Atualizar sem backup"); assert.ok(d.focoDentro, "foco dentro do diálogo");
      assert.deepEqual(d.botoes, ["Voltar", "Atualizar sem backup"], JSON.stringify(d.botoes));
      assert.ok(d.perigo, "ação destrutiva identificada (diálogo de perigo)");
      for (let i = 0; i < 6; i++) { await page.keyboard.press("Tab"); assert.ok(await page.evaluate(() => !!document.activeElement.closest('.modal[role="alertdialog"]')), "Tab sai do diálogo"); }
      await page.keyboard.press("Shift+Tab"); assert.ok(await page.evaluate(() => !!document.activeElement.closest('.modal[role="alertdialog"]')), "Shift+Tab sai do diálogo");
      if (modo === "Escape") await page.keyboard.press("Escape"); else await page.click('.modal[role="alertdialog"] [data-no]');
      await page.waitForSelector('.modal[role="alertdialog"]', { state: "detached" });
      const est = await page.evaluate(() => { const b = document.getElementById("botao-atualizar"); return { pedidos: window.__pedidosSW, desativado: b.disabled, texto: b.textContent, foco: document.activeElement === b }; });
      assert.deepEqual(est, { pedidos: [], desativado: false, texto: "Atualizar agora", foco: true }, modo);
    }
    assert.equal(await copias(), antes, "cancelar não cria cópia");
    // confirmar: a atualização é pedida (sem backup, como escolhido)
    await page.click("#botao-atualizar"); await page.click('.modal[role="alertdialog"] [data-ok]');
    await page.waitForFunction(() => window.__pedidosSW.length > 0, null, { timeout: 10000 });
    assert.deepEqual(await page.evaluate(() => window.__pedidosSW), ["pular-espera"]);
    assert.equal(nativos, 0, "nenhum diálogo nativo do navegador");
  } finally { page.off("dialog", contar); await desfazerAviso(); }
});

T("AC5: abas do Financeiro marcam só a aba ativa com aria-current=\"page\" (mesma aparência e mesmos endereços)", async () => {
  for (const [aba, rota] of [["resumo", "financeiro"], ["recebimentos", "financeiro?aba=recebimentos"], ["pendencias", "financeiro?aba=pendencias"]]) {
    await ir(rota);
    const abas = await page.evaluate(() => { const nav = [...document.querySelectorAll("#vista a")].filter((a) => /#\/financeiro/.test(a.getAttribute("href") || "") && a.closest("nav, .tabs, [role=tablist], .segmented, .finance-tabs"));
      return nav.map((a) => ({ href: a.getAttribute("href"), ativa: a.classList.contains("active"), atual: a.getAttribute("aria-current"), texto: a.textContent.trim() })); });
    resultado.ac5.push({ aba, abas });
    assert.equal(abas.length, 3, JSON.stringify(abas));
    assert.equal(abas.filter((a) => a.atual === "page").length, 1, `${aba}: exatamente uma aba com aria-current`);
    for (const a of abas) assert.equal(a.atual === "page", a.ativa, `${aba}: «${a.texto}» aria-current=${a.atual} active=${a.ativa}`);
    for (const a of abas) assert.ok(a.atual === null || a.atual === "page", "nenhum outro valor");
  }
});
