import { abrir, config, sessao, agora, migracoesPendentes, executarMigracoes, quandoSessaoEncerrar, MSG_SESSAO_ENCERRADA } from "./data/database.js";
import * as Man from "./data/manutencao.js";
import { pode } from "./data/permissoes.js";
import * as Usr from "./data/usuarios.js";
import * as Bkp from "./data/backup.js";
import { contar } from "./data/database.js";
import { esc, toast, esqueleto, confirmar, plural } from "./ui/util.js";
import { ic, tile } from "./ui/icones.js";
import { montar, rede } from "./ui/shell.js";
import { ROTAS, mostrarPrevia, painelDesfazer, erroNaPrevia, novaLeitura, leituraDescartada } from "./ui/views.js";
import * as Rst from "./data/restauracao.js";
import { marcarInstalacao } from "./data/diagnostico.js";
import "./ui/tabelas.js"; // 11.11.0 (B7): indicação de rolagem horizontal nas tabelas

const raiz = () => document.body;
/** 11.14.0 (B10): a classe "tela-hoje" no <body> é o escopo do piloto de elevação (css/ds11.css, seção 14). Ela só existe enquanto a tela
 *  Hoje está desenhada: rotear() a retira ao navegar para qualquer outro destino, em erro, redirecionamento e login, e só a põe depois
 *  de desenhar uma rota que se declara "hoje" (campo `tela` do retorno). O estado nunca fica à espera de outra tela. */
const marcaHoje = (ativa) => document.body.classList.toggle("tela-hoje", !!ativa);
const PERM = { painel: "financeiro.ler", agenda: "agenda.ler", atendimento: "agenda.ler", atendimentos: "agenda.ler", clientes: "clientes.ler", cliente: "clientes.ler", servicos: "servicos.ler", servico: "servicos.gravar", financeiro: "financeiro.ler", despesas: "despesas.gravar", dados: "dados.gerir", privacidade: "dados.gerir", usuarios: "usuarios.gerir", config: "config.gerir", manutencao: "dados.gerir", desfazer: "dados.gerir", auditoria: "config.gerir", integridade: "dados.gerir" };
let relogio = null;

function tela(titulo, corpo) {
  marcaHoje(false); // telas de entrada (login, configuração inicial, restauração) substituem o <body> inteiro: nunca são a Hoje
  raiz().innerHTML = `<main class="login-wrap"><section class="login-card"><div class="login-hero"><span class="brand-mark">S</span><div><span class="eyebrow">Salão.gestão</span></div></div><h1>${titulo}</h1>${corpo}</section></main>`;
  return raiz().querySelector(".login-card");
}
const erroBox = (el) => el.querySelector(".login-erro") || el.insertAdjacentElement("afterbegin", Object.assign(document.createElement("div"), { className: "alert erro login-erro", role: "alert" }));
/** 11.3.1: envio em andamento — botão desabilitado com o texto da etapa; um segundo envio é ignorado; se algo falhar,
 *  o botão volta ao normal e o erro aparece. */
function emAndamento(form, el, acao) {
  const bt = form.querySelector('button[type="submit"]'), original = bt.textContent; let enviando = false;
  const etapa = (t) => { bt.disabled = true; bt.textContent = t; };
  form.onsubmit = async (e) => { e.preventDefault(); if (enviando) return; enviando = true; const d = Object.fromEntries(new FormData(form));
    try { await acao(d, etapa); } catch (err) { bt.disabled = false; bt.textContent = original; enviando = false; erroBox(el).textContent = err.message; } };
}

/** 11.3.2: verificar um arquivo nas telas sem login. A prévia anterior sai da tela, a última escolha sempre vence e um erro
 *  de leitura aparece na própria tela (aqui não há área de avisos). Só lê: nada é gravado antes da confirmação na prévia. */
async function verificarSemLogin(el, f) {
  const vigente = novaLeitura(el, "Verificando o arquivo…");
  try { const rel = await Rst.analisarArquivo(f); if (!vigente()) return leituraDescartada(); await mostrarPrevia(el, rel, f.name, { publico: true, vigente }); }
  catch (err) { if (!vigente()) return leituraDescartada(err); el.querySelector("#arq").value = ""; erroNaPrevia(el, "Não foi possível verificar o arquivo (nada foi alterado)", err); }
}
/** 11.13.1 (P3-04): a marca (salao_marca) vem do localStorage — texto que alguém pode ter mexido. A quantidade só vale se for número
 *  (ou texto numérico), sempre inteira e ≥ 0; qualquer outra coisa (objeto, lista, HTML) conta 0 e não abre a tela nem derruba o boot. */
const qtdMarca = (m) => { const v = m && m.clientes, n = typeof v === "number" || typeof v === "string" ? Number(v) : NaN; return Number.isFinite(n) ? Math.max(0, Math.trunc(n)) : 0; };
async function recuperacao(m) { // dados perdidos: aparelho sem usuários — restauração sem login permitida (D1)
  const qtd = qtdMarca(m), quando = typeof m.quando === "string" ? m.quando : "";
  const el = tela("Seus dados não foram encontrados", `<p>Este aparelho já tinha ${plural(qtd, "cliente cadastrada", "clientes cadastradas")} (última marcação: ${esc(quando)}), mas o banco está vazio. Isso acontece quando os <strong>dados do site são limpos</strong> no navegador, o app é desinstalado ou o modo privado é usado.</p><p class="muted">Não é possível recuperar dados apagados sem um arquivo de backup. Se você tiver um <strong>.salaobackup</strong>, restaure-o abaixo.</p><label class="field">Arquivo de backup<input type="file" id="arq" accept=".salaobackup,.json"></label><div class="form-actions"><button class="button" id="rest">Verificar arquivo</button><button class="button button-light" id="novo">Começar do zero</button></div><div id="previa"></div>`);
  el.querySelector("#novo").onclick = () => { localStorage.removeItem("salao_marca"); location.reload(); };
  el.querySelector("#rest").onclick = async () => { const f = el.querySelector("#arq").files[0]; if (!f) return toast("Escolha o arquivo.", "erro"); await verificarSemLogin(el, f); };
}
function configuracaoInicial() {
  const el = tela("Bem-vinda ao Salão.gestão", `<p class="muted">Seus dados ficam <strong>somente neste dispositivo</strong>. Crie o acesso do administrador.</p><form id="f" class="form-grid"><label class="field field-full">Nome do salão<input name="salao" required maxlength="40"></label><label class="field">Seu nome<input name="nome" required maxlength="60"></label><label class="field">Usuário<input name="usuario" required maxlength="30" autocapitalize="none"></label><label class="field field-full">Senha (mín. 8)<input type="password" name="senha" required minlength="8" autocomplete="new-password"></label><div class="form-actions field-full"><button class="button" type="submit">Criar e entrar</button></div></form><hr><p class="muted">Já tem um backup (.salaobackup) deste aplicativo? <a href="#/restaurar" class="text-link">Restaure agora</a>. A compatibilidade com backups da versão 9.x (servidor) não foi verificada.</p>`);
  emAndamento(el.querySelector("#f"), el, async (d, etapa) => { etapa("Criando o acesso…"); await Usr.configurarPrimeiro(d); await Usr.entrar(d.usuario, d.senha); await iniciarSessao({ etapa }); });
}
function login() { // D1: o aparelho tem usuários, então não há restauração sem login (nem link para ela)
  const el = tela("Entrar", `<form id="f" class="form-grid"><label class="field field-full">Usuário<input name="usuario" required autocapitalize="none" autocomplete="username"></label><label class="field field-full">Senha<input type="password" name="senha" required autocomplete="current-password"></label><div class="form-actions field-full"><button class="button" type="submit">Entrar</button></div></form>${Rst.indicioDesfazer() ? `<p class="muted"><a class="text-link" href="#/desfazer">Desfazer a última restauração</a></p>` : ""}`);
  let aviso = null; try { aviso = sessionStorage.getItem("salao_aviso_sessao"); sessionStorage.removeItem("salao_aviso_sessao"); } catch (_) {} // 11.5 (C2)
  if (aviso) el.querySelector("h1").insertAdjacentElement("afterend", Object.assign(document.createElement("div"), { className: "alert aviso", role: "alert", textContent: aviso }));
  emAndamento(el.querySelector("#f"), el, async (d, etapa) => { etapa("Entrando…"); await Usr.entrar(d.usuario, d.senha); await iniciarSessao({ etapa }); });
}
async function restaurarPublico() { // sem login: SOMENTE em aparelho sem nenhum usuário (primeiro acesso / dados perdidos)
  if (!(await Rst.restauracaoSemLoginPermitida())) {
    tela("Restaurar backup", `<div class="alert aviso" data-restaurar="exige-login"><div>Este aparelho já tem usuários: para restaurar um backup, entre como administrador e use <strong>Dados e backup</strong>.</div></div><div class="form-actions"><a class="button" href="#/">Entrar</a>${Rst.indicioDesfazer() ? `<a class="button button-light" href="#/desfazer">Desfazer a última restauração</a>` : ""}</div>`);
    return;
  }
  const el = tela("Restaurar backup", `<p class="muted">Substitui os dados deste aparelho pelos do arquivo. Disponível sem entrar porque este aparelho ainda não tem usuários.</p><label class="field">Arquivo<input type="file" id="arq" accept=".salaobackup,.json"></label><div class="form-actions"><button class="button" id="verif">Verificar arquivo</button><a class="button button-light" href="#/">Voltar</a></div><div id="previa"></div>`);
  el.querySelector("#verif").onclick = async () => { const f = el.querySelector("#arq").files[0]; if (!f) return toast("Escolha o arquivo.", "erro"); await verificarSemLogin(el, f); };
}
function desfazerPublico() { // sem login: só devolve o estado anterior; não mostra nem baixa dados
  const el = tela("Desfazer a última restauração", `<div id="desfazer"></div><p><a class="text-link" href="#/">Voltar</a></p>`);
  painelDesfazer(el.querySelector("#desfazer")); // sem sessão: só enquanto os dados continuam como a restauração os deixou
}
function parse() { const h = location.hash.replace(/^#\/?/, ""), [caminho, qs] = h.split("?"); return [caminho.replace(/\/$/, ""), new URLSearchParams(qs || "")]; }
let atual = 0;
/** 11.5 (C2): o usuário foi desativado ou alterado (outra aba): sai, avisa e volta ao login. A mensagem sobrevive ao recarregamento. */
function encerrarSessao() {
  Usr.sair(); try { sessionStorage.setItem("salao_aviso_sessao", MSG_SESSAO_ENCERRADA); } catch (_) {}
  history.replaceState(null, "", "#/entrar"); location.reload(); // sem hashchange: o login é desenhado uma vez, já recarregado
}
quandoSessaoEncerrar(encerrarSessao);
/** 11.14.0 (B10): estado de erro único de uma navegação que não pôde ser concluída (sessão, montagem da casca ou desenho da rota): desliga o escopo
 *  da Hoje, REGISTRA o erro e mostra o alerta na tela. Sem #vista (a casca nunca chegou a ser montada) usa a tela de entrada com "Tentar de novo". */
function falhaDeRota(e) {
  marcaHoje(false); console.error(e);
  const msg = `<div class="alert erro">${esc(e && e.message != null ? e.message : String(e))}</div>`, v = document.getElementById("vista");
  if (v) { v.innerHTML = msg; return; }
  const el = tela("Não foi possível abrir a tela", `${msg}<button class="button" type="button" id="tentar-de-novo">Tentar de novo</button>`); el.querySelector("#tentar-de-novo").onclick = () => location.reload();
}
/** Toda navegação tem número próprio desde o começo (`eu`); só a mais recente (eu === atual) pode desenhar, ligar ou desligar o escopo da Hoje e mostrar erro. */
async function rotear() {
  if (atualizacaoPendente) return recarregarNovaVersao(); // 11.5 (C1): navegação/salvamento com nova versão à espera
  const eu = ++atual;
  try { await desenharRota(eu); }
  catch (e) { if (eu === atual) falhaDeRota(e); else console.error(e); } // falha antes do desenho da rota (sessão, montar()): nada de classe residual
}
async function desenharRota(eu) {
  formularioSujo = false; // tela nova: nada digitado ainda
  if (!/^#\/hoje(\?.*)?$/.test(location.hash)) marcaHoje(false); // só quem vai para a Hoje a mantém durante a navegação (sem piscar ao atualizar a própria Hoje)
  if (sessao.usuario && !(await Usr.sessaoAindaValida())) { marcaHoje(false); return encerrarSessao(); }
  if (!sessao.usuario) { marcaHoje(false); const [c] = parse(); if (c === "restaurar") return restaurarPublico(); if (c === "desfazer") return desfazerPublico(); return (await Usr.existeAlgum()) ? login() : configuracaoInicial(); }
  let [caminho, q] = parse(); if (!caminho || caminho === "entrar" || caminho === "restaurar") { location.hash = "#/hoje"; return; }
  const base = caminho.split("/")[0], p = PERM[base];
  if (p && !pode(p)) { location.hash = "#/hoje"; return; }
  let ent = null; for (const [re, fn] of ROTAS) { const m = caminho.match(re); if (m) { ent = [m, fn]; break; } }
  await montar(base === "" ? "hoje" : base === "atendimento" || base === "atendimentos" || base === "cliente" || base === "servico" ? { atendimento: "agenda", atendimentos: "agenda", cliente: "clientes", servico: "servicos" }[base] : base);
  if (eu !== atual) return; // outra navegação começou durante a montagem: ela é quem desenha
  const vista = document.getElementById("vista"), rec = () => rotear(); vista.innerHTML = esqueleto();
  try { const r = ent ? await ent[1](ent[0], q) : { html: `<div class="empty-state"><h3>Página não encontrada</h3><a class="button" href="#/hoje">Ir para Hoje</a></div>` };
    if (eu !== atual) return; if (r.redirecionar) { marcaHoje(false); location.hash = r.redirecionar; return; }
    vista.innerHTML = r.html; marcaHoje(r.tela === "hoje"); r.depois && (await r.depois(vista, rec)); window.desenharGraficos && window.desenharGraficos(); }
  catch (e) { if (eu === atual) falhaDeRota(e); else console.error(e); }
  window.scrollTo(0, 0); rede(); avisos(); mostrarAvisoAtualizacao(); await marcarContagem();
}
async function marcarContagem() { try { Bkp.marcar(await contar("clientes")); } catch (_) {} } // 11.4: count() em vez de ler a tabela
async function avisos() {
  const b = document.getElementById("aviso-backup"); if (!b || !pode("dados.gerir")) return;
  const d = localStorage.getItem("salao_ultimo_download"), n = (await contar("clientes")) + (await contar("atendimentos")); // 11.4: count()
  const dias = d ? (Date.now() - new Date(d.replace(" ", "T"))) / 864e5 : Infinity;
  if (n && dias > 7) { b.hidden = false; b.innerHTML = `${d ? `Último backup baixado há ${Math.floor(dias)} dias.` : "Você ainda não baixou nenhum backup."} <a class="text-link" href="#/dados">Fazer backup</a>`; } else b.hidden = true;
}
async function iniciarSessao({ etapa } = {}) { // 11.3.1: etapa(texto) mostra o andamento (a ordem abaixo não mudou)
  await Rst.encerrarDesfazerSemLogin(); // alguém entrou: desfazer a última restauração passa a exigir login (Dados e backup)
  const c = await config(); try { if (c.backup_automatico === "1") await Bkp.backupAutomatico({ aoPreparar: () => etapa && etapa("Entrando… preparando a cópia do dia") }); } catch (e) { console.warn(e); }
  zelarInatividade(+c.bloqueio_minutos || 0); if (!location.hash || /entrar|restaurar/.test(location.hash)) location.hash = "#/hoje"; rotear();
}
function zelarInatividade(min) {
  clearInterval(relogio); if (!min) return; let ult = Date.now();
  ["click", "keydown", "touchstart", "pointermove"].forEach((e) => addEventListener(e, () => (ult = Date.now()), { passive: true }));
  relogio = setInterval(() => { if (sessao.usuario && Date.now() - ult > min * 60000) { Usr.sair(); location.hash = "#/entrar"; location.reload(); } }, 15000);
}
function mostrarAvisoAtualizacao() {
  const b = document.getElementById("update-banner"); if (!b || !window.__swAguardando) return;
  b.hidden = false; const bt = document.getElementById("botao-atualizar");
  if (!pode("dados.gerir")) { bt.hidden = true; b.firstChild.textContent = "Nova versão disponível. Peça ao administrador para atualizar. "; return; }
  bt.onclick = async () => {
    bt.disabled = true;
    try {
      const cfg = await config(), semBackup = cfg.backup_antes_atualizar !== "1";
      // 11.10.5 (B4/CP3): o diálogo padrão do app (util.js), com os mesmos rótulos da Manutenção, no lugar do diálogo nativo do navegador
      if (semBackup && !(await confirmar("O backup antes de atualizar está desativado. Nenhuma cópia automática será criada agora. Você confirma que deseja continuar sem essa proteção?", { perigo: true, titulo: "Atualizar sem backup", ok: "Atualizar sem backup" }))) {
        bt.disabled = false; bt.textContent = "Atualizar agora"; bt.focus(); return;
      }
      bt.textContent = semBackup ? "Atualizando sem backup…" : "Criando backup…";
      await Man.aplicarAtualizacao((f) => {
        if (f === "backup-ok") bt.textContent = "Backup validado — atualizando…";
        if (f === "backup-pulado") bt.textContent = "Sem backup — atualizando…";
      }, { confirmarSemBackup: semBackup });
    } catch (e) { toast("Atualização cancelada: " + e.message + " Seus dados e a versão atual continuam intactos.", "erro"); bt.disabled = false; bt.textContent = "Atualizar agora"; }
  };
}
function registrarSW() {
  if (!("serviceWorker" in navigator)) return;
  navigator.serviceWorker.register("sw.js", { updateViaCache: "none" }).then((reg) => {
    const aviso = (w) => { window.__swAguardando = w; mostrarAvisoAtualizacao(); }; // nunca atualiza sozinho
    if (reg.waiting && navigator.serviceWorker.controller) aviso(reg.waiting);
    reg.addEventListener("updatefound", () => { const w = reg.installing; w && w.addEventListener("statechange", () => { if (w.state === "installed" && navigator.serviceWorker.controller) aviso(w); }); });
  }).catch((e) => console.warn("SW", e));
  // recarrega UMA vez quando a nova versão assume; a trava na sessão impede loop de recarga entre aberturas
  let rec = false; const tinha = !!navigator.serviceWorker.controller; navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (!(tinha || window.__atualizacaoPedida) || rec) return; // 11.2: também na 1ª sessão, se a atualização foi pedida
    rec = true;
    if (formularioSujo) { atualizacaoPendente = true; avisoAtualizacaoPendente(); return; } // 11.5 (C1): não perde o que foi digitado
    let ult = 0; try { ult = +sessionStorage.getItem("salao_recarga_sw") || 0; sessionStorage.setItem("salao_recarga_sw", String(Date.now())); } catch (_) {}
    if (Date.now() - ult > 10000) location.reload(); });
}
// 11.5 (C1): formulário com alteração não salva × nova versão assumindo. Sem alteração: recarrega como antes. Com
// alteração: avisa e espera a decisão. Pendente, a próxima navegação ou salvamento recarrega para a nova versão (o app
// antigo não continua desenhando telas). Busca e modais não contam como alteração.
const FORMS_PROTEGIDOS = "#f-cli, #f-at, #f-enc, #f-pg, #f-desp, #f-srv, #f-usr, #f-ms, #f-cfg, #f-imp"; // 11.8: #f-enc (encaixe)
let formularioSujo = false, atualizacaoPendente = false;
const marcarSujo = (e) => { if (e.target instanceof Element && e.target.closest(FORMS_PROTEGIDOS) && !e.target.closest(".modal")) formularioSujo = true; };
addEventListener("input", marcarSujo, true); addEventListener("change", marcarSujo, true);
function recarregarNovaVersao() { try { sessionStorage.setItem("salao_recarga_sw", String(Date.now())); } catch (_) {} location.reload(); }
// Salvar com a atualização pendente: todo formulário protegido, ao gravar com sucesso, navega, redesenha a tela (rotear)
// ou recarrega a página; o rotear() acima recarrega para a nova versão. Se a gravação falha, nada muda e o texto fica.
function avisoAtualizacaoPendente() {
  const a = document.getElementById("alertas"); if (!a || a.querySelector("[data-atualizacao-pendente]")) return;
  const d = document.createElement("div"); d.className = "alert aviso"; d.dataset.atualizacaoPendente = "1"; d.setAttribute("role", "alert");
  d.textContent = "Há alterações não salvas. A atualização está aguardando sua decisão. ";
  const bt = (txt, cls, fn) => { const b = document.createElement("button"); b.type = "button"; b.className = cls; b.textContent = txt; b.addEventListener("click", fn); d.appendChild(b); d.append(" "); };
  bt("Descartar e atualizar", "button", () => { formularioSujo = false; recarregarNovaVersao(); });
  bt("Continuar editando", "button button-light", () => d.remove()); // continua pendente: a próxima navegação ou salvamento atualiza
  a.appendChild(d);
}
/** Tela de emergência quando o banco não abre por versão incompatível (ex.: versão antiga fixada). Não usa o IndexedDB. */
function telaRecuperacaoVersao(e) {
  const el = tela("O aplicativo precisa voltar para a versão atual", `<p>Os dados deste aparelho são de uma versão diferente da que está aberta. <strong>Nenhum dado foi apagado ou alterado.</strong></p><p class="muted">${esc(e.message)}</p><div class="form-actions"><button class="button" id="rec-atual">Abrir a versão atual</button></div><p class="muted">Se o botão não resolver, abra o endereço do app terminando em <code>?recuperar=1</code> com internet.</p>`);
  el.querySelector("#rec-atual").onclick = async (ev) => { ev.currentTarget.disabled = true; await Man.recuperarVersaoAtual(); };
}
function limparMarcaRecuperacao() { // ?recuperar=1 já foi tratado pelo service worker: tira da barra de endereço
  try { const u = new URL(location.href); if (u.searchParams.has("recuperar")) { u.searchParams.delete("recuperar"); history.replaceState(null, "", u.pathname + u.search + (u.hash || "#/hoje")); } } catch (_) {}
}
addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); window.__promptInstalar = e; marcarInstalacao("disponivel"); const s = document.getElementById("instalar-agora"); if (s) s.hidden = false; });
addEventListener("appinstalled", () => { window.__promptInstalar = null; marcarInstalacao("concluida"); const s = document.getElementById("instalar-agora"); if (s) s.hidden = true; toast("Salão.gestão instalado. Abra pelo ícone do aplicativo."); }); // o Android confirmou a instalação
addEventListener("online", rede); addEventListener("offline", rede); addEventListener("hashchange", rotear);

(async function boot() {
  limparMarcaRecuperacao();
  try { await abrir(); } catch (e) { if (e && e.codigo === "VERSAO_BANCO") { registrarSW(); return telaRecuperacaoVersao(e); } tela("Armazenamento indisponível", `<p>Este navegador não permitiu criar o banco local (modo privado ou armazenamento bloqueado). Abra em uma janela normal.</p><p class="muted">${esc(e.message)}</p>`); return; }
  try { navigator.storage?.persist?.(); } catch (_) {}
  try { // migrations de dados: backup validado antes (se houver dados), nunca apaga o banco
    if ((await migracoesPendentes()).length) { if ((await Usr.existeAlgum())) await Bkp.snapshot("pre_migracao"); await executarMigracoes(); }
    await Man.registrarVersaoInstalada();
  } catch (e) { tela("Não foi possível atualizar a estrutura dos dados", `<p>Seus dados <strong>não foram alterados</strong>. ${esc(e.message)}</p><p class="muted">Tente recarregar. Se persistir, restaure um backup.</p>`); return; }
  registrarSW();
  const m = Bkp.marca(); if (!(await Usr.existeAlgum()) && qtdMarca(m) > 0 && !/restaurar/.test(location.hash)) return recuperacao(m);
  if (await Usr.restaurarSessao()) { // 11.3.1: sessão ativa ao reabrir — mostra o andamento em vez de uma tela em branco
    tela("Entrando…", `<p class="muted" role="status" id="entrando">Abrindo seus dados…</p>`);
    return iniciarSessao({ etapa: (t) => { const p = document.getElementById("entrando"); if (p) p.textContent = t; } });
  }
  rotear();
})();
