import { esc, moeda, reais, parseMoeda, plural, dataBR, diaSemana, hojeISO, somarDias, iso, slug, toast, ligarForm, confirmar, chartAttr, periodo, PERIODOS, dataHoraBackup, PARAM, lerParametros, parametrosPeriodo } from "./util.js";
import * as Cli from "../data/clientes.js";
import * as Srv from "../data/servicos.js";
import * as Ag from "../data/agenda.js";
import { ehEncaixe, origemDe, horarioTexto, classificar, filtrarAtendimentos, ORIGENS } from "../data/agenda_abas.js"; // 11.8
import { STATUS_PAGAMENTO } from "../data/esquema_backup.js";
import * as Fin from "../data/financeiro.js";
import * as Usr from "../data/usuarios.js";
import * as Bkp from "../data/backup.js";
import * as Rst from "../data/restauracao.js";
import { AVISO_INCONSISTENTE } from "../data/validacao_backup.js";
import { avaliarTamanho, tamanhoCopia } from "../data/tamanho_backup.js";
import { ler, config, configVerificada, definirConfig, definirConfiguracoes, agora, norm, transacao, auditar, sessao } from "../data/database.js";
import { pode } from "../data/permissoes.js";
import { ic, tile } from "./icones.js";
import { acoesRapidas, qaHtml } from "./shell.js";
import { pedir, comparar } from "./util.js";
import * as Man from "../data/manutencao.js";
import * as Diag from "../data/diagnostico.js";
import * as Integ from "../data/integridade.js";
import { INFO } from "../data/database.js";
import { dataValida, faixa } from "../data/datas.js";
import { versaoDoRegistro } from "../data/concorrencia.js";
import { derivarCores } from "./cores.js";

// 11.4: limites dos campos de data (faixa de negócio de datas.js). Um valor já gravado, válido e fora da faixa amplia os
// limites para não bloquear a edição dos outros campos (a faixa só vale para datas informadas ou alteradas).
/** Faixa de datas que termina hoje (fato já ocorrido: serviço e recebimento do encaixe). Um único "max" — o HTML ignora o
 *  segundo atributo repetido. */
const limitesAteHoje = (tipo, atual) => { let { min } = faixa(tipo); if (dataValida(atual) && atual < min) min = atual; return `min="${min}" max="${hojeISO()}"`; };
const limitesData = (tipo, atual) => { let { min, max } = faixa(tipo); if (dataValida(atual)) { if (atual < min) min = atual; if (atual > max) max = atual; } return `min="${min}" max="${max}"`; };
// 11.4: aviso no formulário de edição quando a data gravada é inválida (o navegador mostra o campo vazio ou fora da faixa).
const avisoDataGravada = (atual, nome = "data") => (atual != null && atual !== "" && !dataValida(atual) ? `<div class="alert aviso field-full" data-data-invalida="1">A ${nome} gravada neste registro é inválida (${esc(atual)}). Escolha uma ${nome} válida antes de salvar.</div>` : "");
/** Cabeçalho da tela. 11.13.0 (B9, CP2): o título (h1) é o nome do menu; a sobrancelha (eyebrow) diz onde a tela fica
 *  — o grupo do menu, a tela de origem ou o tipo de registro — em caixa normal (a CSS põe em maiúsculas); vazia, não aparece. */
const cab = (eyebrow, titulo, sub = "", acoes = "") => `<section class="page-heading"><div>${eyebrow ? `<p class="eyebrow">${eyebrow}</p>` : ""}<h1>${titulo}</h1>${sub ? `<p class="muted">${sub}</p>` : ""}</div>${acoes ? `<div class="heading-actions">${acoes}</div>` : ""}</section>`;
const vazio = (t, txt = "", link = "", rot = "") => `<div class="empty-state"><span class="ico-tile lg tom-blush">${ic("heart", 26)}</span><h3>${t}</h3>${txt ? `<p>${txt}</p>` : ""}${link ? `<a class="button button-light" href="${link}">${rot}</a>` : ""}</div>`;
const badgeA = (s) => `<span class="badge badge-at-${slug(s)}">${esc(s)}</span>`, badgeP = (s) => `<span class="badge badge-pg-${slug(s)}">${esc(s)}</span>`;
const opts = (arr, sel) => arr.map((o) => { const [v, r] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(v)}" ${String(v) === String(sel) ? "selected" : ""}>${esc(r)}</option>`; }).join("");
const grafico = (titulo, d, alt = 220) => `<div class="chart-card panel"><div class="panel-heading"><h2>${titulo}</h2></div>${d.values.some((v) => v) ? `<div class="chart" role="img" aria-label="Gráfico: ${titulo}" data-chart='${chartAttr(d)}' style="height:${alt}px"></div>` : '<p class="chart-empty muted">Sem dados neste período.</p>'}</div>`;
// 11.12.0 (B8, H3): no cartão, no máximo DUAS ações à vista — a principal da situação e "Mais ações", que abre as
// demais logo abaixo (botão com aria-expanded + grupo; ligado em ligarStatus). Principal (decisão de produto): pendência
// → Foi realizado; Agendado → Confirmar; Confirmado → Iniciar; Em atendimento → Concluir; Realizado com saldo → Receber
// (nunca em Falta ou Cancelado). Mesmas ações e mesmas permissões de antes, nenhuma removida (Falta, Cancelar, Editar e
// Receber/Pagamento continuam, no menu); nova só Consultar no realizado. Iniciar só a partir de "Confirmado", como antes:
// pela tela, o Agendado é confirmado (agenda.gravar) e só depois iniciado — o funcionário (agenda.andamento) não inicia um
// Agendado.
let nMais = 0; // ids únicos dos grupos (o mesmo atendimento pode aparecer duas vezes na tela: pendências e dia)
function acoesCartao(a, { consultar = true } = {}) {
  const st = a.status_atendimento, gravar = pode("agenda.gravar"), andamento = gravar || pode("agenda.andamento"), pend = classificar(a, hojeISO()) === "pendencia";
  const ativo = !["Cancelado", "Falta", "Realizado"].includes(st);
  // 11.13.0 (B9, H4): o diálogo diz o que acontece (título, texto e o botão com o verbo da ação; o outro é "Voltar")
  const bt = (novo, rotulo, extra = {}) => `<button class="act-btn${extra.cls || ""}" type="button" data-status="${a.id}:${novo}"${extra.conf ? ` data-conf="${esc(extra.conf)}" data-conf-titulo="${esc(extra.titulo)}" data-conf-ok="${esc(extra.ok)}"${extra.perigo ? " data-conf-perigo" : ""}` : ""}>${rotulo}</button>`;
  const quem = `${a.cliente_nome} em ${dataBR(a.data)} às ${a.horario_agendado}`;
  const lk = (href, rotulo) => `<a class="act-btn" href="${href}">${rotulo}</a>`;
  const confirmar = gravar && st === "Agendado" ? bt("Confirmado", "Confirmar") : "";
  const iniciar = andamento && st === "Confirmado" ? bt("Em atendimento", "Iniciar") : "";
  const concluir = andamento && st === "Em atendimento" ? bt("Realizado", "Concluir") : "";
  const realizado = gravar && pend ? bt("Realizado", "Foi realizado", { titulo: "Registrar como realizado?", ok: "Registrar como realizado", conf: `O atendimento de ${quem} não foi concluído no sistema na data. Ele passa a constar como realizado.` }) : ""; // 11.8: decisão explícita, nunca automática
  const receber = pode("pagamentos.gravar") && a.saldo > 0 && !["Cancelado", "Falta"].includes(st) ? lk(`#/atendimento/${a.id}/pagamento`, "Receber") : "";
  const principal = realizado || confirmar || iniciar || concluir || (st === "Realizado" ? receber : "");
  const menu = [confirmar, iniciar, realizado, receber,
    consultar && st === "Realizado" ? lk(`#/atendimento/${a.id}`, "Consultar") : "",
    gravar ? (ehEncaixe(a) ? lk(`#/atendimento/${a.id}/encaixe`, "Editar dados") : lk(`#/atendimento/${a.id}/editar`, "Editar ou remarcar")) : "",
    gravar && ativo ? bt("Falta", "Registrar falta") : "", gravar && ativo ? bt("Cancelado", "Cancelar atendimento", { cls: " act-danger", perigo: true, titulo: "Cancelar atendimento?", ok: "Cancelar atendimento",
      conf: `O atendimento de ${quem} ficará como Cancelado e o horário será liberado.${a.valor_recebido_centavos > 0 ? " O valor já recebido continua registrado; nada é estornado automaticamente." : ""}` }) : ""].filter((x) => x && x !== principal);
  return { principal, menu };
}
/** 11.13.0 (B9, G9): atendimento cancelado ou com falta não tem valor "a receber" — o Financeiro (A receber) também não o
 *  conta. O que já foi recebido continua registrado; nada muda nos valores, só no que a tela diz. */
const semAReceber = (a) => ["Cancelado", "Falta"].includes(a.status_atendimento) || a.status_pagamento === "Cancelado";
/** H7: o pagamento aparece UMA vez, como texto junto do valor (antes: selo de pagamento + "A receber"). */
function pagamentoCartao(a) {
  // 11.13.0 (B9, G9): cancelado ou falta vem primeiro — mesmo quitado, o cartão diz "Recebido R$ X", não "Pago" (o valor recebido não muda)
  if (semAReceber(a) && a.valor_recebido_centavos > 0) return `<small class="appt-pg">Recebido ${moeda(a.valor_recebido_centavos)}</small>`;
  if (a.status_pagamento === "Pago") return `<small class="appt-pg">Pago</small>`;
  if (a.saldo > 0 && !semAReceber(a)) return `<small class="appt-pg">${a.status_pagamento && a.status_pagamento !== "Pendente" ? esc(a.status_pagamento) + " · a receber" : "A receber"} ${moeda(a.saldo)}</small>`;
  // sem saldo: o que o selo de pagamento dizia e o selo da situação não diz (o "Cancelado" do atendimento cancelado não se repete)
  if (a.status_pagamento === "Cancelado" && a.status_atendimento !== "Cancelado") return `<small class="appt-pg">Pagamento cancelado</small>`;
  if (["Estornado", "Não informado"].includes(a.status_pagamento)) return `<small class="appt-pg">${esc(a.status_pagamento)}</small>`;
  return "";
}
function cartao(a, volta = "", { detalhe = false } = {}) {
  const { principal, menu } = acoesCartao(a, { consultar: !detalhe });
  const vis = principal ? [principal.replace('class="act-btn', 'class="act-btn act-primary')] : [];
  let resto = menu; if (resto.length === 1) { vis.push(resto[0]); resto = []; } // uma ação só: direto, sem menu
  const hora = ehEncaixe(a) ? a.inicio_real || "" : a.horario_agendado, idm = `mais-${a.id}-${++nMais}`;
  const mais = resto.length ? `<button class="act-btn act-more" type="button" data-mais aria-expanded="false" aria-controls="${idm}">Mais ações<span class="sr-only"> — ${esc(a.cliente_nome)}${hora ? ", " + esc(hora) : ""}</span></button><div class="appt-more" id="${idm}" role="group" aria-label="Mais ações — ${esc(a.cliente_nome)}" hidden>${resto.join("")}</div>` : "";
  return `<article class="appt appt-${slug(a.status_atendimento)}"><div class="appt-time">${ehEncaixe(a) /* 11.8: horário real; nunca o marcador */ ? `<strong>${esc(a.inicio_real || "—")}</strong><span>${a.fim_real ? `até ${esc(a.fim_real)}` : a.inicio_real ? "" : "horário não informado"}</span><small>Encaixe</small>` : `<strong>${esc(a.horario_agendado)}</strong><span>até ${esc(a.fim)}</span><small>${a.duracao_min || 60} min</small>`}</div>
  <div class="appt-main"><a class="appt-client" href="#/atendimento/${a.id}">${esc(a.cliente_nome)}</a><span class="appt-service">${esc(a.servico)}${volta === "data" ? " · " + esc(dataBR(a.data)) : ""}</span><div class="appt-badges">${badgeA(a.status_atendimento)}</div></div>
  <div class="appt-money"><strong>${moeda(a.valor_centavos)}</strong>${pagamentoCartao(a)}</div>
  ${vis.length || mais ? `<div class="appt-actions">${vis.join("")}${mais}</div>` : ""}</article>`;
}
/** B8: "Mais ações" — abre/fecha o grupo do cartão (um aberto por vez); Esc fecha e devolve o foco ao botão; clicar fora fecha. */
// Clique fora: escutado no DOCUMENTO (fase de captura), não só na raiz da tela (#vista) — um clique no cabeçalho (busca,
// botão de privacidade) ou em outro ponto fora de #vista também fecha. Um único ouvinte para o app inteiro (a raiz é
// ligada de novo a cada desenho da tela); clicar dentro do grupo ou no próprio botão não passa por aqui, nem clicar na
// confirmação aberta por uma ação do grupo (.modal-scrim): ao cancelar, o foco volta para a ação, que segue visível.
let foraLigado = false;
function ligarCliqueFora() {
  if (foraLigado) return; foraLigado = true;
  document.addEventListener("click", (e) => {
    const alvo = e.target instanceof Element ? e.target : null;
    if (alvo && alvo.closest("[data-mais], .appt-more, .modal-scrim")) return;
    document.querySelectorAll('[data-mais][aria-expanded="true"]').forEach((b) => { const g = document.getElementById(b.getAttribute("aria-controls")); if (g) g.hidden = true; b.setAttribute("aria-expanded", "false"); });
  }, true);
}
function ligarMaisAcoes(raiz) {
  ligarCliqueFora();
  const fechar = (b, foco) => { const g = b && raiz.querySelector("#" + b.getAttribute("aria-controls")); if (!g) return; g.hidden = true; b.setAttribute("aria-expanded", "false"); if (foco) b.focus(); };
  const abertos = () => [...raiz.querySelectorAll('[data-mais][aria-expanded="true"]')];
  raiz.addEventListener("click", (e) => {
    const b = e.target.closest("[data-mais]");
    if (b) { const abrir = b.getAttribute("aria-expanded") !== "true"; abertos().forEach((x) => fechar(x)); if (abrir) { raiz.querySelector("#" + b.getAttribute("aria-controls")).hidden = false; b.setAttribute("aria-expanded", "true"); } }
  }); // clique fora (dentro ou fora da raiz): ligarCliqueFora
  raiz.addEventListener("keydown", (e) => { if (e.key !== "Escape") return; const g = e.target.closest(".appt-more"), b = g ? raiz.querySelector(`[aria-controls="${g.id}"]`) : e.target.closest('[data-mais][aria-expanded="true"]'); if (b) fechar(b, true); });
}
function ligarStatus(raiz, recarregar) {
  ligarMaisAcoes(raiz);
  raiz.addEventListener("click", async (e) => { const b = e.target.closest("[data-status]"); if (!b) return; if (b.dataset.conf && !(await confirmar(b.dataset.conf, { titulo: b.dataset.confTitulo, ok: b.dataset.confOk, perigo: "confPerigo" in b.dataset }))) return; const [id, st] = b.dataset.status.split(":"); b.disabled = true;
    let a; try { a = await Ag.mudarStatus(+id, st); } catch (err) { toast(err.message, "erro"); b.disabled = false; return; } // falhou: sem modal
    toast("Situação atualizada.");
    const aviso = st === "Realizado" && a && a.status_atendimento === "Realizado" ? await observacoesAposConcluir(a) : null; // 11.6: só depois de concluído e gravado
    await recarregar(); if (aviso) aviso(); }); // o redesenho descarta avisos de erro: o da gravação das observações vem depois
}
/** 11.6: depois de Concluir, oferece as observações do atendimento realizado (cancelar não desfaz a conclusão). */
const observacoesAposConcluir = (a) => editarObservacoes(a, "O atendimento já está registrado como realizado. As observações são opcionais."); // B9 (H4): "Voltar" não desfaz
/** 11.6 — editor das observações de um atendimento REALIZADO: usado depois de Concluir e pela ação da tela do atendimento.
 *  A ÚNICA gravação é Ag.registrarObservacoes (validação, permissão, sessão, auditoria e versão conferida na transação).
 *  Começa com o texto já gravado. Cancelar, Escape ou clicar fora: nada é gravado.
 *  Conflito (o atendimento mudou em outra aba): nada é gravado e o rascunho é PRESERVADO. O registro atual é lido de novo
 *  e o usuário compara as observações salvas agora com o seu texto e decide:
 *   - "Voltar ao editor": o rascunho volta; a versão de referência continua a mesma, então salvar de novo mostra a
 *     comparação outra vez (nunca grava por cima sem confirmação);
 *   - "Substituir pelo meu texto": confirmação EXPLÍCITA; só então tenta de novo com a versão que acabou de ser mostrada —
 *     se mudar de novo, o conflito é detectado de novo.
 *  Outra falha (ex.: deixou de estar realizado, excluído): nada é gravado e o texto é mostrado para cópia.
 *  Devolve sempre null (mantido para o chamador mostrar avisos depois do redesenho, se um dia houver). */
async function editarObservacoes(registro, notaInicial = "") {
  const id = registro.id; let texto = typeof registro.observacoes === "string" ? registro.observacoes : "", nota = notaInicial;
  for (;;) {
    const r = await pedir("Observações do atendimento", { tipo: "textarea", rotulo: "Observações", valor: texto, corpo: nota, maxlength: Ag.LIMITE_OBSERVACOES, ok: "Salvar observações", icone: "info" });
    if (r === null) return null; // desistiu: nada gravado
    texto = r;
    for (let alvo = registro; ;) {
      try { await Ag.registrarObservacoes(id, texto, { versaoLida: versaoDoRegistro("atendimentos", alvo) }); toast("Observações salvas."); return null; }
      catch (err) {
        const msg = err && err.message ? err.message : String(err);
        if (!err || err.codigo !== "CONFLITO_EDICAO") { // outra falha (ex.: deixou de estar realizado): nada gravado, e o texto não se perde
          await comparar("Observações não salvas", { corpo: `${msg} Seu texto está abaixo, para você copiar se precisar.`, itens: [{ rotulo: "Seu texto (não salvo)", texto }], ok: "Fechar", cancelar: null });
          return null;
        }
        let agora = null; try { agora = await Ag.obter(id); } catch (_) {}
        if (!agora || agora.status_atendimento !== "Realizado") { // não há mais o que gravar: mostra o rascunho para não perdê-lo
          await comparar("Observações não salvas", { corpo: "Este atendimento foi excluído ou deixou de estar realizado em outra aba. Nada foi salvo. Seu texto está abaixo, para você copiar se precisar.", itens: [{ rotulo: "Seu texto (não salvo)", texto }], ok: "Fechar", cancelar: null });
          return null;
        }
        const substituir = await comparar("Observações alteradas em outra aba", { corpo: "Este atendimento foi alterado em outra aba. Nada foi salvo. Compare as observações salvas agora com o seu texto.",
          itens: [{ rotulo: "Observações salvas agora", texto: typeof agora.observacoes === "string" ? agora.observacoes : "" }, { rotulo: "Seu texto (ainda não salvo)", texto }], ok: "Substituir pelo meu texto", cancelar: "Voltar ao editor", perigo: true });
        if (substituir) { alvo = agora; continue; } // confirmação explícita: nova tentativa com a versão mostrada
        nota = "Seu texto foi preservado e ainda não foi salvo. Ao salvar, a comparação com as observações atuais aparece de novo."; break; // volta ao editor
      }
    }
  }
}
export async function buscaGlobal(q) {
  const nq = norm(q), dq = q.replace(/\D/g, ""), r = [];
  if (pode("clientes.ler")) for (const c of await ler("clientes")) if (norm(c.nome).includes(nq) || (dq.length >= 3 && c.telefone.replace(/\D/g, "").includes(dq))) r.push({ rotulo: c.nome, detalhe: "Cliente · " + c.telefone, url: `#/cliente/${c.id}` });
  if (pode("servicos.ler")) for (const s of await ler("servicos")) if (norm(s.nome).includes(nq)) r.push({ rotulo: s.nome, detalhe: "Serviço", url: "#/servicos" });
  if (pode("agenda.ler")) { const cs = new Map((await ler("clientes")).map((c) => [c.id, c.nome])); for (const a of (await ler("atendimentos")).slice().reverse()) if (norm(a.servico).includes(nq) || norm(cs.get(a.cliente_id) || "").includes(nq)) { r.push({ rotulo: `${cs.get(a.cliente_id)} — ${a.servico}`, detalhe: `Atendimento · ${dataBR(a.data)} ${horarioTexto(a)}`, url: `#/atendimento/${a.id}` }); if (r.length > 12) break; } }
  if (pode("despesas.gravar")) for (const d of await ler("despesas")) if (norm(d.descricao).includes(nq)) r.push({ rotulo: d.descricao, detalhe: "Despesa · " + reais(d.valor_centavos), url: "#/despesas" });
  return r.slice(0, 10);
}
export const ROTAS = [];
const rota = (re, fn) => ROTAS.push([re, fn]);

// ============================ HOJE ============================
rota(/^hoje$/, async () => {
  const h = hojeISO(), agoraD = new Date(), hh = String(agoraD.getHours()).padStart(2, "0") + ":" + String(agoraD.getMinutes()).padStart(2, "0");
  const lista = await Ag.listar({ de: h, ate: h }), ativos = lista.filter((a) => !["Cancelado", "Falta"].includes(a.status_atendimento));
  const cfg = await config(), livres = await Ag.livres(h, cfg.agenda_inicio, cfg.agenda_fim);
  const verFin = pode("financeiro.ler"), m = verFin ? await Fin.resumo(h, h) : null, previsto = ativos.reduce((s, a) => s + a.valor_centavos, 0);
  const proximo = ativos.find((a) => ["Agendado", "Confirmado"].includes(a.status_atendimento) && a.horario_agendado >= hh), atras = ativos.filter((a) => ["Agendado", "Confirmado"].includes(a.status_atendimento) && a.horario_agendado < hh);
  const pend = (await ler("atendimentos")).filter((a) => ["Realizado", "A classificar"].includes(a.status_atendimento) && ["Pendente", "Parcial"].includes(a.status_pagamento) && a.valor_centavos > (a.valor_recebido_centavos || 0));
  const perfis = pode("clientes.ler") ? await Cli.listar() : [], mmdd = h.slice(5), aniv = perfis.filter((p) => p.data_nascimento && p.data_nascimento.slice(5) === mmdd);
  const r30 = perfis.filter((p) => p.dias_sem_visita != null && p.dias_sem_visita >= 30 && !p.proximo).length, vip = perfis.filter((p) => p.tags.includes("VIP") && !p.proximo).length;
  const sd = agoraD.getHours() < 12 ? "Bom dia" : agoraD.getHours() < 18 ? "Boa tarde" : "Boa noite", nome = sessao.usuario.perfil === "admin" ? "" : ", " + esc(sessao.usuario.nome.split(" ")[0]);
  const rap = acoesRapidas();
  // 11.14.0 (B10): `tela: "hoje"` no retorno é o que faz rotear() (js/app.js) pôr a classe de escopo do piloto de elevação (css/ds11.css, seção 14).
  // 11.12.0 (B8, H1/H2): primeiro o que é do dia — avisos de atraso, próximo atendimento e agenda —, depois os
  // indicadores (na lateral a partir de 700 px; abaixo da agenda no celular). Cada informação aparece uma vez: o resumo
  // do topo repetia os indicadores; os avisos "Próximo", aniversário, 30 dias e VIP repetiam o cartão Próximo e o cartão
  // Clientes; o cartão "Financeiro de hoje" repetia Recebido e Pendências (a barra de progresso, os pagos e "Ver
  // pendências" passaram para esses dois indicadores). Os cálculos são os mesmos de antes. 11.13.0 (B9, G9): o indicador
  // financeiro chama-se "A receber" (Pendências é só a palavra da Agenda: agendamentos passados sem conclusão).
  const ins = atras.length > 2 ? [`<li class="insight insight-atencao"><span>${ic("alert", 16)}</span><div>${atras.length} atendimentos passaram do horário sem serem iniciados.</div></li>`] : atras.map((a) => `<li class="insight insight-atencao"><span>${ic("alert", 16)}</span><div>Atrasado: ${esc(a.horario_agendado)} — ${esc(a.cliente_nome)} ainda está “${esc(a.status_atendimento)}”.</div></li>`);
  const proximoCard = proximo ? `<section class="panel next-card tabbed" style="--tab: var(--tom-rose)"><div class="next-head"><span class="eyebrow">Próximo atendimento</span>${badgeA(proximo.status_atendimento)}</div><div class="big-time">${proximo.horario_agendado}</div><div class="next-info"><h2>${esc(proximo.cliente_nome)}</h2><p class="muted">${esc(proximo.servico)} · ${proximo.duracao_min || 60} min</p></div>${pode("agenda.gravar") || pode("agenda.andamento") ? `<div class="row-actions"><a class="act-btn act-primary" href="#/atendimento/${proximo.id}">Consultar</a></div>` : ""}</section>` : "";
  const pct = verFin && previsto ? Math.min(100, Math.round((m.recebido / previsto) * 100)) : 0, aReceber = pend.reduce((s, a) => s + a.valor_centavos - (a.valor_recebido_centavos || 0), 0);
  const indicadores = `<section class="dash-metrics" aria-label="Indicadores do dia"><article class="today-card"><div class="card-head"><span class="stat-label">Atendimentos</span>${tile("calendar", "ink", 20)}</div><strong>${ativos.length}</strong><span class="stat-note">${plural(lista.filter((a) => a.status_atendimento === "Realizado").length, "realizado", "realizados")}</span></article>
    ${verFin ? `<article class="today-card"><div class="card-head"><span class="stat-label">Recebido hoje</span>${tile("wallet", "wine", 20)}</div><strong>${moeda(m.recebido)}</strong><span class="stat-note">Previsto ${moeda(previsto)} · ${plural(ativos.filter((a) => a.status_pagamento === "Pago").length, "pago", "pagos")}</span><div class="progress" role="progressbar" aria-label="Recebido do previsto" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}"><i style="width:${pct}%"></i></div></article><article class="today-card"><div class="card-head"><span class="stat-label">A receber</span>${tile("alert", "sand", 20)}</div><strong>${moeda(aReceber)}</strong><span class="stat-note">${plural(pend.length, "atendimento", "atendimentos")}, todos os períodos</span><a class="text-link" href="#/financeiro?aba=pendencias">Ver valores a receber</a></article>` : ""}
    <article class="today-card"><div class="card-head"><span class="stat-label">Horários livres</span>${tile("clock", "blush", 20)}</div><strong>${livres.length}</strong><span class="stat-note">${livres[0] ? `Próximo: ${livres[0][0]}–${livres[0][1]}` : "Agenda cheia"}</span></article></section>`;
  const cliCard = pode("clientes.ler") ? `<section class="panel panel-pad tabbed" style="--tab: var(--tom-sand)"><div class="card-head"><h2>Clientes</h2>${tile("users", "sand", 20)}</div><div class="mini-stats"><div><strong>${aniv.length}</strong><span>Aniversários</span></div><div><strong>${r30}</strong><span>Sem visita há 30+ dias</span></div><div><strong>${vip}</strong><span>VIP sem agendamento</span></div></div>${aniv.length ? `<p class="muted" style="margin-top:var(--space-3)">Hoje: ${aniv.map((p) => esc(p.nome)).join(", ")}</p>` : ""}<p><a class="text-link" href="#/clientes?seg=30">Ver clientes sem visita</a></p></section>` : "";
  const html = `<section class="dash-hero"><span class="eyebrow">${dataBR(h)} · ${diaSemana(h)}</span><div class="dash-title"><h1 style="color:inherit">Hoje</h1><span class="dash-greeting">${sd}${nome}!</span></div></section>` +
    (rap.length ? `<section class="quick-actions atalhos-hoje" aria-label="Ações rápidas">${rap.map(qaHtml).join("")}</section>` : "") +
    `<div class="dash"><div class="dash-main" style="display:grid;gap:var(--space-5);align-content:start">${ins.length ? `<ul class="insights panel" aria-label="Avisos da agenda">${ins.join("")}</ul>` : ""}${proximoCard}<section class="panel"><div class="panel-heading"><h2>Agenda de hoje</h2><a class="text-link" href="#/agenda">Abrir agenda ${ic("right", 16)}</a></div>${lista.length ? `<div class="appt-list" id="lista-hoje">${lista.map((a) => cartao(a)).join("")}</div>` : vazio("Nenhum atendimento hoje", "Que tal preencher a agenda?", "#/atendimento/novo", "Novo agendamento")}</section></div>
    <aside class="dash-side" aria-label="Resumo do dia">${indicadores}${cliCard}</aside></div>`;
  return { html, depois: (el, rec) => ligarStatus(el, rec), tela: "hoje" };
});
// ============================ PAINEL ============================
rota(/^(painel|)$/, async (_, q) => {
  if (!pode("financeiro.ler")) return { redirecionar: "#/hoje" };
  const { p: ch, de: qde, ate: qate } = parametrosPeriodo(q, "30dias"); const [i, f] = periodo(ch, qde, qate), r = await Fin.resumo(i, f); // 11.4: parâmetros validados
  const dias = []; for (let d = i; d <= f && dias.length < 62; d = somarDias(d, 1)) dias.push(d);
  const html = cab("Financeiro", "Painel", "Como está o salão — tudo calculado a partir dos registros neste dispositivo.") +
    `<div class="period-filter panel"><div class="period-chips">${PERIODOS.map(([k, n]) => `<a class="chip${ch === k ? " active" : ""}" href="#/painel?p=${esc(k)}">${n}</a>`).join("")}</div></div>
    <div class="kpi-grid"><div class="kpi kpi-accent"><div class="card-head"><span class="stat-label">Recebido</span>${tile("trend", "ink", 20)}</div><strong>${moeda(r.recebido)}</strong></div><div class="kpi"><div class="card-head"><span class="stat-label">Despesas</span>${tile("receipt", "sand", 20)}</div><strong>${moeda(r.despesas)}</strong></div><div class="kpi"><div class="card-head"><span class="stat-label">Resultado</span>${tile("wallet", "wine", 20)}</div><strong>${moeda(r.lucro)}</strong></div><div class="kpi kpi-warn"><div class="card-head"><span class="stat-label">A receber</span>${tile("alert", "sand", 20)}</div><strong>${moeda(r.aReceber)}</strong><span class="stat-note">${plural(r.pendentes, "atendimento", "atendimentos")}, todos os períodos</span></div>
    <div class="kpi"><div class="card-head"><span class="stat-label">Atendimentos</span>${tile("calendar", "blush", 20)}</div><strong>${r.atendimentos}</strong><span class="stat-note">${plural(r.realizados, "realizado", "realizados")} · ${plural(r.cancelados, "cancelado", "cancelados")} · ${plural(r.faltas, "falta", "faltas")}</span></div><div class="kpi"><div class="card-head"><span class="stat-label">Ticket médio</span>${tile("star", "rose", 20)}</div><strong>${moeda(r.ticket)}</strong></div></div>
    <div class="chart-grid"><div class="chart-wide">${grafico("Recebido por dia", { labels: dias.map((d) => d.slice(8) + "/" + d.slice(5, 7)), values: dias.map((d) => r.porDia[d] || 0), kind: "bar", money: true })}</div>${grafico("Formas de pagamento", { labels: Object.keys(r.porForma), values: Object.values(r.porForma), kind: "donut", money: true })}</div>`;
  return { html };
});
// ============================ AGENDA ============================
rota(/^agenda$/, async (_, q) => {
  const { data: sel, modo, situacao: st } = lerParametros(q, { data: PARAM.data(hojeISO), modo: PARAM.enumerado(["dia", "semana", "lista"], "dia"), situacao: PARAM.enumerado(SITUACOES_AGENDAMENTO.map(([k]) => k), "") }); // 11.4: validados; 11.8: só situações de agendamento
  let de = sel, ate = sel, ant, prox;
  if (modo === "semana") { const dt = new Date(sel + "T12:00:00"); de = somarDias(sel, -((dt.getDay() + 6) % 7)); ate = somarDias(de, 6); ant = somarDias(sel, -7); prox = somarDias(sel, 7); }
  else if (modo === "lista") { ate = somarDias(sel, 60); ant = somarDias(sel, -60); prox = somarDias(sel, 60); } else { ant = somarDias(sel, -1); prox = somarDias(sel, 1); }
  // 11.8: aba Agendamentos — só agendamentos (nunca encaixe); em atendimento e realizados ficam na aba Atendimentos.
  // Sem filtro: compromissos (aguardando, confirmados e "A classificar"); Cancelado/Falta: histórico consultável.
  const hoje = hojeISO(), lista = (await Ag.listar({ de, ate })).filter((a) => !ehEncaixe(a) && (st ? a.status_atendimento === st : ["Agendado", "Confirmado", "A classificar"].includes(a.status_atendimento))), L = (m) => `#/agenda?modo=${esc(m)}&data=${esc(sel)}`;
  const pendencias = (await Ag.listar()).filter((a) => classificar(a, hoje) === "pendencia"); // nunca somem nem viram realizado sozinhas
  let corpo;
  if (modo === "semana") { const dias = [...Array(7)].map((_, k) => somarDias(de, k));
    corpo = `<div class="week-grid">${dias.map((d) => { const l = lista.filter((a) => a.data === d); return `<section class="panel week-col${d === hojeISO() ? " is-today" : ""}"><header><a href="#/agenda?modo=dia&data=${esc(d)}"><span class="eyebrow">${diaSemana(d)}</span><strong>${dataBR(d).slice(0, 5)}</strong></a><span class="calendar-count">${l.length}</span></header>${l.map((a) => `<a class="week-appt" href="#/atendimento/${a.id}"><strong>${esc(horarioTexto(a, a.fim))}</strong>${esc(a.cliente_nome)}<small>${esc(a.servico)}</small>${badgeA(a.status_atendimento)}</a>`).join("") || `<a class="week-empty" href="#/atendimento/novo?data=${esc(d)}">${ic("plus", 18)} livre</a>`}</section>`; }).join("")}</div>`; }
  else corpo = lista.length ? `<section class="panel"><div class="appt-list" id="lista-ag">${lista.map((a) => cartao(a, modo === "lista" ? "data" : "")).join("")}</div></section>` : `<section class="panel">${vazio(st ? "Nenhum registro com esta situação neste período" : "Nenhum agendamento neste período", "", "#/atendimento/novo?data=" + esc(sel), `${ic("plus", 18)} Novo agendamento`)}</section>`;
  const cfg = await config(), livres = modo === "dia" ? await Ag.livres(sel, cfg.agenda_inicio, cfg.agenda_fim) : [];
  // 11.12.0 (B8, A1): a navegação de data vem logo abaixo das abas, seguida do resumo e da lista do dia que ela controla;
  // as pendências (as mesmas, com as mesmas ações) ficam depois da lista, anunciadas por um aviso acima dela com atalho.
  const blocoPend = pendencias.length ? `<section class="panel" data-pendencias><div class="panel-heading"><h2 tabindex="-1">Pendências — agendamentos passados sem conclusão</h2><span class="muted">${pendencias.length}</span></div><p class="muted">Nada é marcado como realizado automaticamente. Para cada um, decida: foi realizado, falta, cancelamento ou remarcar.</p><div class="appt-list">${pendencias.map((a) => cartao(a, "data")).join("")}</div></section>` : "";
  const html = cab("Operação", "Agenda", esc(`${diaSemana(sel)}, ${dataBR(sel)}`), pode("agenda.gravar") ? `<a class="button" href="#/atendimento/novo?data=${esc(sel)}">${ic("plus", 18)} Novo agendamento</a>` : "") +
    abasAgenda("agendamentos") +
    `<div class="agenda-bar panel"><div class="agenda-date-nav"><a class="button button-light" href="#/agenda?modo=${esc(modo)}&data=${esc(ant)}" aria-label="Anterior">←</a><input type="date" id="agenda-data" value="${esc(sel)}" aria-label="Data"><a class="button button-light" href="#/agenda?modo=${esc(modo)}&data=${esc(prox)}" aria-label="Próximo">${ic("right", 16)}</a><a class="text-link" href="#/agenda?modo=${esc(modo)}">Hoje</a></div>
    <div class="segmented">${[["dia", "Dia"], ["semana", "Semana"], ["lista", "Lista"]].map(([k, n]) => `<a class="${modo === k ? "active" : ""}" href="${L(k)}">${n}</a>`).join("")}</div>
    <select id="agenda-sit" aria-label="Situação">${opts(SITUACOES_AGENDAMENTO, st)}</select></div>
    <p class="agenda-summary muted">${st ? `${plural(lista.length, "registro", "registros")} · ${esc(st)}` : `${plural(lista.length, "agendamento", "agendamentos")} · ${lista.filter((a) => a.status_atendimento === "Agendado").length} aguardando confirmação · ${plural(lista.filter((a) => a.status_atendimento === "Confirmado").length, "confirmado", "confirmados")}`}</p>` +
    (pendencias.length ? `<p class="agenda-aviso-pend">${ic("alert", 16)}<span>${plural(pendencias.length, "agendamento de dia anterior", "agendamentos de dias anteriores", true)} sem conclusão. <button class="text-link" type="button" data-ir-pendencias>Ver pendências</button></span></p>` : "") +
    (livres.length ? `<div class="free-slots"><span class="muted">Horários livres:</span>${livres.map((l) => `<a class="chip" href="#/atendimento/novo?data=${esc(sel)}&inicio=${esc(l[0])}">${l[0]}–${l[1]}</a>`).join("")}</div>` : "") + corpo + blocoPend;
  return { html, depois: (el, rec) => { ligarStatus(el, rec);
    const ir = el.querySelector("[data-ir-pendencias]"); if (ir) ir.onclick = () => { const alvo = el.querySelector("[data-pendencias]"), topo = [".topo", ".appbar"].map((q) => document.querySelector(q)).find((e) => e && getComputedStyle(e).position === "sticky")?.getBoundingClientRect().bottom || 0; /* 11.15.0: o elemento fixo é .topo (barra + avisos) em ≥ 700 px e .appbar no celular, onde os avisos rolam */
      window.scrollTo({ top: alvo.getBoundingClientRect().top + window.scrollY - topo - 12 }); alvo.querySelector("h2").focus({ preventScroll: true }); };
    el.querySelector("#agenda-data").onchange = (e) => (location.hash = `#/agenda?modo=${modo}&data=${e.target.value}`); el.querySelector("#agenda-sit").onchange = (e) => (location.hash = `#/agenda?modo=${modo}&data=${sel}&situacao=${encodeURIComponent(e.target.value)}`); } };
});
/** 11.8: as duas abas da agenda (mesmo padrão visual de segmentos já usado na agenda). */
const SITUACOES_AGENDAMENTO = [["", "Compromissos (aguardando e confirmados)"], ["Agendado", "Aguardando confirmação"], ["Confirmado", "Confirmados"], ["Cancelado", "Histórico: cancelados"], ["Falta", "Histórico: faltas"]];
const abasAgenda = (ativa) => `<nav class="segmented" aria-label="Agenda" data-abas-agenda>${[["agendamentos", "#/agenda", "Agendamentos"], ["atendimentos", "#/atendimentos", "Atendimentos"]].map(([k, h, n]) => `<a class="${ativa === k ? "active" : ""}" href="${h}"${ativa === k ? ' aria-current="page"' : ""}>${n}</a>`).join("")}</nav>`;
// ============================ ATENDIMENTOS (11.8) ============================
rota(/^atendimentos$/, async (_, q) => {
  const hoje = hojeISO(), P = lerParametros(q, { situacao: PARAM.enumerado(["andamento", "realizados"], ""), de: PARAM.data(() => somarDias(hoje, -30)), ate: PARAM.data(() => hoje), cliente: PARAM.id(),
    servico: PARAM.texto(60), origem: PARAM.enumerado(ORIGENS, ""), pagamento: PARAM.enumerado(STATUS_PAGAMENTO, "") });
  const [todos, cs] = [await Ag.listar(), pode("clientes.ler") ? await Cli.listarNomes() : []];
  const filtrados = filtrarAtendimentos(todos, { hoje, ...P }), andamento = filtrados.filter((a) => classificar(a, hoje) === "andamento"), realizados = filtrados.filter((a) => classificar(a, hoje) === "realizado");
  const filtro = `<form class="panel filter-panel" id="f-filtro-at"><div class="form-grid form-grid-3">
    <label class="field">Situação<select name="situacao">${opts([["", "Em andamento e realizados"], ["andamento", "Em andamento"], ["realizados", "Realizados"]], P.situacao)}</select></label>
    <label class="field">De<input type="date" name="de" value="${esc(P.de)}"></label><label class="field">Até<input type="date" name="ate" value="${esc(P.ate)}"></label>
    <label class="field">Cliente<select name="cliente"><option value="">Todas</option>${cs.map((c) => `<option value="${c.id}" ${P.cliente === c.id ? "selected" : ""}>${esc(c.nome)}</option>`).join("")}</select></label>
    <label class="field">Serviço<input name="servico" maxlength="60" value="${esc(P.servico)}"></label>
    <label class="field">Origem<select name="origem">${opts([["", "Todas"], ["agendamento", "Agendamento"], ["encaixe", "Encaixe"]], P.origem)}</select></label>
    <label class="field">Pagamento<select name="pagamento"><option value="">Todas</option>${opts(STATUS_PAGAMENTO, P.pagamento)}</select></label></div>
    <div class="form-actions"><button class="button button-light" type="submit">Filtrar</button><a class="text-link" href="#/atendimentos">Limpar filtros</a></div></form>`;
  const secao = (titulo, l, vazioTxt, attr) => `<section class="panel" ${attr}><div class="panel-heading"><h2>${titulo}</h2><span class="muted">${l.length}</span></div>${l.length ? `<div class="appt-list">${l.map((a) => cartao(a, "data")).join("")}</div>` : `<p class="muted">${vazioTxt}</p>`}</section>`;
  const html = cab("Agenda", "Atendimentos", "Em andamento e realizados — inclusive encaixes.", pode("agenda.gravar") ? `<a class="button" href="#/atendimento/encaixe">${ic("plus", 18)} Registrar atendimento já concluído</a>` : "") +
    abasAgenda("atendimentos") + filtro +
    (P.situacao === "realizados" ? "" : secao("Em andamento", andamento, "Nenhum atendimento em andamento.", "data-andamento")) +
    (P.situacao === "andamento" ? "" : secao(`Realizados · ${esc(dataBR(P.de))} a ${esc(dataBR(P.ate))}`, realizados, "Nenhum atendimento realizado com estes filtros.", "data-realizados"));
  return { html, depois: (el, rec) => { ligarStatus(el, rec);
    el.querySelector("#f-filtro-at").onsubmit = (e) => { e.preventDefault(); const f = new FormData(e.target), p = new URLSearchParams();
      for (const [k, v] of f.entries()) if (String(v).trim()) p.set(k, String(v).trim()); location.hash = "#/atendimentos" + (p.toString() ? "?" + p : ""); }; } };
});
// ============================ ENCAIXE (11.8) ============================
/* 11.17.0 (UX-16.1, AG-04): preço do serviço ao trocar o serviço, nos dois formulários (agendamento e encaixe).
 *  Preço herdado (campo vazio ou ainda igual ao último preço de tabela preenchido aqui) acompanha o novo serviço.
 *  Preço digitado pela usuária é mantido, com aviso e o preço de tabela do novo serviço. Em edição, o valor
 *  registrado nunca é trocado automaticamente. Devolve a função da troca (que retorna a opção do catálogo ou null). */
function ligarPrecoServico(el, editando, aposPreco = () => {}) {
  const $ = (s) => el.querySelector(s), campo = $("#valor"), aviso = $("#aviso-preco");
  let auto = null; // centavos do último preço de tabela preenchido automaticamente nesta tela (null: nenhum)
  const avisar = (t) => { aviso.textContent = t; aviso.hidden = !t; };
  campo.addEventListener("input", () => avisar("")); // a usuária assumiu o valor: o aviso anterior deixa de valer
  return () => {
    const nome = $("#servico").value.trim(), o = [...el.querySelectorAll("#lista-servicos option")].find((x) => x.value.toLowerCase() === nome.toLowerCase());
    const txt = campo.value.trim(), atual = txt ? parseMoeda(txt) : null, herdado = !editando && (atual === null || atual === auto);
    if (!o) { avisar(herdado && atual !== null && nome ? `«${nome}» não está no catálogo de serviços. O valor ${reais(atual)} veio do serviço escolhido antes: confira antes de salvar.` : ""); return null; }
    const tabela = parseMoeda(o.dataset.p);
    if (atual === tabela) { if (!editando) auto = tabela; avisar(""); return o; }
    if (herdado) { campo.value = o.dataset.p; auto = tabela; avisar(""); aposPreco(); return o; }
    const mantido = Number.isNaN(atual) ? `"${txt}"` : reais(atual);
    avisar(editando ? `Valor registrado mantido: ${mantido}. Preço de tabela de «${o.value}»: ${reais(tabela)}. Altere o valor se quiser cobrar o preço de tabela.`
      : `Valor mantido: ${mantido} (alterado manualmente). Preço de tabela de «${o.value}»: ${reais(tabela)}.`);
    return o;
  };
}
/** Atendimento sem agendamento, registrado já concluído: nasce Realizado, origem encaixe, horários reais próprios e só os
 *  pagamentos informados. Nenhum agendamento é criado. Em edição: dados do serviço (pagamentos: tela de pagamento). */
async function formEncaixe(id) {
  if (!pode("agenda.gravar")) return { redirecionar: "#/atendimentos" };
  const [cs, ss] = [await Cli.listarNomes(), await Srv.listar({ apenasAtivos: true })], hoje = hojeISO();
  const a = id ? await Ag.obter(id) : null; if (id && (!a || !ehEncaixe(a))) return { html: vazio("Encaixe não encontrado", "", "#/atendimentos", "Voltar") };
  const vLida = a ? versaoDoRegistro("atendimentos", a) : null, v = a || { cliente_id: "", data: hoje, servico: "", valor_centavos: 0, inicio_real: "", fim_real: "" };
  const formasPg = (sel = "") => opts([["", "Selecione"], ...Ag.FORMAS_RECEBIMENTO.map((f) => [f, f])], sel);
  const linhaPg = () => `<div class="form-grid form-grid-3" data-pg><label class="field">Forma<select name="pg_forma">${formasPg()}</select></label><label class="field">Valor recebido (R$)<input name="pg_valor" inputmode="decimal" placeholder="0,00"></label><label class="field">Data do recebimento<input type="date" name="pg_data" value="${esc(v.data)}" ${limitesAteHoje("operacao")}></label></div>`;
  const html = cab("Atendimentos", id ? "Editar dados do encaixe" : "Registrar atendimento já concluído", "O registro já nasce realizado. Nenhum agendamento é criado.", `<button class="button button-light" type="button" onclick="history.back()">${ic("left", 16)} Voltar</button>`) +
  `<form class="panel form-panel" id="f-enc"><h2 class="form-section-title">Cliente</h2><div class="form-grid"><label class="field field-full">Cliente cadastrada<select name="cliente_id" id="cliente-existente"><option value="">Selecione uma cliente</option>${cs.map((c) => `<option value="${c.id}" ${v.cliente_id == c.id ? "selected" : ""}>${esc(c.nome)} — ${esc(c.telefone)}</option>`).join("")}</select></label>
   ${id ? "" : `<div class="field field-full"><button class="button button-light" type="button" id="toggle-nova">${ic("plus", 18)} Cadastrar nova cliente aqui</button></div><div class="form-grid field-full" id="nova-fields" hidden><label class="field">Nome<input name="novo_nome" maxlength="120"></label><label class="field">Telefone<input name="novo_tel" type="tel" maxlength="30"></label></div>`}</div>
   <h2 class="form-section-title">Serviço realizado</h2><div class="form-grid"><label class="field field-full">Serviço<input name="servico" id="servico" list="lista-servicos" required maxlength="120" autocomplete="off" value="${esc(v.servico)}"><datalist id="lista-servicos">${ss.map((s) => `<option value="${esc(s.nome)}" data-p="${(s.preco_centavos / 100).toFixed(2).replace(".", ",")}"></option>`).join("")}</datalist></label>
   <label class="field">Valor do serviço (R$)<input name="valor" id="valor" required inputmode="decimal" placeholder="0,00" value="${v.valor_centavos ? (v.valor_centavos / 100).toFixed(2).replace(".", ",") : ""}"></label><div class="alert aviso field-full" id="aviso-preco" role="status" hidden></div></div>
   <h2 class="form-section-title">Quando aconteceu</h2><div class="form-grid form-grid-3"><label class="field">Data do serviço<input type="date" name="data" id="data" required value="${esc(v.data)}" ${limitesAteHoje("operacao", id ? a.data : null)}></label>
   <label class="field">Início real (opcional)<input type="time" name="inicio_real" value="${esc(v.inicio_real || "")}"></label><label class="field">Término real (opcional)<input type="time" name="fim_real" value="${esc(v.fim_real || "")}"></label></div>
   ${id ? `<p class="muted">Pagamentos e estornos deste atendimento: <a class="text-link" href="#/atendimento/${a.id}/pagamento">tela de pagamento</a>.</p>` : `<h2 class="form-section-title">Pagamentos recebidos</h2><p class="muted">Informe só o que foi efetivamente recebido. O que faltar fica como saldo a receber.</p><div id="pagamentos">${linhaPg()}</div><div class="form-actions"><button class="button button-light" type="button" id="mais-pg">${ic("plus", 18)} Outro pagamento</button></div>`}
   <div class="form-actions"><button class="button" type="submit">${id ? "Salvar alterações" : "Registrar atendimento concluído"}</button><a class="button button-light" href="#/atendimentos">Sair sem salvar</a></div></form>`;
  return { html, depois: (el) => {
    const $ = (s) => el.querySelector(s);
    $("#servico").onchange = ligarPrecoServico(el, !!id); // 11.17.0 (UX-16.1): herdado x manual; edição preserva
    const tg = $("#toggle-nova"); if (tg) tg.onclick = () => { const a2 = $("#nova-fields").hidden; $("#nova-fields").hidden = !a2; $("#cliente-existente").disabled = a2; tg.innerHTML = a2 ? `${ic("x", 18)} Usar cliente já cadastrada` : `${ic("plus", 18)} Cadastrar nova cliente aqui`; };
    const mais = $("#mais-pg"); if (mais) mais.onclick = () => $("#pagamentos").insertAdjacentHTML("beforeend", linhaPg());
    ligarForm("#f-enc", async (d, f) => {
      const valor = parseMoeda(d.valor); if (Number.isNaN(valor)) throw new Error("Informe um valor válido, ex.: 90,00.");
      const base = { cliente_id: +d.cliente_id || 0, data: d.data, servico: d.servico, valor_centavos: valor, inicio_real: d.inicio_real || "", fim_real: d.fim_real || "" };
      if (id) { await Ag.editarEncaixe({ id, ...base }, { versaoLida: vLida }); toast("Encaixe atualizado."); location.hash = `#/atendimento/${id}`; return; }
      const nova = $("#nova-fields") && !$("#nova-fields").hidden ? { nome: d.novo_nome, telefone: d.novo_tel } : null;
      const pagamentos = [];
      for (const l of f.querySelectorAll("[data-pg]")) { const forma = l.querySelector("[name=pg_forma]").value, txt = l.querySelector("[name=pg_valor]").value.trim(), dt = l.querySelector("[name=pg_data]").value;
        if (!forma && !txt) continue; const vp = parseMoeda(txt); if (Number.isNaN(vp) || vp <= 0) throw new Error("Informe o valor de cada pagamento recebido."); if (!forma) throw new Error("Selecione a forma de cada pagamento.");
        pagamentos.push({ valor_centavos: vp, forma, data: dt || d.data }); }
      const novoId = await Ag.registrarEncaixe(base, { novaCliente: nova, pagamentos });
      toast("Atendimento registrado como realizado.");
      const r = await Ag.obter(novoId); if (r) await editarObservacoes(r); // observações depois, como ao concluir
      location.hash = `#/atendimento/${novoId}`; return novoId;
    }, el);
  } };
}
rota(/^atendimento\/encaixe$/, () => formEncaixe(null));
rota(/^atendimento\/(\d+)\/encaixe$/, (m) => formEncaixe(+m[1]));
// ============================ ATENDIMENTO ============================
async function formAtendimento(id, q) {
  const [cs, ss, cfg] = [(await Cli.listarNomes()), await Srv.listar({ apenasAtivos: true }), await config()]; // 11.4: só as clientes (mesma ordem)
  const a = id ? await Ag.obter(id) : null; if (id && !a) return { html: vazio("Atendimento não encontrado") };
  const vLida = a ? versaoDoRegistro("atendimentos", a) : null; // 11.5 (B1): versão que esta tela leu
  const P = lerParametros(q, { cliente: PARAM.id(), data: PARAM.data(hojeISO), inicio: PARAM.hora("") }); // 11.4: validados (cliente precisa existir)
  const v = a || { cliente_id: cs.some((c) => c.id === P.cliente) ? P.cliente : "", data: P.data, horario_agendado: P.inicio, duracao_min: 60, servico: "", valor_centavos: 0, forma_pagamento: "", observacoes: "" };
  const html = cab("Agenda", id ? "Editar ou remarcar atendimento" : "Novo agendamento", "Escolha o serviço: duração e valor são preenchidos, e você pode ajustar.", `<button class="button button-light" type="button" onclick="history.back()">${ic("left", 16)} Voltar</button>`) +
  `<form class="panel form-panel" id="f-at"><h2 class="form-section-title">Cliente</h2><div class="form-grid"><label class="field field-full">Cliente cadastrada<select name="cliente_id" id="cliente-existente"><option value="">Selecione uma cliente</option>${cs.map((c) => `<option value="${c.id}" ${v.cliente_id == c.id ? "selected" : ""}>${esc(c.nome)} — ${esc(c.telefone)}</option>`).join("")}</select></label>
   ${id ? "" : `<div class="field field-full"><button class="button button-light" type="button" id="toggle-nova">${ic("plus", 18)} Cadastrar nova cliente aqui</button></div><div class="form-grid field-full" id="nova-fields" hidden><label class="field">Nome<input name="novo_nome" maxlength="120"></label><label class="field">Telefone<input name="novo_tel" type="tel" maxlength="30"></label></div>`}</div>
   <h2 class="form-section-title">Serviço</h2><div class="form-grid"><label class="field field-full">Serviço<input name="servico" id="servico" list="lista-servicos" required maxlength="120" autocomplete="off" value="${esc(v.servico)}"><datalist id="lista-servicos">${ss.map((s) => `<option value="${esc(s.nome)}" data-d="${s.duracao_min}" data-p="${(s.preco_centavos / 100).toFixed(2).replace(".", ",")}"></option>`).join("")}</datalist></label>
   <label class="field">Valor (R$)<input name="valor" id="valor" required inputmode="decimal" placeholder="0,00" value="${v.valor_centavos ? (v.valor_centavos / 100).toFixed(2).replace(".", ",") : ""}"></label><div class="alert aviso field-full" id="aviso-preco" role="status" hidden></div></div>
   <h2 class="form-section-title">Horário</h2><div class="form-grid form-grid-3">${id ? avisoDataGravada(a.data) : ""}<label class="field">Data<input type="date" name="data" id="data" required value="${esc(v.data)}" ${limitesData("operacao", id ? a.data : null)}></label><label class="field">Início<input type="time" name="horario_agendado" id="inicio" required step="300" value="${esc(v.horario_agendado)}"></label><label class="field">Término<input type="time" id="termino"></label>
   <label class="field">Duração (min)<input type="number" name="duracao_min" id="duracao" min="5" max="720" step="5" value="${v.duracao_min || 60}"></label><div class="field field-span2"><span class="conflict-box" id="conflito" role="status" hidden></span></div></div>
   <h2 class="form-section-title">Pagamento</h2><div class="form-grid"><label class="field field-curto">Forma<select name="forma_pagamento" id="forma" required><option value="">Selecione</option>${opts(Ag.FORMAS, v.forma_pagamento)}</select></label>
   ${id ? `<div class="field"><span>Situação do pagamento</span><div class="static-field">${esc(a.status_pagamento)} · recebido ${moeda(a.valor_recebido_centavos)}</div></div>` : `<label class="field field-curto">Situação<select name="status_pagamento" id="stpg">${opts(["Pendente", "Pago", "Parcial"], "Pendente")}</select></label><label class="field" id="campo-rec" hidden>Valor já recebido (R$)<input name="valor_recebido" id="valor-rec" inputmode="decimal"></label>`}
   </div>
   <div class="form-actions"><button class="button" type="submit">${id ? "Salvar alterações" : "Salvar agendamento"}</button><a class="button button-light" href="#/agenda">Sair sem salvar</a></div></form>`;
  return { html, depois: (el) => {
    const $ = (s) => el.querySelector(s), min = Ag.min, hhmm = Ag.hhmm; let tm;
    const sinc = () => { if ($("#inicio").value && +$("#duracao").value > 0) $("#termino").value = hhmm(min($("#inicio").value) + +$("#duracao").value); };
    const checar = () => { clearTimeout(tm); tm = setTimeout(async () => { const b = $("#conflito"); if (!$("#data").value || !$("#inicio").value) return (b.hidden = true); const c = await Ag.checarConflito($("#data").value, $("#inicio").value, +$("#duracao").value || 60, id); const cl = c && (await Cli.detalhe(c.cliente_id)); b.hidden = false; b.className = "conflict-box" + (c ? "" : " is-ok"); b.textContent = c ? `Conflito: este horário se sobrepõe a ${cl?.nome || "outro atendimento"} (${c.horario_agendado}–${Ag.fim(c)}). Escolha outro horário.` : "Horário livre."; }, 250); };
    // 11.17.0 (UX-16.1): com "Pago", o recebido acompanha o valor sempre que ele muda (digitado ou herdado do catálogo).
    const recPago = () => { const s = $("#stpg"); if (s && s.value === "Pago") $("#valor-rec").value = $("#valor").value; };
    const trocarServico = ligarPrecoServico(el, !!id, recPago); $("#valor").addEventListener("input", recPago);
    $("#servico").onchange = () => { const o = trocarServico(); if (!o) return; $("#duracao").value = o.dataset.d; sinc(); checar(); };
    $("#inicio").oninput = () => { sinc(); checar(); }; $("#duracao").oninput = () => { sinc(); checar(); }; $("#data").onchange = checar;
    $("#termino").oninput = () => { const i = min($("#inicio").value), t = min($("#termino").value || "00:00"); if ($("#inicio").value && t > i) { $("#duracao").value = t - i; checar(); } }; sinc(); if ($("#inicio").value) checar();
    const tg = $("#toggle-nova"); if (tg) tg.onclick = () => { const a2 = $("#nova-fields").hidden; $("#nova-fields").hidden = !a2; $("#cliente-existente").disabled = a2; tg.innerHTML = a2 ? `${ic("x", 18)} Usar cliente já cadastrada` : `${ic("plus", 18)} Cadastrar nova cliente aqui`; };
    const pg = () => { const comb = $("#forma").value === "A combinar", s = $("#stpg"); if (!s) return; if (comb) s.value = "Pendente"; [...s.options].forEach((o) => (o.disabled = comb && o.value !== "Pendente")); $("#campo-rec").hidden = !["Pago", "Parcial"].includes(s.value); recPago(); }; if ($("#stpg")) { $("#forma").onchange = pg; $("#stpg").onchange = pg; }
    ligarForm("#f-at", async (d) => {
      const nova = !id && $("#nova-fields") && !$("#nova-fields").hidden ? { nome: d.novo_nome, telefone: d.novo_tel } : null, cid = nova ? null : +d.cliente_id; // 11.5 (B2): cliente nova vai junto, na mesma transação
      const valor = parseMoeda(d.valor); if (Number.isNaN(valor)) throw new Error("Informe um valor válido, ex.: 90,00.");
      let rec = 0; if (!id && ["Pago", "Parcial"].includes(d.status_pagamento)) { rec = parseMoeda(d.valor_recebido); if (Number.isNaN(rec) || rec <= 0) throw new Error("Informe quanto já foi recebido.");
        // 11.17.0 (UX-16.1): a situação escolhida precisa ser a que será gravada (Fin.statusPagamento: Pago se recebido >= valor).
        if (d.status_pagamento === "Pago" && rec !== valor) throw new Error("Situação Pago: o valor já recebido precisa ser igual ao valor do atendimento.");
        if (d.status_pagamento === "Parcial" && rec >= valor) throw new Error("Situação Parcial: o valor já recebido precisa ser menor que o valor do atendimento. Se recebeu tudo, escolha Pago."); }
      const novoId = await Ag.salvar({ id, cliente_id: cid, data: d.data, horario_agendado: d.horario_agendado, duracao_min: +d.duracao_min || 60, servico: d.servico, valor_centavos: valor, forma_pagamento: d.forma_pagamento }, rec, { versaoLida: vLida, novaCliente: nova }); // 11.6: sem observações (registradas ao concluir) // 11.5 (B1, B2)
      toast(id ? "Atendimento atualizado." : "Agendamento salvo."); location.hash = id ? `#/atendimento/${id}` : `#/agenda?data=${d.data}`; return novoId; });
  } };
}
rota(/^atendimento\/novo$/, (_, q) => formAtendimento(null, q));
rota(/^atendimento\/(\d+)\/editar$/, (m, q) => formAtendimento(+m[1], q));
rota(/^atendimento\/(\d+)$/, async (m) => {
  const id = +m[1], a = await Ag.obter(id); if (!a) return { html: vazio("Atendimento não encontrado", "", "#/agenda", "Voltar à agenda") };
  const podeObs = a.status_atendimento === "Realizado" && (pode("agenda.gravar") || pode("agenda.andamento")); // 11.6: mesma autorização de concluir
  const pgs = await Fin.pagamentosDe(id), idsPg = new Set(pgs.map((p) => p.id)), corrigePg = pode("dados.gerir") && sessao.usuario?.perfil === "admin"; // 11.18.0 (CMD-003): correção da data de recebimento
  const aud = pode("config.gerir") ? (await ler("auditoria")).filter((x) => (x.entidade === "atendimento" && x.entidade_id === id) || (x.entidade === "pagamento" && idsPg.has(x.entidade_id))).slice(-8).reverse() : [];
  const html = cab("Atendimento", esc(a.cliente_nome), `${esc(a.servico)} · ${esc(dataBR(a.data))} ${esc(horarioTexto(a, a.fim))}`, `<button class="button button-light" onclick="history.back()">${ic("left", 16)} Voltar</button>`) +
  `<div class="detail-grid"><section class="panel panel-pad"><div class="appt-list">${cartao(a, "", { detalhe: true })}</div><dl class="facts"><div><dt>Cliente</dt><dd><a class="text-link" href="#/cliente/${a.cliente_id}">${esc(a.cliente_nome)}</a> · ${esc(a.telefone)}</dd></div><div><dt>Origem</dt><dd>${ehEncaixe(a) ? `Encaixe (atendimento sem agendamento)${a.inicio_real ? ` · horário real ${esc(horarioTexto(a))}` : ""}` : "Agendamento"}</dd></div><div><dt>Forma de pagamento</dt><dd>${esc(a.forma_pagamento)}</dd></div><div><dt>Observações</dt><dd>${esc(a.observacoes) || "—"}${podeObs ? ` <button type="button" class="text-link" data-obs>${a.observacoes ? "Editar observações" : "Registrar observações"}</button>` : ""}</dd></div></dl></section>
  <section class="panel panel-pad money-box"><h2>Pagamento</h2><div class="money-line"><span>Valor</span><strong>${moeda(a.valor_centavos)}</strong></div><div class="money-line ok"><span>Recebido</span><strong>${moeda(a.valor_recebido_centavos)}</strong></div>${semAReceber(a) ? "" : `<div class="money-line warn"><span>A receber</span><strong>${moeda(a.saldo)}</strong></div>`}<p>${badgeP(a.status_pagamento)}</p>
  ${pgs.length ? `<ul class="mini-list">${pgs.map((p) => `<li><div>${p.tipo === "estorno" ? "Estorno" : "Recebimento"} · ${esc(p.forma_pagamento)}<small>${esc(dataBR(p.data))}${p.observacao ? " · " + esc(p.observacao) : ""}</small></div><strong>${p.tipo === "estorno" ? "−" : ""}${moeda(p.valor_centavos)}</strong>${corrigePg && p.tipo === "recebimento" && dataValida(p.data) ? ` <button type="button" class="text-link" data-corrigir-pg="${p.id}">Corrigir data</button>` : ""}</li>`).join("")}</ul>` : ""}
  ${pode("pagamentos.gravar") ? `<a class="button" href="#/atendimento/${id}/pagamento">Registrar pagamento ou estorno</a>` : ""}</section></div>
  ${aud.length ? `<section class="panel"><div class="panel-heading"><h2>Histórico de alterações</h2></div><ul class="audit-list">${aud.map((x) => `<li><time>${esc(x.quando)}</time><span class="audit-act">${esc(x.acao)}</span><span>${esc(x.resumo)} <em>${esc(x.usuario)}</em></span></li>`).join("")}</ul></section>` : ""}`;
  return { html, depois: (el, rec) => { ligarStatus(el, rec);
    el.querySelectorAll("[data-corrigir-pg]").forEach((b) => (b.onclick = () => corrigirDataRecebimento(pgs.find((x) => x.id === +b.dataset.corrigirPg), a, rec)));
    const bo = el.querySelector("[data-obs]"); // 11.6: registrar/editar depois da conclusão, sem concluir de novo
    if (bo) bo.onclick = async () => { bo.disabled = true; let r = null; try { r = await Ag.obter(id); } catch (_) {}
      if (!r || r.status_atendimento !== "Realizado") { toast("Este atendimento não está mais realizado; as observações não podem ser editadas.", "erro"); await rec(); return; }
      const aviso = await editarObservacoes(r); await rec(); if (aviso) aviso(); }; } };
});
/** 11.18.0 (CMD-003): o administrador corrige a data de um recebimento válido registrado com a data errada. Pede a data
 *  correta e o motivo, confirma e grava pela camada de dados (Fin.corrigirDataRecebimento): só a data muda; valor,
 *  forma, tipo, atendimento e cliente ficam como estão, e a correção fica na auditoria. */
async function corrigirDataRecebimento(lanc, atd, rec) {
  if (!lanc) return; const lim = faixa("operacao"), quando = dataBR(lanc.data), quanto = reais(lanc.valor_centavos), forma = lanc.forma_pagamento, diaAtd = dataBR(atd.data);
  const nova = await pedir("Corrigir data do recebimento", { rotulo: "Data correta do recebimento", tipo: "date", valor: lanc.data, min: lim.min, max: hojeISO(), ok: "Continuar",
    corpo: `Recebimento de ${quanto} (${forma}) registrado com a data ${quando}. Atendimento em ${diaAtd}. O valor, a forma e o tipo do lançamento não mudam.` }); if (!nova) return;
  const motivo = await pedir("Motivo da correção", { rotulo: "Motivo (fica na auditoria)", tipo: "textarea", maxlength: Fin.MOTIVO_MAX, ok: "Continuar", corpo: "Explique por que a data está sendo corrigida. Ex.: Pix recebido no dia do atendimento, registrado com a data de hoje." });
  if (motivo == null) return;
  if (!(await confirmar(`Trocar a data do recebimento de ${quanto} (${forma}) de ${quando} para ${dataBR(nova)}? O valor, a forma e o atendimento não mudam. A correção fica registrada na auditoria.`, { perigo: false, titulo: "Confirmar correção", ok: "Corrigir data" }))) return;
  try { await Fin.corrigirDataRecebimento(lanc.id, nova, { dataLida: lanc.data, motivo }); toast("Data do recebimento corrigida."); } catch (e) { toast(e.message, "erro"); }
  await rec();
}
rota(/^atendimento\/(\d+)\/pagamento$/, async (m) => {
  const id = +m[1], a = await Ag.obter(id); if (!a) return { html: vazio("Atendimento não encontrado") };
  const html = cab("Atendimento", "Registrar pagamento", `${esc(a.cliente_nome)} · ${esc(a.servico)}${semAReceber(a) ? "" : ` · a receber ${moeda(a.saldo)}`}`, `<a class="button button-light" href="#/atendimento/${id}">${ic("left", 16)} Voltar</a>`) +
  `<form class="panel form-panel" id="f-pg"><div class="form-grid"><label class="field">Tipo<select name="tipo"><option value="recebimento">Recebimento</option><option value="estorno">Estorno (devolução)</option></select></label><label class="field">Valor (R$)<input name="valor" required inputmode="decimal" value="${(a.saldo / 100).toFixed(2).replace(".", ",")}"></label>
  <label class="field">Forma<select name="forma">${opts(Fin.FORMAS_DESP.filter((f) => f !== "Boleto" && f !== "Não informado").concat(["Outro"]), a.forma_pagamento === "A combinar" ? "Pix" : a.forma_pagamento)}</select></label><label class="field">Data<input type="date" name="data" value="${hojeISO()}" required ${limitesData("operacao")}></label><label class="field field-full">Observação<input name="obs" maxlength="200"></label></div>
  <div class="form-actions"><button class="button" type="submit">Salvar lançamento</button></div></form>`;
  return { html, depois: (el) => ligarForm("#f-pg", async (d) => { const v = parseMoeda(d.valor); if (Number.isNaN(v)) throw new Error("Valor inválido."); await Fin.registrarPagamento(id, d.tipo, v, d.forma, d.data, d.obs); toast("Lançamento registrado."); location.hash = `#/atendimento/${id}`; }, el) };
});
// ============================ CLIENTES ============================
rota(/^clientes$/, async (_, q) => {
  const { q: busca, seg } = lerParametros(q, { q: PARAM.texto(60), seg: PARAM.numeroEm([30, 45, 60, 90], 0) }), lista = await Cli.listar({ q: busca, inativasDias: seg }); // 11.4: validados
  const html = cab("Operação", "Clientes", plural(lista.length, "cliente", "clientes"), pode("clientes.gravar") ? `<a class="button" href="#/cliente/novo">${ic("plus", 18)} Nova cliente</a>` : "") +
  `<div class="status-chips"><a class="chip${!seg ? " active" : ""}" href="#/clientes">Todas</a>${[30, 45, 60, 90].map((d) => `<a class="chip${seg === d ? " active" : ""}" href="#/clientes?seg=${d}">Sem visita há ${d}+ dias</a>`).join("")}</div>
  <form class="panel filter-panel" id="f-busca"><label class="field">Buscar por nome ou telefone<input name="q" value="${esc(busca)}" placeholder="Nome ou telefone"></label><div class="filter-actions"><button class="button" type="submit">Buscar</button></div></form>
  <section class="panel">${lista.length ? `<div class="table-wrap"><table class="responsive-table"><thead><tr><th>Nome</th><th class="col-compacta">Telefone</th><th>Visitas</th><th class="col-compacta">Última visita</th><th class="col-valor">Total recebido</th><th class="col-acoes"></th></tr></thead><tbody>${lista.map((c) => `<tr class="cliente-card"><td data-label="Nome"><a class="text-link cliente-card-link" href="#/cliente/${c.id}"><strong>${esc(c.nome)}</strong></a> ${c.tags.map((t) => `<span class="tag tag-${slug(t)}">${t}</span>`).join("")}</td><td class="col-compacta" data-label="Telefone">${esc(c.telefone)}</td><td class="num" data-label="Visitas">${c.visitas}</td><td class="col-compacta" data-label="Última visita">${c.ultima_visita ? esc(dataBR(c.ultima_visita)) : "—"}</td><td class="num col-valor" data-label="Total recebido">${moeda(c.gasto)}</td><td class="row-actions col-acoes"><a class="text-link" href="#/atendimento/novo?cliente=${c.id}" aria-label="Agendar para ${esc(c.nome)}">Agendar</a></td></tr>`).join("")}</tbody></table></div>` : vazio("Nenhuma cliente encontrada", "", "#/cliente/novo", `${ic("plus", 18)} Nova cliente`)}</section>`;
  return { html, depois: (el) => { el.querySelector("#f-busca").onsubmit = (e) => { e.preventDefault(); location.hash = `#/clientes?q=${encodeURIComponent(e.target.q.value)}`; }; } };
});
async function formCliente(id) {
  const c = id ? await Cli.detalhe(id) : {}; if (id && !c) return { html: vazio("Cliente não encontrada") };
  const vLida = id ? versaoDoRegistro("clientes", c) : null; // 11.5 (B1): versão que esta tela leu
  const html = cab("Clientes", id ? "Editar cliente" : "Nova cliente", "", `<button class="button button-light" onclick="history.back()">${ic("left", 16)} Voltar</button>`) +
  `<form class="panel form-panel" id="f-cli"><div class="form-grid"><label class="field">Nome<input name="nome" required maxlength="120" value="${esc(c.nome)}"></label><label class="field">Telefone<input name="telefone" type="tel" required maxlength="30" value="${esc(c.telefone)}"></label>${avisoDataGravada(c.data_nascimento, "data de nascimento")}<label class="field">Aniversário<input type="date" name="data_nascimento" value="${esc(c.data_nascimento)}" ${limitesData("nascimento", c.data_nascimento)}></label><label class="field">Preferências<input name="preferencias" maxlength="500" value="${esc(c.preferencias)}"></label><label class="field field-full">Observações<textarea name="observacoes" rows="3" maxlength="2000">${esc(c.observacoes)}</textarea></label></div><div class="form-actions"><button class="button" type="submit">Salvar</button></div></form>`;
  return { html, depois: (el) => ligarForm("#f-cli", async (d) => { try { const nid = await Cli.salvar({ ...d, id }, { versaoLida: vLida }); toast("Cliente salva."); location.hash = `#/cliente/${nid}`; } catch (e) { if (e.duplicada && (await confirmar(e.message, { titulo: "Salvar mesmo assim?", ok: "Salvar mesmo assim", perigo: false }))) { const nid = await Cli.salvar({ ...d, id }, { permitirDuplicada: true, versaoLida: vLida }); /* mesma versão lida */ location.hash = `#/cliente/${nid}`; } else throw e; } }, el) };
}
rota(/^cliente\/novo$/, () => formCliente(null)); rota(/^cliente\/(\d+)\/editar$/, (m) => formCliente(+m[1]));
rota(/^cliente\/(\d+)$/, async (m) => {
  const id = +m[1], c = await Cli.detalhe(id); if (!c) return { html: vazio("Cliente não encontrada", "", "#/clientes", "Voltar") };
  const html = cab("Cliente", esc(c.nome), `${esc(c.telefone)}${c.data_nascimento ? " · aniversário " + esc(dataBR(c.data_nascimento).slice(0, 5)) : ""}`, `${pode("agenda.gravar") ? `<a class="button" href="#/atendimento/novo?cliente=${id}">${ic("plus", 18)} Agendar</a>` : ""}${pode("clientes.gravar") ? `<a class="button button-light" href="#/cliente/${id}/editar">Editar</a>` : ""}`) +
  `<div class="kpi-grid kpi-grid-sm"><div class="kpi"><span class="stat-label">Visitas</span><strong>${c.visitas}</strong></div><div class="kpi"><span class="stat-label">Total recebido</span><strong>${moeda(c.gasto)}</strong></div><div class="kpi"><span class="stat-label">Ticket médio</span><strong>${moeda(c.ticket_medio)}</strong></div><div class="kpi"><span class="stat-label">Última visita</span><strong class="kpi-text">${c.ultima_visita ? esc(dataBR(c.ultima_visita)) : "—"}</strong></div></div>
  <p>${c.tags.map((t) => `<span class="tag tag-${slug(t)}">${t}</span>`).join("")}</p>${c.observacoes || c.preferencias ? `<section class="panel panel-pad"><h2>Observações</h2><p class="notes-text">${esc(c.observacoes)}</p><p class="muted">${esc(c.preferencias)}</p></section>` : ""}
  <section class="panel"><div class="panel-heading"><h2>Histórico</h2></div>${c.atendimentos.length ? `<ul class="mini-list">${c.atendimentos.map((a) => `<li><div><a class="text-link" href="#/atendimento/${a.id}">${esc(a.servico)}</a><small>${esc(dataBR(a.data))} ${esc(horarioTexto(a))} · ${esc(a.status_atendimento)}${ehEncaixe(a) ? " · encaixe" : ""}</small></div><strong>${moeda(a.valor_centavos)}</strong></li>`).join("")}</ul>` : vazio("Sem atendimentos ainda")}</section>
  ${pode("clientes.gravar") ? `<p><button class="button button-light act-danger" id="excluir-cli">Excluir cliente</button></p>` : ""}`;
  return { html, depois: (el) => { const b = el.querySelector("#excluir-cli"); if (b) b.onclick = async () => { // 11.13.0 (B9, H4): com atendimentos, a exclusão é recusada (regra de Cli.excluir, que continua valendo); o diálogo diz
    // isso em vez de pedir uma confirmação que não excluiria nada
    if (c.atendimentos.length) { await comparar("Esta cliente não pode ser excluída", { corpo: `${c.nome} tem ${plural(c.atendimentos.length, "atendimento registrado", "atendimentos registrados")}. Para preservar o histórico financeiro, clientes com atendimentos não podem ser excluídas.`, ok: "Fechar", cancelar: null }); return; }
    if (!(await confirmar(`${c.nome} será excluída do cadastro. Esta ação não pode ser desfeita.`, { titulo: "Excluir cliente?", ok: "Excluir cliente", perigo: true }))) return; try { await Cli.excluir(id); toast("Cliente excluída."); location.hash = "#/clientes"; } catch (e) { toast(e.message, "erro"); } }; } };
});
// ============================ SERVIÇOS ============================
rota(/^servicos$/, async () => {
  const l = await Srv.listar();
  const html = cab("Operação", "Serviços", "Duração e preço padrão preenchem o agendamento.", pode("servicos.gravar") ? `<a class="button" href="#/servico/novo">${ic("plus", 18)} Novo serviço</a>` : "") + `<section class="panel">${l.length ? `<div class="table-wrap"><table class="responsive-table"><thead><tr><th>Serviço</th><th>Categoria</th><th>Duração</th><th class="col-valor">Preço</th><th class="col-acoes"></th></tr></thead><tbody>${l.map((s) => `<tr class="${s.ativo ? "" : "is-inactive"}"><td data-label="Serviço"><strong>${esc(s.nome)}</strong></td><td data-label="Categoria">${esc(s.categoria)}</td><td class="num" data-label="Duração">${s.duracao_min} min</td><td class="num col-valor" data-label="Preço">${moeda(s.preco_centavos)}</td><td class="row-actions col-acoes">${pode("servicos.gravar") ? `<a class="text-link" href="#/servico/${s.id}">Editar</a><button class="text-link${s.ativo ? " text-link-danger" : ""}" data-alt="${s.id}">${s.ativo ? "Desativar" : "Ativar"}</button>` : ""}</td></tr>`).join("")}</tbody></table></div>` : vazio("Nenhum serviço", "Cadastre seus serviços.", "#/servico/novo", `${ic("plus", 18)} Novo serviço`)}</section>`;
  return { html, depois: (el, rec) => el.querySelectorAll("[data-alt]").forEach((b) => (b.onclick = async () => { await Srv.alternar(+b.dataset.alt); rec(); })) };
});
async function formServico(id) {
  const s = id ? (await Srv.listar()).find((x) => x.id === id) : { duracao_min: 60, categoria: "Outros", preco_centavos: 0, ativo: 1 }; if (!s) return { html: vazio("Serviço não encontrado") };
  const vLida = id ? versaoDoRegistro("servicos", s) : null; // 11.5 (B1): versão que esta tela leu
  const html = cab("Serviços", id ? "Editar serviço" : "Novo serviço") + `<form class="panel form-panel" id="f-srv"><div class="form-grid"><label class="field">Nome<input name="nome" required maxlength="120" value="${esc(s.nome)}"></label><label class="field">Categoria<select name="categoria">${opts(Srv.CATEGORIAS, s.categoria)}</select></label><label class="field">Duração (min)<input name="duracao_min" type="number" min="5" max="720" step="5" value="${s.duracao_min}" required></label><label class="field">Preço (R$)<input name="preco" inputmode="decimal" value="${(s.preco_centavos / 100).toFixed(2).replace(".", ",")}"></label><label class="field check-field"><span><input type="checkbox" name="ativo" ${s.ativo ? "checked" : ""}> Ativo</span></label></div><div class="form-actions"><button class="button" type="submit">Salvar</button><a class="button button-light" href="#/servicos">Sair sem salvar</a></div></form>`;
  return { html, depois: (el) => ligarForm("#f-srv", async (d) => { const p = parseMoeda(d.preco || "0"); if (Number.isNaN(p)) throw new Error("Preço inválido."); await Srv.salvar({ id, nome: d.nome, categoria: d.categoria, duracao_min: d.duracao_min, preco_centavos: p, ativo: !!d.ativo }, { versaoLida: vLida }); toast("Serviço salvo."); location.hash = "#/servicos"; }, el) };
}
rota(/^servico\/novo$/, () => formServico(null)); rota(/^servico\/(\d+)$/, (m) => formServico(+m[1]));
// ============================ FINANCEIRO / DESPESAS ============================
rota(/^financeiro$/, async (_, q) => {
  const periodos = [["hoje", "Hoje"], ["7dias", "7 dias"], ["30dias", "30 dias"], ["mes", "Este mês"], ["mes_anterior", "Mês anterior"], ["ano", "Este ano"], ["ano_anterior", "Ano anterior"]];
  const chaves = periodos.map(([k]) => k).concat(["personalizado"]);
  let periodoEscolhido = chaves.includes(q.get("p")) ? q.get("p") : "mes";
  const hoje = hojeISO(), ano = Number(hoje.slice(0, 4)), inicioMes = hoje.slice(0, 7) + "-01";
  let i = inicioMes, f = hoje;
  if (periodoEscolhido === "hoje") i = f = hoje;
  else if (periodoEscolhido === "7dias") i = somarDias(hoje, -6);
  else if (periodoEscolhido === "30dias") i = somarDias(hoje, -29);
  else if (periodoEscolhido === "mes_anterior") { f = somarDias(inicioMes, -1); i = f.slice(0, 7) + "-01"; }
  else if (periodoEscolhido === "ano") i = ano + "-01-01";
  else if (periodoEscolhido === "ano_anterior") { i = (ano - 1) + "-01-01"; f = (ano - 1) + "-12-31"; }
  else if (periodoEscolhido === "personalizado") {
    const de = q.get("de"), ate = q.get("ate");
    if (dataValida(de) && dataValida(ate) && de <= ate) { i = de; f = ate; }
    else periodoEscolhido = "mes";
  }
  const dias = Math.round((Date.parse(f + "T00:00:00Z") - Date.parse(i + "T00:00:00Z")) / 86400000) + 1;
  const padraoGrupo = dias <= 31 ? "dia" : dias <= 180 ? "semana" : "mes";
  const grupo = ["dia", "semana", "mes"].includes(q.get("g")) ? q.get("g") : padraoGrupo;
  const aba = PARAM.enumerado(["resumo", "recebimentos", "pendencias"], "resumo")(q.get("aba"));
  const anteriorAte = somarDias(i, -1), anteriorDe = somarDias(anteriorAte, -(dias - 1));
  const r = await Fin.analise(i, f, grupo, { de: anteriorDe, ate: anteriorAte });
  const ats = await Ag.listar(), pend = ats.filter((a) => ["Realizado", "A classificar"].includes(a.status_atendimento) && ["Pendente", "Parcial"].includes(a.status_pagamento) && a.saldo > 0).sort((a, b) => a.data.localeCompare(b.data));
  const cs = new Map(ats.map((a) => [a.id, a]));
  const qs = "p=" + encodeURIComponent(periodoEscolhido) + (periodoEscolhido === "personalizado" ? "&de=" + encodeURIComponent(i) + "&ate=" + encodeURIComponent(f) : "");
  const linkGrupo = (g) => "#/financeiro?" + qs + "&aba=" + aba + "&g=" + g;
  const linkAba = (a) => "#/financeiro?" + qs + "&aba=" + a + "&g=" + grupo;
  const diferenca = (atual, passado) => {
    const delta = atual - passado, sinal = delta > 0 ? "+" : delta < 0 ? "−" : "";
    const absoluto = sinal + moeda(Math.abs(delta));
    const pct = passado > 0 ? " · " + (delta > 0 ? "+" : "") + (delta / passado * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 }) + "%" : passado === 0 ? " · sem base anterior" : " · base anterior negativa";
    return absoluto + pct;
  };
  const comparacaoCard = (rotulo, atual, passado) => `<div class="finance-compare"><span>${rotulo}</span><strong>${moeda(atual)}</strong><small>Anterior: ${moeda(passado)} · ${diferenca(atual, passado)}</small></div>`;
  const corpo = aba === "pendencias" ? `<section class="panel">${pend.length ? `<ul class="mini-list">${pend.map((a) => `<li><div><a class="text-link" href="#/atendimento/${a.id}"><strong>${esc(a.cliente_nome)}</strong></a><small>${esc(a.servico)} · ${esc(dataBR(a.data))}</small></div><div class="row-actions"><strong>${moeda(a.saldo)}</strong><button class="act-btn act-primary" data-saldo="${a.id}">Receber saldo</button></div></li>`).join("")}</ul>` : vazio("Nada a receber")}</section>`
   : aba === "recebimentos" ? `<section class="panel">${r.pagamentos.length ? `<div class="table-wrap"><table class="responsive-table"><thead><tr><th class="col-compacta">Data</th><th>Cliente</th><th>Tipo</th><th>Forma</th><th class="col-valor">Valor</th></tr></thead><tbody>${r.pagamentos.slice().sort((a, b) => b.data.localeCompare(a.data) || b.id - a.id).map((p) => `<tr><td class="col-compacta" data-label="Data">${esc(dataBR(p.data))}</td><td data-label="Cliente">${esc(cs.get(p.atendimento_id)?.cliente_nome || "—")}</td><td data-label="Tipo">${p.tipo === "estorno" ? "Estorno" : "Recebimento"}</td><td data-label="Forma">${esc(p.forma_pagamento)}</td><td class="num col-valor" data-label="Valor">${p.tipo === "estorno" ? "−" : ""}${moeda(p.valor_centavos)}</td></tr>`).join("")}</tbody></table></div>` : vazio("Nenhum recebimento no período")}</section>`
   : (() => {
      const multi = { kind: "grouped", money: true, labels: r.serie.map((x) => x.label), series: [
        { label: "Recebido líquido", color: "#2f7f79", values: r.serie.map((x) => x.recebidoLiquido) },
        { label: "Despesas", color: "#c58a1d", values: r.serie.map((x) => x.despesas) },
        { label: "Resultado", color: "#a23a5a", values: r.serie.map((x) => x.resultado) }
      ] };
      const multiTemDados = multi.series.some((s) => s.values.some((v) => v !== 0));
      const graficoMultiplo = `<div class="chart-card panel"><div class="panel-heading"><h2>Recebido líquido × despesas × resultado</h2></div><div class="chart-legend">${multi.series.map((s) => `<span><i style="background:${s.color}"></i>${esc(s.label)}</span>`).join("")}</div>${multiTemDados ? `<div class="chart" role="img" aria-label="Gráfico: recebido líquido, despesas e resultado por ${esc(grupo)}" data-chart='${chartAttr(multi)}' style="height:260px"></div>` : '<p class="chart-empty muted">Sem dados neste período.</p>'}</div>`;
      const comparativo = r.comparativo || { recebidoLiquido: 0, despesas: 0, resultado: 0 };
      const kpis = `<div class="kpi-grid finance-kpis">
        <div class="kpi kpi-accent"><span class="stat-label">Recebimentos brutos</span><strong>${moeda(r.recebidoBruto)}</strong><span class="stat-note">Entradas lançadas</span></div>
        <div class="kpi"><span class="stat-label">Estornos</span><strong>${moeda(r.estornos)}</strong><span class="stat-note">Valores devolvidos</span></div>
        <div class="kpi"><span class="stat-label">Recebido líquido</span><strong>${moeda(r.recebidoLiquido)}</strong><span class="stat-note">Entradas menos estornos</span></div>
        <div class="kpi"><span class="stat-label">Despesas registradas</span><strong>${moeda(r.despesas)}</strong><span class="stat-note">No período selecionado</span></div>
        <div class="kpi ${r.resultado >= 0 ? "kpi-accent" : "kpi-warn"}"><span class="stat-label">Resultado do período</span><strong>${moeda(r.resultado)}</strong><span class="stat-note">Recebido líquido − despesas</span></div>
        <div class="kpi"><span class="stat-label">A receber</span><strong>${moeda(r.aReceber)}</strong><span class="stat-note">${plural(r.pendentes, "atendimento", "atendimentos")}, todos os períodos</span></div>
        <div class="kpi"><span class="stat-label">Ticket médio realizado</span><strong>${moeda(r.ticketMedio)}</strong><span class="stat-note">${plural(r.realizados, "atendimento realizado", "atendimentos realizados")}</span></div>
        <div class="kpi"><span class="stat-label">Cancelamentos e faltas</span><strong>${r.cancelados + r.faltas}</strong><span class="stat-note">${plural(r.cancelados, "cancelado", "cancelados")} · ${plural(r.faltas, "falta", "faltas")}</span></div>
      </div>`;
      const comparacoes = `<section class="finance-comparisons"><div class="panel-heading"><h2>Comparação com o período anterior</h2><span class="muted">${dataBR(anteriorDe)} a ${dataBR(anteriorAte)}</span></div><div class="finance-compare-grid">${comparacaoCard("Recebido líquido", r.recebidoLiquido, comparativo.recebidoLiquido)}${comparacaoCard("Despesas registradas", r.despesas, comparativo.despesas)}${comparacaoCard("Resultado do período", r.resultado, comparativo.resultado)}</div></section>`;
      const evolucao = grafico("Evolução dos recebimentos brutos", { kind: "line", money: true, labels: r.serie.map((x) => x.label), values: r.serie.map((x) => x.recebidoBruto) }, 220);
      const formas = grafico("Recebimentos por forma de pagamento", { kind: "donut", money: true, labels: r.porForma.map((x) => x.label), values: r.porForma.map((x) => x.valor) }, 230);
      const categorias = grafico("Despesas por categoria", { kind: "hbar", money: true, labels: r.porCategoria.slice(0, 8).map((x) => x.label), values: r.porCategoria.slice(0, 8).map((x) => x.valor) }, 230);
      const frequencia = grafico("Frequência de atendimentos por dia da semana", { kind: "bar", money: false, labels: r.frequenciaSemana.map((x) => x.dia.slice(0, 3)), values: r.frequenciaSemana.map((x) => x.atendimentos) }, 220);
      return `<div class="finance-dashboard">${kpis}${comparacoes}<div class="finance-chart-grid">${multiTemDados ? graficoMultiplo : '<div class="chart-card panel"><p class="chart-empty muted">Sem dados neste período para comparar recebimentos, despesas e resultado.</p></div>'}${evolucao}${formas}${categorias}${frequencia}</div><p class="finance-footnote muted">Recebimentos e estornos usam a data do lançamento; despesas usam a data da despesa; frequência e ticket médio usam a data do atendimento. Resultado é uma visão gerencial de caixa: recebimentos líquidos menos despesas registradas, não lucro contábil.</p></div>`;
    })();
  const html = cab("", "Financeiro", esc(`${dataBR(i)} a ${dataBR(f)}`)) +
    `<section class="panel finance-controls"><div class="period-chips">${periodos.map(([k, n]) => `<a class="chip${periodoEscolhido === k ? " active" : ""}" href="#/financeiro?p=${k}&aba=${aba}">${n}</a>`).join("")}</div>
      <form class="finance-date-range" id="f-periodo"><label>De<input type="date" id="finance-de" name="de" value="${esc(i)}" required></label><label>Até<input type="date" id="finance-ate" name="ate" value="${esc(f)}" required></label><button class="button button-light" type="submit">Aplicar período</button></form>
      <div class="finance-group period-chips"><span class="muted">Agrupar:</span><a class="chip${grupo === "dia" ? " active" : ""}" href="${linkGrupo("dia")}">Diário</a><a class="chip${grupo === "semana" ? " active" : ""}" href="${linkGrupo("semana")}">Semanal</a><a class="chip${grupo === "mes" ? " active" : ""}" href="${linkGrupo("mes")}">Mensal</a></div>
    </section>
    <nav class="tabs">${[["resumo", "Análise"], ["recebimentos", "Recebimentos"], ["pendencias", `A receber (${pend.length})`]].map(([k, n]) => `<a class="${aba === k ? "active" : ""}" href="${linkAba(k)}"${aba === k ? ' aria-current="page"' : ""}>${n}</a>`).join("")}</nav>` + corpo;
  return { html, depois: (el, rec) => {
    const form = el.querySelector("#f-periodo");
    if (form) form.onsubmit = (ev) => {
      ev.preventDefault();
      const de = form.elements.de.value, ate = form.elements.ate.value;
      if (!dataValida(de) || !dataValida(ate) || de > ate) { toast("Informe um intervalo válido: a data inicial deve ser anterior ou igual à final.", "erro"); return; }
      location.hash = "#/financeiro?p=personalizado&de=" + encodeURIComponent(de) + "&ate=" + encodeURIComponent(ate) + "&aba=" + aba + "&g=" + grupo;
    };
    el.querySelectorAll("[data-saldo]").forEach((b) => (b.onclick = async () => { try { await Fin.receberSaldo(+b.dataset.saldo); toast("Saldo recebido."); rec(); } catch (e) { toast(e.message, "erro"); } }));
  } };
});
rota(/^despesas$/, async (_, q) => {
  const P = lerParametros(q, { editar: PARAM.id(), cat: PARAM.enumerado(Fin.CATEGORIAS_DESP, "") }), all = await Fin.listarDespesas({ categoria: P.cat }); // 11.4: validados
  const d = P.editar ? all.find((x) => x.id === P.editar) || null : null, ed = d ? d.id : 0; // o id só vale se a despesa existir
  const v = d || { data: hojeISO(), categoria: "Outras despesas", forma_pagamento: "Pix" }, vLida = d ? versaoDoRegistro("despesas", d) : null; // 11.5 (B1)
  const html = cab("Financeiro", "Despesas", `Total listado: ${moeda(all.reduce((s, x) => s + x.valor_centavos, 0))}`) + `<form class="panel form-panel" id="f-desp"><h2 class="form-section-title">${d ? "Editar despesa" : "Nova despesa"}</h2><div class="form-grid"><label class="field">Descrição<input name="descricao" required maxlength="120" value="${esc(v.descricao)}"></label><label class="field">Valor (R$)<input name="valor" required inputmode="decimal" value="${v.valor_centavos ? (v.valor_centavos / 100).toFixed(2).replace(".", ",") : ""}"></label>${d ? avisoDataGravada(d.data) : ""}<label class="field">Data<input type="date" name="data" required value="${esc(v.data)}" ${limitesData("operacao", d ? d.data : null)}></label><label class="field">Categoria<select name="categoria">${opts(Fin.CATEGORIAS_DESP, v.categoria)}</select></label><label class="field">Forma<select name="forma">${opts(Fin.FORMAS_DESP, v.forma_pagamento)}</select></label></div><div class="form-actions"><button class="button" type="submit">Salvar despesa</button>${d ? `<a class="button button-light" href="#/despesas">Sair sem salvar</a>` : ""}</div></form>
  <section class="panel">${all.length ? `<div class="table-wrap"><table class="responsive-table"><thead><tr><th class="col-compacta">Data</th><th>Descrição</th><th>Categoria</th><th class="col-valor">Valor</th><th class="col-acoes"></th></tr></thead><tbody>${all.map((x) => `<tr><td class="col-compacta" data-label="Data">${esc(dataBR(x.data))}</td><td data-label="Descrição">${esc(x.descricao)}</td><td data-label="Categoria">${esc(x.categoria)}</td><td class="num col-valor" data-label="Valor">${moeda(x.valor_centavos)}</td><td class="row-actions col-acoes"><a class="text-link" href="#/despesas?editar=${x.id}">Editar</a><button class="text-link text-link-danger" data-del="${x.id}">Excluir</button></td></tr>`).join("")}</tbody></table></div>` : vazio("Nenhuma despesa registrada")}</section>`;
  return { html, depois: (el, rec) => { ligarForm("#f-desp", async (f) => { const val = parseMoeda(f.valor); if (Number.isNaN(val)) throw new Error("Valor inválido."); await Fin.salvarDespesa({ id: ed || undefined, descricao: f.descricao, valor_centavos: val, data: f.data, categoria: f.categoria, forma_pagamento: f.forma }, { versaoLida: vLida }); toast("Despesa salva."); if (ed) location.hash = "#/despesas"; else rec(); }, el);
    el.querySelectorAll("[data-del]").forEach((b) => (b.onclick = async () => { const x = all.find((y) => y.id === +b.dataset.del); if (await confirmar(x ? `A despesa "${x.descricao}" de ${reais(x.valor_centavos)} (${dataBR(x.data)}) será excluída. Esta ação não pode ser desfeita.` : "Esta despesa será excluída. Esta ação não pode ser desfeita.", { titulo: "Excluir despesa?", ok: "Excluir despesa", perigo: true })) { await Fin.excluirDespesa(+b.dataset.del); toast("Despesa excluída."); rec(); } })); } };
});
// ============================ DADOS / PRIVACIDADE / CONFIG / USUÁRIOS / AUDITORIA / INSTALAR ============================
// 11.3.1: aviso de tamanho do backup — só informa (não bloqueia a exportação). A restauração aceita até 30 MB.
const alertaTamanho = (bytes) => { const t = avaliarTamanho(bytes); return t.mensagem ? `<div class="alert ${t.nivel === "aviso" ? "aviso" : "erro"}" data-tamanho-backup="${t.nivel}"><div>${esc(t.mensagem)}</div></div>` : ""; };
const avisarTamanho = (bytes) => { const t = avaliarTamanho(bytes); if (t.mensagem) toast(t.mensagem, t.nivel === "aviso" ? "aviso" : "erro"); return t; };
/** 11.3.1: erro de uma operação de dados — nunca escondido: aviso na tela e registro no console. */
const falhou = (oque, err) => { console.error(err); toast(`${oque}: ${(err && err.message) || err}`, "erro"); };
/** 11.3.2: antes de ler outro arquivo ou cópia, a prévia anterior sai da tela — nenhuma prévia antiga fica confirmável. */
export function limparPrevia(el, status = "") { const p = el.querySelector("#previa"); if (p) p.innerHTML = status ? `<p class="muted" role="status">${esc(status)}</p>` : ""; }
/** 11.3.2: erro escrito na própria prévia (as telas sem login não têm a área de avisos). */
export function erroNaPrevia(el, oque, err) { console.error(err); const p = el.querySelector("#previa"); if (p) p.innerHTML = `<div class="alert erro" role="alert" data-restauracao="erro-leitura"><div>${esc(`${oque}: ${(err && err.message) || err}`)}</div></div>`; }
/** 11.3.2: "a última escolha sempre vence". Cada nova leitura de arquivo ou cópia invalida as anteriores; uma leitura antiga
 *  não desenha, não apaga a prévia atual, não mexe no formulário nem mostra erro — só registra no console. */
let pedidoPrevia = 0;
export function novaLeitura(el, status) { limparPrevia(el, status); const meu = ++pedidoPrevia; return () => meu === pedidoPrevia; }
export const leituraDescartada = (err) => console.warn("Leitura substituída por uma escolha mais recente: resultado descartado.", err ?? "");
/** 11.3.2: texto de uma cópia local; erro claro se ela não existe mais (ex.: apagada pela retenção com a lista aberta). */
const textoDaCopia = async (id) => { const t = await Bkp.snapshotTexto(id); if (typeof t !== "string") throw new Error("essa cópia não existe mais neste aparelho (pode ter sido substituída por uma mais nova). Atualize a tela."); return t; };
// 11.4: aviso FIXO de integridade em Dados. Faz parte da tela (não é aviso temporário): continua visível quando a tela é
// redesenhada, até a conferência seguinte mostrar dados consistentes.
function avisoIntegridade(snaps) {
  const st = Bkp.integridadeConhecida(); if (!st || st.consistente) return "";
  const ult = snaps.find((s) => !s.inconsistente), partes = [st.datas ? plural(st.datas, "registro com data inválida", "registros com data inválida") : "", st.outros ? plural(st.outros, "outro problema", "outros problemas") : ""].filter(Boolean).join(" e ");
  return `<div class="alert erro" role="alert" data-integridade="inconsistente"><div><strong>Os dados deste aparelho têm inconsistências</strong>${partes ? ` (${esc(partes)})` : ""} · conferido em ${esc(st.quando)}. Backups gerados agora saem marcados como <strong>INCONSISTENTE</strong> e não podem ser restaurados como um backup normal.${pode("dados.gerir") ? ` <a class="text-link" href="#/integridade">Revisar registros</a>` : ""}<br>${ult ? `Última cópia restaurável neste aparelho: <strong>${esc(ult.criado_em)}</strong> (${esc(rotuloCopia(ult))}); ela é mantida enquanto os dados estiverem inconsistentes.` : "Não há cópia restaurável neste aparelho."}</div></div>`;
}
rota(/^dados$/, async () => {
  const d = await Bkp.diagnostico();
  const html = cab("Sistema", "Dados e backup", "Nada é enviado para a internet. Você decide quando exportar, importar ou transferir.") + avisoIntegridade(d.snapshots) +
  `<div class="detail-grid"><section class="panel panel-pad"><h2>Exportar backup</h2><p class="muted">Gera um arquivo único (.salaobackup) com clientes, agenda, atendimentos, serviços, pagamentos, despesas, configurações, usuários e histórico.</p><dl class="facts"><div><dt>Hoje neste aparelho</dt><dd>${plural(d.cont.clientes, "cliente", "clientes")} · ${plural(d.cont.atendimentos, "atendimento", "atendimentos")} · ${plural(d.cont.despesas, "despesa", "despesas")}</dd></div><div><dt>Último backup baixado</dt><dd>${d.ultimoDownload || "nunca"}</dd></div></dl>${alertaTamanho(tamanhoCopia(d.snapshots[0]))}<button class="button" id="exportar">Exportar backup</button><p class="foot-note muted">O arquivo contém dados pessoais das clientes e hashes de senha dos usuários. Guarde em local seguro.</p></section>
  <section class="panel panel-pad"><h2>Importar dados</h2><p class="muted">Aceita .salaobackup / .json gerados por este aplicativo e .csv (lista de clientes). Você verá uma prévia e precisará confirmar. A compatibilidade com backups da versão 9.x (servidor) não foi verificada.</p><label class="field">Arquivo<input type="file" id="arq" accept=".salaobackup,.json,.csv,application/json,text/csv"></label><button class="button button-light" id="analisar">Verificar arquivo</button></section></div><div id="previa"></div>
  <section class="panel panel-pad"><h2>Transferir entre celular e PC</h2><ol class="plain-list"><li>No aparelho de origem: <strong>Exportar backup</strong>.</li><li>Envie o arquivo (e-mail para você mesmo, cabo, pen drive, mensageiro).</li><li>No outro: <strong>Dados e backup ${ic("right", 16)} Importar</strong> e confirme.</li></ol></section>
  <section class="panel panel-pad"><h2>Cópias automáticas neste aparelho</h2>${d.snapshots.length ? `<ul class="mini-list">${d.snapshots.map((s) => `<li><div>${esc(rotuloCopia(s))}<small>${esc(s.criado_em)} · ${(tamanhoCopia(s) / 1024).toFixed(0)} KB</small></div><span><button class="text-link" data-snap="${s.id}">Baixar</button> <button class="text-link" data-rest="${s.id}">Restaurar</button></span></li>`).join("")}</ul>` : '<p class="muted">Nenhuma cópia ainda. Elas são criadas ao entrar (uma por dia) e antes de importar.</p>'}${d.snapshots.some((s) => s.motivo === "pre_importacao") ? `<p><a class="button button-light" href="#/desfazer">Desfazer a última restauração</a></p>` : ""}<p class="foot-note muted">Estas cópias ficam no mesmo armazenamento do navegador: se você limpar os dados do site, elas também somem. Baixe o backup para um lugar seguro.</p></section>`;
  return { html, depois: (el, rec) => {
    el.querySelector("#exportar").onclick = async (ev) => { const bt = ev.currentTarget; bt.disabled = true; let r;
      try { r = await Bkp.baixar(); } catch (err) { falhou("Não foi possível gerar o backup (nenhum dado foi alterado)", err); bt.disabled = false; return; }
      toast(r.consistente ? "Backup gerado. Guarde o arquivo em local seguro." : "Backup gerado com ATENÇÃO: " + AVISO_INCONSISTENTE, r.consistente ? undefined : "erro");
      await rec(); avisarTamanho(r.bytes); }; // o aviso de tamanho vem depois de redesenhar a tela (redesenhar limpa os avisos)
    el.querySelectorAll("[data-snap]").forEach((b) => (b.onclick = async () => {
      try { const t = await Bkp.snapshotTexto(+b.dataset.snap); if (typeof t !== "string") throw new Error("essa cópia não existe mais neste aparelho (pode ter sido substituída por uma mais nova). Atualize a tela.");
        const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([t])); a.download = Bkp.nomeArquivo(); a.click(); }
      catch (err) { falhou("Não foi possível baixar a cópia", err); } }));
    el.querySelectorAll("[data-rest]").forEach((b) => (b.onclick = async () => { const vigente = novaLeitura(el, "Abrindo a cópia…");
      try { const rel = await Bkp.validar(await textoDaCopia(+b.dataset.rest)); if (!vigente()) return leituraDescartada();
        await mostrarPrevia(el, rel, "cópia deste aparelho", { vigente }); }
      catch (err) { if (!vigente()) return leituraDescartada(err); limparPrevia(el); falhou("Não foi possível abrir a cópia para restaurar (nada foi alterado)", err); } }));
    el.querySelector("#analisar").onclick = async () => { const f = el.querySelector("#arq").files[0]; if (!f) return toast("Escolha um arquivo.", "erro");
      const vigente = novaLeitura(el, "Verificando o arquivo…");
      try {
      if (/\.csv$/i.test(f.name)) { const r = await Bkp.analisarCSV(await f.text()); if (!vigente()) return leituraDescartada(); el.querySelector("#previa").innerHTML = r.erro ? `<div class="alert erro">${esc(r.erro)}</div>` : `<section class="panel panel-pad"><h2>Prévia — clientes (CSV)</h2><div class="kpi-grid kpi-grid-sm"><div class="kpi"><span class="stat-label">Encontrados</span><strong>${r.linhas}</strong></div><div class="kpi kpi-accent"><span class="stat-label">Válidos</span><strong>${r.validos.length}</strong></div><div class="kpi kpi-warn"><span class="stat-label">Duplicados</span><strong>${r.duplicados.length}</strong></div><div class="kpi"><span class="stat-label">Inválidos</span><strong>${r.invalidos.length}</strong></div></div>${r.invalidos.length + r.duplicados.length ? `<details open class="legend"><summary>Não serão importados</summary><ul class="plain-list">${[...r.invalidos, ...r.duplicados].map((i) => `<li>Linha ${i.linha} — ${esc(i.nome || "(sem nome)")}: ${i.motivo}</li>`).join("")}</ul></details>` : ""}${r.validos.length ? `<button class="button" id="ok-csv">Importar ${plural(r.validos.length, "cliente", "clientes")}</button>` : ""}</section>`;
        const ok = el.querySelector("#ok-csv"); if (ok) ok.onclick = async () => { ok.disabled = true;
          try { const { importadas, ignoradas } = await Bkp.importarClientes(r.validos); toast(`${plural(importadas, "importada", "importadas")}, ${plural(ignoradas.length, "ignorada", "ignoradas")}.`); // 11.5 (B3)
            if (ignoradas.length) toast("Ignoradas: " + ignoradas.slice(0, 5).map((x) => `linha ${x.linha} (${x.nome}): ${x.motivo}`).join("; ") + (ignoradas.length > 5 ? `; e mais ${ignoradas.length - 5}.` : "."), "aviso");
            location.hash = "#/clientes"; }
          catch (err) { falhou("A importação falhou e nenhuma cliente foi importada", err); ok.disabled = false; } }; return; }
      const rel = await Rst.analisarArquivo(f); if (!vigente()) return leituraDescartada();
      await mostrarPrevia(el, rel, f.name, { vigente });
      } catch (err) { if (!vigente()) return leituraDescartada(err); limparPrevia(el); el.querySelector("#arq").value = ""; falhou("Não foi possível verificar o arquivo (nada foi alterado)", err); } };
  } };
});
// ---------- restauração segura (11.3) ----------
const ROTULOS_COPIA = { automatico: "Cópia automática diária", pre_importacao: "Cópia antes da restauração", pre_atualizacao: "Cópia antes de atualizar", pre_migracao: "Cópia antes de atualizar a estrutura dos dados", pre_retorno_versao: "Cópia antes de voltar de versão" };
export const rotuloCopia = (c) => (ROTULOS_COPIA[c.motivo] || c.motivo) + (c.inconsistente ? " · estado inconsistente (apenas recuperação/análise)" : "");
/** Prévia + confirmação. publico = sem login (aparelho sem nenhum usuário): não mostra dados atuais nem oferece download.
 *  vigente (11.3.2) = esta leitura ainda é a escolha mais recente; se não for, nada é desenhado. */
export async function mostrarPrevia(el, rel, nome, { publico = false, vigente = () => true } = {}) {
  const box = el.querySelector("#previa");
  const erros = !rel.ok ? rel.erros : publico && !rel.temUsuarios ? [Rst.MENSAGENS.SEM_ACESSO_RESULTANTE] : null; // sem usuários, a restauração seria recusada
  if (erros) { if (!vigente()) return; box.innerHTML = `<div class="alert erro" data-restauracao="bloqueada"><div><strong>Restauração bloqueada — nada foi alterado.</strong><ul class="plain-list">${erros.map((e) => `<li>${esc(e)}</li>`).join("")}</ul></div></div>`; return; }
  const cmp = publico ? { atual: {} } : await Bkp.comparar(rel), inconsistente = publico ? false : (await Rst.estadoAtualConsistente()) === false;
  const cfgAparelho = await Rst.configuracoesIgnoradasPeloAparelho(rel.doc); // 11.5.1: expediente × configurações deste aparelho
  if (cfgAparelho.length) rel = { ...rel, avisos: [...rel.avisos, `Horários de expediente do backup incompatíveis com os deste aparelho serão ignorados (fica o expediente atual): ${cfgAparelho.join(", ")}.`] };
  if (!vigente()) return; // 11.3.2: uma escolha mais recente assumiu a prévia enquanto esta era conferida
  box.innerHTML = `<section class="panel panel-pad" data-restauracao="previa"><h2>Prévia da restauração — ${esc(nome)}</h2><dl class="facts"><div><dt>Gerado em</dt><dd>${esc(dataHoraBackup(rel.criado_em, rel.origem))}</dd></div><div><dt>Origem / versão</dt><dd>${esc(rel.origem)} · ${esc(rel.versao_app || "não informada")}</dd></div>${Object.entries(rel.contagens).map(([t, n]) => `<div><dt>${t.replace("_", " ")}</dt><dd>${n} no arquivo${cmp.atual[t] != null ? ` · ${cmp.atual[t]} agora` : ""}</dd></div>`).join("")}</dl>${rel.avisos.map((a) => `<div class="alert aviso">${esc(a)}</div>`).join("")}
  <div class="alert erro"><div><strong>A restauração substituirá os dados deste aparelho</strong> (clientes, agenda, atendimentos, pagamentos, despesas, serviços, configurações e histórico)${rel.temUsuarios ? " <strong>e também os usuários</strong>: depois dela, entre com um usuário do backup." : ". Os usuários deste aparelho serão mantidos."}</div></div>
  <p class="muted">Antes de gravar, uma cópia do estado atual é guardada neste aparelho. Se algo falhar, nada é alterado; depois, se precisar, use “Desfazer a última restauração”.</p>
  ${inconsistente ? `<div class="alert aviso" data-restauracao="estado-inconsistente">O estado atual deste aparelho tem inconsistências. A cópia de antes da restauração vai guardá-lo exatamente como está.</div>` : ""}
  ${publico ? "" : `<div class="alert aviso"><div><strong>Recomendado:</strong> baixe uma cópia do estado atual antes de continuar. <button class="text-link" type="button" id="copia-emergencia">Baixar cópia do estado atual</button> <span id="copia-emergencia-res"></span></div></div>`}
  <form class="restore-form" id="f-imp">${rel.temUsuarios ? `<p><strong>Confirme o acesso:</strong> informe um administrador <em>do backup</em>. A senha é conferida no próprio arquivo, antes de qualquer alteração.</p><label class="field">Usuário administrador do backup<input name="prova_usuario" autocomplete="off" autocapitalize="none" required></label><label class="field">Senha desse administrador<input type="password" name="prova_senha" autocomplete="off" required></label>` : ""}<label class="field">Digite SUBSTITUIR para confirmar<input name="c" autocomplete="off" required></label><button class="button" type="submit">Restaurar backup</button></form><div id="restaurar-msg"></div></section>`;
  const ce = box.querySelector("#copia-emergencia");
  if (ce) ce.onclick = async () => { ce.disabled = true; try { const r = await Rst.exportarCopiaEmergencia(); box.querySelector("#copia-emergencia-res").textContent = r.consistente ? "Cópia baixada." : "Cópia baixada — " + AVISO_INCONSISTENTE; } catch (err) { toast(err.message, "erro"); } finally { ce.disabled = false; } };
  box.querySelector("#f-imp").onsubmit = async (e) => { e.preventDefault(); const f = e.target, bt = f.querySelector('button[type="submit"]');
    if (f.c.value.trim().toUpperCase() !== "SUBSTITUIR") return toast("Digite SUBSTITUIR para confirmar.", "erro");
    bt.disabled = true; bt.textContent = "Restaurando…";
    try { const r = await Rst.restaurar(rel, { prova: rel.temUsuarios ? { usuario: f.prova_usuario.value, senha: f.prova_senha.value } : null });
      toast(`Restaurado: ${plural(r.contagens.clientes ?? 0, "cliente", "clientes")}, ${plural(r.contagens.atendimentos ?? 0, "atendimento", "atendimentos")}.${r.usuariosSubstituidos ? " Entre com um usuário do backup." : ""}`);
      location.hash = r.usuariosSubstituidos || publico ? "#/" : "#/hoje"; setTimeout(() => location.reload(), 900); }
    catch (err) { box.querySelector("#restaurar-msg").innerHTML = `<div class="alert erro" data-restauracao="erro">${esc(err.message)}</div>`; bt.disabled = false; bt.textContent = "Restaurar backup"; } };
}
/** Desfazer a última restauração. Sem login, só enquanto os dados continuam como a restauração os deixou; com ou sem login,
 *  nunca para um estado sem administrador que consiga entrar. A decisão é a mesma do núcleo (Rst.avaliarDesfazer).
 *  Não mostra nem baixa dados: apenas a data da cópia. */
export async function painelDesfazer(alvo) {
  const c = await Rst.ultimaCopiaPreRestauracao();
  if (!c) { alvo.innerHTML = `<p class="muted" data-desfazer="sem-copia">${esc(Rst.MENSAGENS.SEM_COPIA)}</p>`; return; }
  const av = await Rst.avaliarDesfazer();
  if (!av.ok) { const tipo = { DESFAZER_BLOQUEADO: "bloqueado", DESFAZER_SEM_ADMIN: "sem-admin" }[av.codigo]; alvo.innerHTML = `<div class="alert ${tipo ? "aviso" : "erro"}" data-desfazer="${tipo || "erro"}">${esc(av.mensagem)}</div>`; return; }
  alvo.innerHTML = `<p>Volta os dados deste aparelho ao estado em que estavam <strong>antes da última restauração</strong> (cópia de ${esc(c.criado_em)}).</p>${c.inconsistente ? `<div class="alert aviso">Aquele estado tinha inconsistências e será recuperado exatamente como estava.</div>` : ""}<div class="alert erro">Os dados e os usuários atuais serão substituídos. Antes, uma cópia deles é guardada: esta operação também pode ser desfeita.</div><form class="restore-form" id="f-desfazer"><label class="field">Digite DESFAZER para confirmar<input name="c" autocomplete="off" required></label><button class="button" type="submit">Desfazer a última restauração</button></form><div id="desfazer-msg"></div>`;
  alvo.querySelector("#f-desfazer").onsubmit = async (e) => { e.preventDefault(); const bt = e.target.querySelector('button[type="submit"]');
    if (e.target.c.value.trim().toUpperCase() !== "DESFAZER") return toast("Digite DESFAZER para confirmar.", "erro");
    bt.disabled = true;
    try { await Rst.desfazerUltimaRestauracao(); toast("Restauração desfeita. Entre com um usuário do estado recuperado."); location.hash = "#/"; setTimeout(() => location.reload(), 900); }
    catch (err) { alvo.querySelector("#desfazer-msg").innerHTML = `<div class="alert erro" data-desfazer="erro">${esc(err.message)}</div>`; bt.disabled = false; } };
}
rota(/^desfazer$/, async () => ({ html: cab("Dados e backup", "Desfazer a última restauração", "Devolve o estado anterior à última restauração feita neste aparelho.", `<a class="button button-light" href="#/dados">${ic("left", 16)} Dados e backup</a>`) + `<section class="panel panel-pad" id="desfazer"></section>`,
  depois: (el) => painelDesfazer(el.querySelector("#desfazer")) }));
rota(/^privacidade$/, async () => {
  const d = await Bkp.diagnostico(), mb = (n) => (n == null ? "indisponível" : n > 1048576 ? (n / 1048576).toFixed(1) + " MB" : (n / 1024).toFixed(0) + " KB");
  const html = cab("Sistema", "Privacidade", "<strong>Seus dados são armazenados neste dispositivo.</strong> Nada é enviado para servidores.") + `<section class="panel panel-pad"><dl class="facts"><div><dt>Tamanho aproximado do banco</dt><dd>${mb(d.uso)}${d.quota ? ` de ${mb(d.quota)} disponíveis` : ""}</dd></div><div><dt>Clientes</dt><dd>${d.cont.clientes}</dd></div><div><dt>Atendimentos</dt><dd>${d.cont.atendimentos}</dd></div><div><dt>Último backup baixado</dt><dd>${d.ultimoDownload || "nunca"}</dd></div><div><dt>Última cópia automática</dt><dd>${d.ultimoSnapshot || "nenhuma"}</dd></div><div><dt>Armazenamento protegido contra limpeza automática</dt><dd>${d.persistente == null ? "não informado" : d.persistente ? "sim" : "não (o navegador pode limpar se faltar espaço)"}</dd></div></dl><button class="button button-light" id="pedir-persist">Pedir armazenamento persistente</button></section>
  <section class="panel panel-pad"><h2>O que isto significa</h2><ul class="plain-list"><li>Se você limpar os “dados do site” ou o cache do navegador, ou desinstalar o app, <strong>os dados deste aparelho podem ser apagados</strong>. O backup é a forma de recuperar.</li><li>Em modo privado/anônimo os dados não persistem.</li><li>No iPhone/iPad, o Safari pode apagar dados de sites não usados por ~7 dias; instalar na Tela de Início reduz esse risco.</li></ul></section>`;
  return { html, depois: (el) => (el.querySelector("#pedir-persist").onclick = async () => { const ok = navigator.storage?.persist ? await navigator.storage.persist() : false; toast(ok ? "Armazenamento persistente concedido." : "O navegador não concedeu. Continue fazendo backups.", ok ? "sucesso" : "aviso"); }) };
});
rota(/^config$/, async () => {
  const c = await config();
  const html = cab("Sistema", "Configurações", "Personalize a experiência e ajuste o funcionamento do seu salão.") + `
  <div class="settings-page">
    <form class="settings-form" id="f-cfg">
      <section class="panel panel-pad settings-card" data-settings-section="appearance" aria-labelledby="settings-appearance-title">
        <div class="settings-card-heading">
          <span class="ico-tile tom-rose settings-card-icon">${ic("settings", 20)}</span>
          <div><h2 id="settings-appearance-title">Aparência e personalização</h2><p>Deixe o aplicativo com a identidade do seu salão.</p></div>
        </div>
        <div class="settings-grid">
          <label class="field settings-span-full">Nome do salão
            <input name="nome_sistema" required maxlength="40" value="${esc(c.nome_sistema)}" autocomplete="organization">
          </label>
          <div class="settings-color-grid settings-span-full">
            <label class="field settings-color-field">Cor principal
              <span class="settings-color-control">
                <input type="color" name="cor_principal" data-color-input value="${esc(c.cor_principal)}" aria-label="Escolher cor principal">
                <output data-color-value="cor_principal">${esc(c.cor_principal.toUpperCase())}</output>
              </span>
            </label>
            <label class="field settings-color-field">Cor de fundo
              <span class="settings-color-control">
                <input type="color" name="cor_fundo" data-color-input value="${esc(c.cor_fundo)}" aria-label="Escolher cor de fundo">
                <output data-color-value="cor_fundo">${esc(c.cor_fundo.toUpperCase())}</output>
              </span>
            </label>
          </div>
          <div class="settings-preview settings-span-full" data-previa-cor>
            <p class="settings-preview-title" id="previa-cor-titulo">Prévia da cor principal</p>
            <div class="settings-preview-box" role="group" aria-labelledby="previa-cor-titulo" aria-describedby="previa-cor-medidas">
              <span class="settings-preview-button" aria-hidden="true">${ic("plus", 16)} Agendar</span>
              <span class="settings-preview-nav" aria-hidden="true">${ic("sun", 18)} Hoje</span>
            </div>
            <p class="settings-preview-medidas" id="previa-cor-medidas" data-previa-medidas></p>
            <p class="settings-preview-aviso" role="status" aria-live="polite" data-previa-aviso></p>
          </div>
          <fieldset class="settings-theme-fieldset settings-span-full">
            <legend class="field">Tema do aplicativo</legend>
            <div class="settings-theme-options">
              <label class="settings-theme-option">
                <input type="radio" name="tema" value="claro" ${c.tema === "claro" ? "checked" : ""}>
                <span class="settings-theme-option-copy">
                  <span class="settings-theme-icon settings-theme-icon-light">${ic("sun", 20)}</span>
                  <span><strong>Claro</strong><small>Visual leve para ambientes iluminados.</small></span>
                </span>
              </label>
              <label class="settings-theme-option">
                <input type="radio" name="tema" value="escuro" ${c.tema === "escuro" ? "checked" : ""}>
                <span class="settings-theme-option-copy">
                  <span class="settings-theme-icon settings-theme-icon-dark">${ic("eye", 20)}</span>
                  <span><strong>Escuro</strong><small>Conforto visual em ambientes com pouca luz.</small></span>
                </span>
              </label>
            </div>
          </fieldset>
        </div>
      </section>

      <section class="panel panel-pad settings-card" data-settings-section="agenda" aria-labelledby="settings-agenda-title">
        <div class="settings-card-heading">
          <span class="ico-tile tom-sand settings-card-icon">${ic("calendar", 20)}</span>
          <div><h2 id="settings-agenda-title">Agenda e funcionamento</h2><p>Defina o intervalo de atendimento do salão.</p></div>
        </div>
        <div class="settings-grid settings-grid-two">
          <label class="field">Expediente — início
            <input type="time" name="agenda_inicio" required value="${esc(c.agenda_inicio)}">
          </label>
          <label class="field">Expediente — fim
            <input type="time" name="agenda_fim" required value="${esc(c.agenda_fim)}">
          </label>
        </div>
        <p class="settings-hint">${ic("clock", 16)} O horário configurado será usado como referência para a disponibilidade da agenda.</p>
      </section>

      <section class="panel panel-pad settings-card" data-settings-section="security" aria-labelledby="settings-security-title">
        <div class="settings-card-heading">
          <span class="ico-tile tom-blush settings-card-icon">${ic("shield", 20)}</span>
          <div><h2 id="settings-security-title">Segurança e acesso</h2><p>Controle o acesso ao aplicativo neste dispositivo.</p></div>
        </div>
        <div class="settings-grid settings-grid-security">
          <label class="field">Bloquear após (minutos sem uso)
            <input type="number" name="bloqueio_minutos" min="0" max="720" step="1" required value="${esc(c.bloqueio_minutos)}">
            <small class="settings-field-help">Use 0 para desativar o bloqueio automático.</small>
          </label>
          <div class="settings-access-card">
            <span class="settings-access-icon">${ic("users", 20)}</span>
            <span><strong>Usuários e permissões</strong><small>Gerencie quem pode acessar cada área.</small></span>
            <a class="button button-light button-small" href="#/usuarios">Gerenciar</a>
          </div>
        </div>
      </section>

      <section class="panel panel-pad settings-card" data-settings-section="backups" aria-labelledby="settings-backup-title">
        <div class="settings-card-heading">
          <span class="ico-tile tom-wine settings-card-icon">${ic("database", 20)}</span>
          <div><h2 id="settings-backup-title">Dados e backups</h2><p>Defina como o aplicativo protege as informações do salão.</p></div>
        </div>
        <div class="settings-toggle-list">
          <label class="settings-toggle-row">
            <span class="settings-toggle-copy"><strong>Backup automático diário</strong><small>Cria uma cópia local dos dados neste aparelho.</small></span>
            <input type="checkbox" name="backup_automatico" ${c.backup_automatico === "1" ? "checked" : ""}>
          </label>
          <label class="settings-toggle-row">
            <span class="settings-toggle-copy"><strong>Backup antes de atualizar</strong><small>Cria e valida uma cópia antes de instalar uma nova versão.</small></span>
            <input type="checkbox" name="backup_antes_atualizar" ${c.backup_antes_atualizar === "1" ? "checked" : ""}>
          </label>
        </div>
        <p class="settings-hint">${ic("info", 16)} O backup antes de atualizar é recomendado. Ao desativá-lo, o aplicativo pedirá confirmação antes de seguir sem uma cópia automática.</p>
      </section>

      <div class="settings-actions">
        <div><strong>Pronto para salvar?</strong><small>As alterações serão validadas e registradas na auditoria em conjunto.</small></div>
        <button class="button settings-save-button" type="submit">${ic("check", 18)} Salvar configurações</button>
      </div>
    </form>

    <section class="panel panel-pad settings-card settings-system-card" data-settings-section="system" aria-labelledby="settings-system-title">
      <div class="settings-card-heading">
        <span class="ico-tile tom-sand settings-card-icon">${ic("info", 20)}</span>
        <div><h2 id="settings-system-title">Sistema</h2><p>Informações e ferramentas de suporte.</p></div>
      </div>
      <div class="settings-system-meta"><strong>Salão.gestão ${esc(INFO.versao)}</strong><span>Versão de ${dataBR(INFO.data)}</span></div>
      <div class="settings-system-links">
        <a class="button button-light" href="#/manutencao">${ic("wrench", 18)} Manutenção</a>
        <a class="button button-light" href="#/diagnostico" id="cfg-diag">${ic("chart", 18)} Diagnóstico</a>
        <a class="button button-light" href="#/sobre">${ic("info", 18)} Sobre</a>
      </div>
    </section>
  </div>`;
  return { html, depois: (el) => {
    const form = el.querySelector("#f-cfg");
    form.querySelectorAll("[data-color-input]").forEach((input) => {
      const output = form.querySelector(`[data-color-value="${input.name}"]`);
      const atualizar = () => { if (output) output.value = input.value.toUpperCase(); };
      input.addEventListener("input", atualizar);
      input.addEventListener("change", atualizar);
      atualizar();
    });
    // 11.10.7 (B6): prévia do botão e do item de menu com a cor e o tema escolhidos, e aviso de ajuste automático.
    const previa = () => pintarPreviaCor(form);
    form.querySelectorAll('[name="cor_principal"], [name="cor_fundo"], [name="tema"]').forEach((i) => { i.addEventListener("input", previa); i.addEventListener("change", previa); });
    previa();
    return ligarForm("#f-cfg", async (d) => {
      const novos = {
        nome_sistema: d.nome_sistema,
        cor_principal: d.cor_principal,
        cor_fundo: d.cor_fundo,
        tema: d.tema,
        agenda_inicio: d.agenda_inicio,
        agenda_fim: d.agenda_fim,
        bloqueio_minutos: d.bloqueio_minutos,
        backup_automatico: d.backup_automatico ? "1" : "0",
        backup_antes_atualizar: d.backup_antes_atualizar ? "1" : "0"
      };
      await definirConfiguracoes(novos);
      toast("Configurações salvas em conjunto.");
      location.reload();
    }, el);
  } };
});
/** 11.10.7 (B6): razão de contraste para leitura, truncada (4,496 aparece como 4,49, nunca como 4,50). */
const razaoBR = (r) => (Math.floor(r * 100) / 100).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ":1";
/** 11.10.7 (B6): pinta a prévia de Configurações (as cores vêm de js/ui/cores.js, as mesmas que shell.js aplica no app)
 *  e escreve o aviso quando há ajuste automático. Nada é gravado aqui: o formulário grava só a cor escolhida. */
export function pintarPreviaCor(form) {
  const cor = form.querySelector('[name="cor_principal"]').value, fundo = form.querySelector('[name="cor_fundo"]')?.value;
  const tema = form.querySelector('[name="tema"]:checked')?.value === "escuro" ? "escuro" : "claro";
  const d = derivarCores(cor, tema, fundo), p = d.previa, caixa = form.querySelector(".settings-preview-box");
  if (!caixa) return d;
  const vars = { "--pv-superficie": p.superficie, "--pv-texto": p.texto, "--pv-borda": p.borda, "--pv-botao": p.botao, "--pv-botao-texto": p.botaoTexto,
    "--pv-menu": p.menu, "--pv-menu-texto": p.menuTexto, "--pv-menu-borda": p.menuBorda, "--pv-foco": p.foco };
  for (const [k, v] of Object.entries(vars)) caixa.style.setProperty(k, v);
  caixa.dataset.tema = tema;
  form.querySelector("[data-previa-medidas]").textContent = `Tema ${tema}: texto do botão ${razaoBR(d.razoes.texto)}; texto do item ativo ${razaoBR(tema === "escuro" ? d.razoes.textoAtivo : d.razoes.texto)}; indicador e foco ${razaoBR(d.razoes.indicador)} (mínimos: 4,5:1 e 3:1).`;
  const partes = [];
  if (d.ajustes.texto || (tema === "escuro" && d.ajustes.textoAtivo)) partes.push(d.ajustes.texto ? "o texto sobre a cor aparece escuro" : "o texto do item ativo do menu aparece escuro");
  if (d.ajustes.indicador) partes.push(`indicadores ativos e o contorno de foco usam um tom mais ${tema === "escuro" ? "claro" : "escuro"} da cor`);
  if (d.ajustes.textoMarca) partes.push("textos na cor da marca usam um tom mais escuro");
  const aviso = form.querySelector("[data-previa-aviso]"); // região viva sempre presente (vazia sem ajuste), para ser anunciada ao mudar
  aviso.textContent = partes.length ? `Ajuste automático de contraste: para manter a leitura no tema ${tema}, ${partes.join("; ")}. A cor escolhida, ${cor.toUpperCase()}, continua salva exatamente como está.` : "";
  return d;
}
/** 11.10.5 (B4/U1): nome do perfil para quem usa o app; o valor gravado (admin, recepcao, funcionario) não muda. */
const ROTULO_PERFIL = { admin: "Administrador", recepcao: "Recepção", funcionario: "Funcionário" };
rota(/^usuarios$/, async () => {
  const l = await Usr.listar();
  const html = cab("Sistema", "Usuários", "O administrador tem acesso total. Perfis limitados protegem contra uso casual neste aparelho.") + `<form class="panel form-panel" id="f-usr"><h2 class="form-section-title">Novo usuário</h2><div class="form-grid"><label class="field">Nome<input name="nome" required maxlength="60"></label><label class="field">Usuário<input name="usuario" required maxlength="30" autocapitalize="none"></label><label class="field">Perfil<select name="perfil"><option value="recepcao">${ROTULO_PERFIL.recepcao}</option><option value="funcionario">${ROTULO_PERFIL.funcionario}</option></select><small class="settings-field-help">Recepção: agenda, clientes, atendimentos e pagamentos. Funcionário: ver agenda e clientes; andamento.</small></label><label class="field">Senha (mín. 8)<input type="password" name="senha" required minlength="8" autocomplete="new-password"></label></div><div class="form-actions"><button class="button" type="submit">Criar usuário</button></div></form>
  <section class="panel"><div class="table-wrap"><table class="responsive-table"><thead><tr><th>Nome</th><th>Usuário</th><th>Perfil</th><th>Situação</th><th class="col-acoes"></th></tr></thead><tbody>${l.map((u) => `<tr class="${u.ativo ? "" : "is-inactive"}"><td data-label="Nome"><strong>${esc(u.nome)}</strong></td><td data-label="Usuário">${esc(u.usuario)}</td><td data-label="Perfil">${esc(ROTULO_PERFIL[u.perfil] || u.perfil)}</td><td data-label="Situação">${u.ativo ? "Ativo" : "Desativado"}</td><td class="row-actions col-acoes">${u.perfil !== "admin" ? `<button class="text-link${u.ativo ? " text-link-danger" : ""}" data-alt="${u.id}">${u.ativo ? "Desativar" : "Ativar"}</button><button class="text-link" data-senha="${u.id}">Redefinir senha</button>` : ""}</td></tr>`).join("")}</tbody></table></div></section>`;
  return { html, depois: (el, rec) => { ligarForm("#f-usr", async (d) => { await Usr.criar(d); toast("Usuário criado."); rec(); }, el); el.querySelectorAll("[data-alt]").forEach((b) => (b.onclick = async () => { try { await Usr.alternar(+b.dataset.alt); rec(); } catch (e) { toast(e.message, "erro"); } })); el.querySelectorAll("[data-senha]").forEach((b) => (b.onclick = async () => { const s = await pedir("Redefinir senha", { rotulo: "Nova senha (mín. 8 caracteres)", tipo: "password", minlength: 8, ok: "Redefinir" }); if (s) try { await Usr.redefinirSenha(+b.dataset.senha, s); toast("Senha redefinida."); } catch (e) { toast(e.message, "erro"); } })); } };
});
rota(/^minha-senha$/, async () => ({ html: cab("Conta", "Minha senha") + `<form class="panel form-panel" id="f-ms"><div class="form-grid"><label class="field field-full">Senha atual<input type="password" name="a" required></label><label class="field">Nova senha (mín. 8)<input type="password" name="n" required minlength="8"></label></div><div class="form-actions"><button class="button" type="submit">Alterar</button></div></form>`, depois: (el) => ligarForm("#f-ms", async (d) => { await Usr.alterarMinhaSenha(d.a, d.n); toast("Senha alterada."); location.hash = "#/hoje"; }, el) }));
rota(/^auditoria$/, async (_, q) => {
  const todos = (await ler("auditoria")).sort((a, b) => b.id - a.id), ultima = Math.max(0, Math.ceil(todos.length / 40) - 1);
  const pag = Math.min(PARAM.inteiro(0, 1e6, 0)(q.get("pag")), ultima), l = todos.slice(pag * 40, pag * 40 + 40); // 11.4: validado
  return { html: cab("Sistema", "Auditoria", plural(todos.length, "evento", "eventos")) + `<section class="panel"><ul class="audit-list">${l.map((x) => `<li><time>${esc(x.quando)}</time><span class="audit-act">${esc(x.acao)}</span><span>${esc(x.resumo)} <em>${esc(x.usuario)}</em></span></li>`).join("") || "<li>Nada registrado.</li>"}</ul></section><div class="pager">${pag ? `<a class="button button-light" href="#/auditoria?pag=${pag - 1}">${ic("left", 16)} Mais recentes</a>` : "<span></span>"}${(pag + 1) * 40 < todos.length ? `<a class="button button-light" href="#/auditoria?pag=${pag + 1}">Mais antigos ${ic("right", 16)}</a>` : ""}</div>` };
});
rota(/^instalar$/, async () => ({ html: cab("Sistema", "Instalar aplicativo", "Instalado, abre pelo ícone, em janela própria, e funciona sem internet. Seus dados ficam neste dispositivo.") +
  `<section class="panel panel-pad" id="instalar-agora" hidden><h2>Este navegador pode instalar agora</h2><button class="button" id="botao-instalar">Instalar aplicativo</button></section><div class="detail-grid"><section class="panel panel-pad"><h2>Android (Chrome)</h2><ol class="plain-list"><li>Abra o endereço do Salão.gestão no Chrome (precisa de internet só nesta primeira vez).</li><li>Toque em <em>Instalar aplicativo</em> acima, ou menu ⋮ ${ic("right", 16)} <em>Instalar app</em> / <em>Adicionar à tela inicial</em>.</li><li>Abra pelo ícone. Pode usar em modo avião.</li></ol></section><section class="panel panel-pad"><h2>iPhone / iPad (Safari)</h2><ol class="plain-list"><li>Abra no <strong>Safari</strong>.</li><li>Compartilhar ${ic("right", 16)} <em>Adicionar à Tela de Início</em>.</li><li>Abra pelo ícone criado. Instalado, o iOS protege melhor os dados do que no navegador comum.</li></ol></section><section class="panel panel-pad"><h2>Windows / Mac / Linux</h2><ol class="plain-list"><li>Chrome ou Edge: ícone de instalar na barra de endereços (ou menu ${ic("right", 16)} <em>Instalar Salão.gestão</em>).</li><li>Safari no Mac: Arquivo ${ic("right", 16)} <em>Adicionar ao Dock</em>.</li></ol></section><section class="panel panel-pad"><h2>Estado</h2><dl class="facts"><div><dt>Modo</dt><dd id="est-modo">…</dd></div><div><dt>Funciona offline</dt><dd id="est-sw">…</dd></div><div><dt>Armazenamento</dt><dd>IndexedDB neste aparelho</dd></div></dl><p><a class="button button-light" href="#/diagnostico">${ic("pulse", 18)} Diagnóstico da instalação</a></p></section></div>`,
  depois: (el) => { const bi = el.querySelector("#botao-instalar"), box = el.querySelector("#instalar-agora"); if (window.__promptInstalar) box.hidden = false;
    bi.onclick = async () => { const p = window.__promptInstalar; if (!p) return; window.__promptInstalar = null; box.hidden = true; // o pedido do navegador só pode ser usado uma vez
      try { await p.prompt(); const r = await p.userChoice; Diag.marcarInstalacao(r.outcome === "accepted" ? "aceita" : "recusada"); toast(r.outcome === "accepted" ? "Instalando… o ícone aparece quando o Android concluir. Se não aparecer, abra o Diagnóstico." : "Instalação cancelada."); }
      catch (e) { toast("Não foi possível abrir a instalação: " + e.message, "erro"); } }; el.querySelector("#est-modo").textContent = matchMedia("(display-mode: standalone)").matches || navigator.standalone ? "Instalado (janela própria)" : "No navegador"; navigator.serviceWorker?.getRegistration().then((r) => (el.querySelector("#est-sw").textContent = r?.active ? "Sim — abre mesmo sem internet" : "Ainda não ativo (recarregue a página)")); } }));

// ============================ DIAGNÓSTICO (11.1) — Configurações › Sistema › Diagnóstico ============================
const DIAG = { ok: ["insight-positivo", "check", "badge-pg-pago", "OK"], aviso: ["insight-atencao", "alert", "badge-pg-pendente", "Atenção"], erro: ["insight-erro", "x", "badge-at-falta", "Falha"] };
// ============================ INTEGRIDADE DOS DADOS (11.4) ============================
// Revisão orientada ao administrador. Usa a mesma validação do backup. Nenhuma data é corrigida automaticamente:
// atendimento e despesa abrem a edição já existente; aniversário e lançamento têm ação própria, sempre com confirmação.
rota(/^integridade$/, async () => {
  const r = await Integ.verificar(), snaps = await Bkp.snapshots(), ult = snaps.find((s) => !s.inconsistente), itens = new Map();
  const valor = (v) => (v === null ? "(vazio)" : esc(typeof v === "string" ? v : JSON.stringify(v)));
  const linha = (it) => {
    const chave = `${it.tabela}:${it.id}`; itens.set(chave, it); let reg, ref = [], acao = "";
    if (it.tabela === "pagamentos") { reg = `${it.tipo === "estorno" ? "Estorno" : "Recebimento"} de ${reais(it.valor_centavos)} · atendimento #${esc(it.atendimento_id)}${it.cliente ? " · " + esc(it.cliente) : ""}`;
      ref = [`registrado no sistema em ${esc(it.criado_em || "não informado")}`, it.data_atendimento != null ? `data do atendimento: ${dataValida(it.data_atendimento) ? esc(dataBR(it.data_atendimento)) : esc(String(it.data_atendimento))}` : ""];
      acao = `<button class="text-link" data-lanc="${esc(chave)}">Corrigir data</button>`; }
    else if (it.tabela === "clientes") { reg = `Cliente ${esc(it.descricao || "")} · data de nascimento`; acao = `<button class="text-link" data-nasc="${esc(chave)}">Corrigir data</button> <button class="text-link text-link-danger" data-nasc-rem="${esc(chave)}">Remover data</button>`; }
    else if (it.tabela === "atendimentos") { reg = `Atendimento #${esc(it.id)} · ${esc(it.descricao || "")}${it.cliente ? " · " + esc(it.cliente) : ""}`; acao = `<a class="text-link" href="#/atendimento/${+it.id}/editar">Abrir edição</a>`; }
    else { reg = `Despesa #${esc(it.id)} · ${esc(it.descricao || "")} · ${reais(it.valor_centavos)}`; acao = `<a class="text-link" href="#/despesas?editar=${+it.id}">Abrir edição</a>`; }
    if (!it.existe) acao = "";
    if (it.sugestao) ref.push(`sugestão sem perda (troca de separador): ${esc(dataBR(it.sugestao))} — só com confirmação`);
    return `<tr data-invalido="${esc(chave)}"><td data-label="Registro">${reg}</td><td class="col-valor" data-label="Valor gravado"><code>${valor(it.valor)}</code></td><td data-label="Referências">${ref.filter(Boolean).join("<br>") || "—"}</td><td class="row-actions col-acoes">${acao}</td></tr>`;
  };
  const html = cab("Dados e backup", "Integridade dos dados", "Confere os dados deste aparelho com as mesmas regras do backup. Nada é corrigido sem a sua confirmação.", `<a class="button button-light" href="#/dados">${ic("left", 16)} Dados e backup</a>`) +
    (r.consistente ? `<div class="alert sucesso" data-integridade="ok">Nenhum problema encontrado: backups gerados agora podem ser restaurados normalmente.</div>`
      : `<div class="alert erro" data-integridade="inconsistente"><div><strong>${plural(r.datas.length, "registro com data inválida", "registros com data inválida")}${r.outros.length ? ` e ${plural(r.outros.length, "outro problema", "outros problemas")}` : ""}.</strong> Enquanto existirem, os backups saem marcados como INCONSISTENTE. Datas inválidas são ambíguas: o aplicativo não escolhe uma data por você.</div></div>`) +
    (r.datas.length ? `<section class="panel"><div class="table-wrap"><table class="responsive-table"><thead><tr><th>Registro</th><th class="col-valor">Valor gravado</th><th>Referências</th><th class="col-acoes"></th></tr></thead><tbody>${r.datas.map(linha).join("")}</tbody></table></div></section>` : "") +
    (r.outros.length ? `<section class="panel panel-pad"><h2>Outros problemas</h2><p class="muted">Sem correção guiada nesta versão. Guarde o backup marcado como INCONSISTENTE e procure suporte.</p><ul class="plain-list">${r.outros.map((m) => `<li>${esc(m)}</li>`).join("")}</ul></section>` : "") +
    `<section class="panel panel-pad"><h2>Cópia restaurável neste aparelho</h2><p data-copia-restauravel="${ult ? ult.id : ""}">${ult ? `Última cópia restaurável: <strong>${esc(ult.criado_em)}</strong> (${esc(rotuloCopia(ult))}). Ela não é apagada pela limpeza automática de cópias.` : "Não há cópia restaurável neste aparelho."}</p></section>
    <div class="form-actions"><button class="button" type="button" id="int-again">${ic("refresh", 18)} Verificar novamente</button></div>`;
  return { html, depois: (el, rec) => {
    el.querySelector("#int-again").onclick = () => rec();
    const corrigir = async (b, titulo, rotulo, tipo, aplicar, atual, nota = "") => {
      const it = itens.get(b.dataset.lanc || b.dataset.nasc); const lim = faixa(tipo);
      const nova = await pedir(titulo, { rotulo, tipo: "date", valor: it.sugestao || "", min: lim.min, max: lim.max, ok: "Continuar", corpo: nota }); if (!nova) return;
      if (!(await confirmar(`Trocar a data gravada "${atual(it)}" por ${dataBR(nova)}? ${tipo === "operacao" ? "O valor e o tipo do lançamento não mudam. " : ""}A correção fica registrada na auditoria.`, { perigo: false, titulo: "Confirmar correção", ok: "Corrigir" }))) return;
      try { await aplicar(+it.id, nova); toast("Data corrigida."); rec(); } catch (e) { toast(e.message, "erro"); } };
    el.querySelectorAll("[data-lanc]").forEach((b) => (b.onclick = () => { const it = itens.get(b.dataset.lanc);
      corrigir(b, "Corrigir data do lançamento", "Nova data do lançamento", "operacao", Fin.corrigirDataLancamento, (x) => String(x.valor), `Referências (não aplicadas automaticamente): registrado no sistema em ${it.criado_em || "não informado"}${it.data_atendimento != null ? `; data do atendimento: ${it.data_atendimento}` : ""}.`); }));
    el.querySelectorAll("[data-nasc]").forEach((b) => (b.onclick = () => corrigir(b, "Corrigir data de nascimento", "Nova data de nascimento", "nascimento", Cli.corrigirNascimento, (x) => String(x.valor))));
    el.querySelectorAll("[data-nasc-rem]").forEach((b) => (b.onclick = async () => { const it = itens.get(b.dataset.nascRem);
      if (!(await confirmar(`Remover a data de nascimento inválida "${it.valor}" desta cliente? A remoção fica registrada na auditoria.`, { perigo: true, titulo: "Remover data", ok: "Remover" }))) return;
      try { await Cli.corrigirNascimento(+it.id, null); toast("Data removida."); rec(); } catch (e) { toast(e.message, "erro"); } }));
  } };
});
rota(/^diagnostico$/, async () => {
  const d = await Diag.executar(), nErro = d.itens.filter((i) => i.estado === "erro").length, nAviso = d.itens.filter((i) => i.estado === "aviso").length;
  const html = cab("Configurações › Sistema", "Diagnóstico", "Confere neste aparelho o que o Android precisa para instalar o Salão.gestão e usar sem internet. Só leitura: nada é alterado.", `<a class="button button-light" href="#/config">${ic("left", 16)} Configurações</a>`) +
  `<section class="panel diag"><div class="panel-heading"><h2>PWA</h2><span class="badge ${nErro ? "badge-at-falta" : nAviso ? "badge-pg-pendente" : "badge-pg-pago"}" id="d-resumo">${nErro ? plural(nErro, "falha", "falhas") : nAviso ? plural(nAviso, "aviso", "avisos") : "Tudo certo"}</span></div>
   <ul class="insights diag-list">${d.itens.map((i) => `<li class="insight ${DIAG[i.estado][0]}" data-diag="${i.id}" data-estado="${i.estado}"><span aria-hidden="true">${ic(DIAG[i.estado][1], 16)}</span><div><strong>${esc(i.titulo)}</strong> <span class="badge ${DIAG[i.estado][2]}">${DIAG[i.estado][3]}</span><br>${esc(i.texto)}${i.detalhe ? `<br><small class="muted">${esc(i.detalhe)}</small>` : ""}${i.id === "integridade" && i.estado !== "ok" ? `<br><a class="text-link" href="#/integridade">Revisar registros</a>` : ""}</div></li>`).join("")}</ul></section>
  <div class="form-actions"><button class="button" type="button" id="d-again">${ic("refresh", 18)} Verificar novamente</button><button class="button button-light" type="button" id="d-copy">${ic("list", 18)} Copiar relatório</button><a class="button button-light" href="#/instalar">${ic("download", 18)} Instalar aplicativo</a></div>
  <pre class="diag-relatorio" id="d-rel" hidden></pre>
  <div class="detail-grid"><section class="panel panel-pad diag"><h2>Ambiente</h2><dl class="facts"><div><dt>Versão</dt><dd>${esc(d.versao)}</dd></div><div><dt>Endereço</dt><dd>${esc(d.endereco)}</dd></div><div><dt>Identidade do app</dt><dd>${esc(d.identidade)}</dd></div><div><dt>Navegador</dt><dd>${esc(d.nav.nome)} · ${esc(d.nav.so)}</dd></div><div><dt>Modo</dt><dd>${d.modo === "browser" ? "Navegador" : "Aplicativo (" + esc(d.modo) + ")"} · ${d.online ? "online" : "offline"}</dd></div></dl></section>
  <section class="panel panel-pad"><h2>Se a instalação não concluir</h2><ol class="plain-list"><li>Use o <strong>Chrome</strong> atualizado. Outros navegadores no Android costumam criar só um atalho.</li><li>Atualize o <strong>Google Play Store</strong> e o <strong>Google Play Services</strong>: é por eles que o Android instala o app gerado pelo Chrome.</li><li>Confira o espaço livre e se o <strong>Play Protect</strong> não bloqueou a instalação.</li><li>Xiaomi, Redmi e POCO: permita ao Chrome <em>Atalhos na tela inicial</em> (Configurações, Apps, Chrome, Outras permissões).</li><li>Se existir um ícone antigo ou uma instalação pela metade, remova-o, reinicie o celular e tente de novo.</li><li><strong>Nunca</strong> use "Limpar dados" do site ou do Chrome sem antes exportar um backup: isso apaga os dados deste aparelho.</li></ol></section></div>`;
  return { html, depois: (el, rec) => {
    el.querySelector("#d-again").onclick = () => rec();
    el.querySelector("#d-copy").onclick = async () => { const texto = Diag.relatorio(d), pre = el.querySelector("#d-rel");
      try { await navigator.clipboard.writeText(texto); toast("Relatório copiado. Ele não contém dados de clientes."); } catch (_) { pre.textContent = texto; pre.hidden = false; toast("Selecione e copie o relatório exibido abaixo."); } };
  } };
});

// ============================ MANUTENÇÃO / SOBRE (10.1) ============================
const mb = (n) => (n == null ? "indisponível" : n > 1048576 ? (n / 1048576).toFixed(1) + " MB" : (n / 1024).toFixed(0) + " KB");
const passo = (ok, t) => `<li class="${ok ? "ok" : ""}"><strong>${ok ? ic("check", 16) : "…"}</strong> ${t}</li>`;
rota(/^manutencao$/, async () => {
  const e = await Man.estado(), vs = await Man.versoesDisponiveis();
  // 11.3.1: a lista reflete a regra de retorno (a mesma do service worker): versão bloqueada aparece sem botão, com o motivo
  const retorno = new Map(await Promise.all(vs.filter((v) => !v.ativa && !v.fixada).map(async (v) => [v.versao, await Man.podeVoltarPara(v.versao).catch((err) => ({ ok: false, motivo: err.message }))])));
  const motivoCurto = (m) => { const f = String(m || "").split(/(?<=\.)\s+/)[0]; return f ? f.charAt(0).toLowerCase() + f.slice(1) : ""; };
  const html = cab("Sistema", "Manutenção", "Backup, restauração e atualização segura. Atualizar o aplicativo nunca apaga os seus dados.", `<a class="button button-light" href="#/config">${ic("left", 16)} Configurações</a>`) +
  `<div class="kpi-grid"><div class="kpi kpi-accent"><span class="stat-label">Versão instalada</span><strong class="kpi-text">${esc(e.versao)}</strong><span class="stat-note">de ${esc(dataBR(e.data))}</span></div>
   <div class="kpi"><span class="stat-label">Armazenamento</span><strong class="kpi-text">IndexedDB ativo</strong><span class="stat-note">estrutura v${e.banco} · dados v${esc(e.schemaGravado)} · ${e.persistente ? "protegido" : "não persistente"}</span></div>
   <div class="kpi"><span class="stat-label">PWA</span><strong class="kpi-text">${e.pwa.offlinePronto ? "Offline pronto" : esc(e.pwa.sw)}</strong><span class="stat-note">${e.pwa.instalado ? "instalado" : "no navegador"} · ${e.pwa.online ? "online" : "offline"}</span></div>
   <div class="kpi ${e.ultimoDownload ? "" : "kpi-warn"}"><span class="stat-label">Último backup</span><strong class="kpi-text">${e.ultimoDownload ? esc(e.ultimoDownload.slice(0, 16)) : "nunca baixado"}</strong><span class="stat-note">cópia automática: ${e.ultimoSnapshot ? esc(e.ultimoSnapshot.criado_em.slice(0, 16)) : "—"}</span></div>
   <div class="kpi"><span class="stat-label">Espaço utilizado</span><strong class="kpi-text">${mb(e.uso)}</strong><span class="stat-note">${plural(e.cont.clientes, "cliente", "clientes")} · ${plural(e.cont.atendimentos, "atendimento", "atendimentos")}</span></div></div>${alertaTamanho(tamanhoCopia(e.ultimoSnapshot))}
  <section class="panel panel-pad"><h2>Ações</h2><div class="quick-actions">
   <button class="qa" id="m-exp">${tile("download", "rose", 20)}<span>Exportar backup</span></button><label class="qa">${tile("upload", "wine", 20)}<span>Importar backup</span><input type="file" id="m-arq" accept=".salaobackup,.json" hidden></label>
   <button class="qa" id="m-app">${tile("package", "sand", 20)}<span>Exportar aplicação</span></button><button class="qa" id="m-comp">${tile("database", "blush", 20)}<span>Criar backup completo</span></button>
   <button class="qa" id="m-ver">${tile("refresh", "rose", 20)}<span>Verificar atualização</span></button><button class="qa" id="m-rest">${tile("wrench", "wine", 20)}<span>Restaurar dados</span></button><a class="qa" href="#/sobre">${tile("info", "sand", 20)}<span>Informações da aplicação</span></a></div>
   <div class="legend"><p><strong>Backup de dados (.salaobackup)</strong> ${ic("right", 16)} preserva clientes, agenda, financeiro, usuários e configurações.</p><p><strong>Backup da aplicação (.zip)</strong> ${ic("right", 16)} preserva os arquivos do programa. <em>Não contém seus dados.</em></p><p><strong>Backup completo (.zip)</strong> ${ic("right", 16)} os dois juntos: pasta <code>app/</code> + <code>data/backup.salaobackup</code>.</p></div></section>
  <div id="m-res"></div><div id="previa"></div><div id="m-restaurar"></div>
  <div class="detail-grid"><section class="panel panel-pad"><h2>Versões disponíveis</h2>${vs.length ? `<ul class="mini-list">${vs.map((v) => { const p = retorno.get(v.versao), bloqueada = !v.ativa && !v.fixada && !(p && p.ok);
    return `<li><div><strong>${esc(v.versao)}</strong>${v.ativa ? " · em uso" : ""}${v.fixada ? " · fixada" : ""}<small>${esc(v.cache)}</small>${bloqueada ? `<small data-retorno-bloqueado="${esc(v.versao)}">Não pode ser usada para retorno seguro${p && p.motivo ? ": " + esc(motivoCurto(p.motivo)) : "."}</small>` : ""}</div>${v.fixada || (!v.ativa && !bloqueada) ? `<button class="act-btn" data-voltar="${esc(v.versao)}">${v.fixada ? "Usar a mais recente" : "Voltar para esta"}</button>` : ""}</li>`; }).join("")}</ul>` : '<p class="muted">Disponível quando o aplicativo estiver instalado para uso offline.</p>'}<p class="foot-note muted">Voltar de versão é não destrutivo: só troca os arquivos do programa; seus dados não são alterados. Um backup é criado antes.</p></section>
  <section class="panel panel-pad"><h2>Backups disponíveis</h2>${e.snapshots.length ? `<ul class="mini-list">${e.snapshots.map((b) => `<li><div>${esc(rotuloCopia(b))}<small>${esc(b.criado_em)} · ${(tamanhoCopia(b) / 1024).toFixed(0)} KB</small></div><button class="text-link" data-snap="${b.id}">Baixar</button></li>`).join("")}</ul>` : '<p class="muted">Nenhuma cópia local ainda.</p>'}${e.snapshots.some((b) => b.motivo === "pre_importacao") ? `<p><a class="text-link" href="#/desfazer">Desfazer a última restauração</a></p>` : ""}</section></div>
  <section class="panel panel-pad"><h2>Migrations</h2><p class="muted">Estrutura nativa v${e.banco} · dados v${esc(e.schemaGravado)} (esperado v${e.schema}). Histórico: ${e.migracoes.length ? e.migracoes.map((m) => `#${m.migration} ${m.direcao}`).join(", ") : "nenhuma executada neste aparelho"}.</p></section>`;
  return { html, depois: (el, rec) => {
    const res = el.querySelector("#m-res"), ocupado = async (b, fn) => { b.disabled = true; try { await fn(); } catch (err) { toast(err.message, "erro"); res.innerHTML = `<div class="alert erro">${esc(err.message)}</div>`; } finally { b.disabled = false; } };
    el.querySelector("#m-exp").onclick = (ev) => ocupado(ev.currentTarget, async () => { const r = await Bkp.baixar(); if (r.consistente) { toast("Backup criado e validado. Guarde o arquivo em local seguro."); await rec(); avisarTamanho(r.bytes); } else res.innerHTML = `<div class="alert aviso"><div><strong>Backup gerado com atenção.</strong> ${esc(AVISO_INCONSISTENTE)}<ul class="plain-list">${r.problemas.map((p) => `<li>${esc(p)}</li>`).join("")}</ul></div></div>${alertaTamanho(r.bytes)}`; });
    el.querySelector("#m-app").onclick = (ev) => ocupado(ev.currentTarget, async () => { const r = await Man.exportarAplicacao(); res.innerHTML = `<div class="alert aviso">${ic("check", 16)} ${esc(r.nome)} gerado (${r.arquivos} arquivos). É o backup do <strong>programa</strong>; seus dados não estão nele.</div>`; });
    el.querySelector("#m-comp").onclick = (ev) => ocupado(ev.currentTarget, async () => { const r = await Man.backupCompleto(); res.innerHTML = `<div class="alert aviso">${ic("check", 16)} ${r.consistente === false ? `<span>Backup completo gerado: aplicação + ${plural(r.contagens.clientes, "cliente", "clientes")}, ${plural(r.contagens.atendimentos, "atendimento", "atendimentos")}. Senhas só como hash. <strong>Atenção:</strong> ${esc(AVISO_INCONSISTENTE)}</span>` : `Backup completo gerado: aplicação + ${plural(r.contagens.clientes, "cliente", "clientes")}, ${plural(r.contagens.atendimentos, "atendimento", "atendimentos")}. Senhas só como hash.`}</div>${alertaTamanho(r.bytes)}`; if (r.consistente !== false) { await rec(); avisarTamanho(r.bytes); } });
    el.querySelector("#m-arq").onchange = async (ev) => { const f = ev.target.files[0]; if (!f) return; const vigente = novaLeitura(el, "Verificando o arquivo…");
      try { const rel = await Rst.analisarArquivo(f); if (!vigente()) return leituraDescartada(); await mostrarPrevia(el, rel, f.name, { vigente }); }
      catch (err) { if (!vigente()) return leituraDescartada(err); limparPrevia(el); falhou("Não foi possível verificar o arquivo (nada foi alterado)", err); }
      finally { if (vigente()) ev.target.value = ""; } };
    el.querySelector("#m-rest").onclick = () => { const box = el.querySelector("#m-restaurar"); box.innerHTML = `<section class="panel panel-pad"><h2>Restaurar dados</h2><p class="muted">Escolha uma cópia deste aparelho ou um arquivo. Você verá o resumo e confirmará; antes de substituir, um backup de segurança dos dados atuais é criado e validado.</p>${e.snapshots.length ? `<ul class="mini-list">${e.snapshots.map((b) => `<li><div>${esc(rotuloCopia(b))}<small>${esc(b.criado_em)}</small></div><button class="act-btn" data-rest="${b.id}">Restaurar esta</button></li>`).join("")}</ul>` : ""}<label class="field">Ou escolha um arquivo<input type="file" id="m-arq2" accept=".salaobackup,.json"></label></section>`;
      box.querySelectorAll("[data-rest]").forEach((b) => (b.onclick = async () => { const vigente = novaLeitura(el, "Abrindo a cópia…");
        try { const rel = await Bkp.validar(await textoDaCopia(+b.dataset.rest)); if (!vigente()) return leituraDescartada();
          await mostrarPrevia(el, rel, "cópia local", { vigente }); if (vigente()) el.querySelector("#previa").scrollIntoView(); }
        catch (err) { if (!vigente()) return leituraDescartada(err); limparPrevia(el); falhou("Não foi possível abrir a cópia para restaurar (nada foi alterado)", err); } }));
      box.querySelector("#m-arq2").onchange = async (ev) => { const f = ev.target.files[0]; if (!f) return; const vigente = novaLeitura(el, "Verificando o arquivo…");
        try { const rel = await Rst.analisarArquivo(f); if (!vigente()) return leituraDescartada();
          await mostrarPrevia(el, rel, f.name, { vigente }); if (vigente()) el.querySelector("#previa").scrollIntoView(); }
        catch (err) { if (!vigente()) return leituraDescartada(err); limparPrevia(el); ev.target.value = ""; falhou("Não foi possível verificar o arquivo (nada foi alterado)", err); } }; };
    el.querySelectorAll("[data-snap]").forEach((b) => (b.onclick = async () => {
      try { const t = await Bkp.snapshotTexto(+b.dataset.snap); if (typeof t !== "string") throw new Error("essa cópia não existe mais neste aparelho (pode ter sido substituída por uma mais nova). Atualize a tela."); Bkp.baixarTexto(t, Bkp.nomeArquivo()); }
      catch (err) { falhou("Não foi possível baixar a cópia", err); } }));
    el.querySelector("#m-ver").onclick = (ev) => ocupado(ev.currentTarget, async () => {
      res.innerHTML = '<p class="muted">Verificando…</p>'; const r = await Man.verificarAtualizacao();
      if (r.erro) { res.innerHTML = `<div class="alert aviso">${esc(r.erro)}</div>`; return; }
      if (!r.disponivel && !r.aguardando) { res.innerHTML = `<div class="alert aviso">${ic("check", 16)} Você já está na versão mais recente (${esc(r.atual)}).</div>`; return; }
      const avisoBackup = (await config()).backup_antes_atualizar === "1" ? "Antes de atualizar será criado e validado um backup. Se o backup falhar, a atualização não continua." // 11.9: o texto segue a configuração
        : "O backup antes de atualizar está desativado em Configurações: nenhuma cópia automática será criada. Você precisará confirmar antes de continuar.";
      res.innerHTML = `<section class="panel panel-pad"><h2>Nova versão disponível</h2><dl class="facts"><div><dt>Atual</dt><dd>${esc(r.atual)}</dd></div><div><dt>Nova</dt><dd>${esc(r.nova)}</dd></div></dl><p><strong>Alterações:</strong></p><ul class="plain-list">${r.alteracoes.map((a) => `<li>${esc(a)}</li>`).join("")}</ul><p class="muted" id="m-aviso-backup">${esc(avisoBackup)}</p><ul class="plain-list" id="m-passos"></ul><div class="form-actions"><button class="button" id="m-atualizar">Atualizar agora</button><button class="button button-light" id="m-depois">Mais tarde</button></div></section>`;
      res.querySelector("#m-depois").onclick = () => (res.innerHTML = "");
      res.querySelector("#m-atualizar").onclick = (e2) => ocupado(e2.currentTarget, async () => { const ps = res.querySelector("#m-passos"); const log = [];
        const semBackup = (await config()).backup_antes_atualizar !== "1"; // 11.9: lida no clique (vale a configuração atual), como no aviso de atualização (app.js)
        if (semBackup && !(await confirmar("O backup antes de atualizar está desativado. Nenhuma cópia automática dos dados será criada antes desta atualização. Deseja continuar sem essa proteção?", { perigo: true, titulo: "Atualizar sem backup", ok: "Atualizar sem backup" }))) { ps.innerHTML = "<li>Atualização não iniciada. Nada foi alterado.</li>"; return; }
        await Man.aplicarAtualizacao((fase, b) => { if (fase === "backup") log.push(passo(false, "Criando backup automático…")); if (fase === "backup-ok") { log.length = 0; log.push(passo(true, "Backup automático criado"), passo(true, "Validado"), passo(true, `Dados preservados (${b.preservados.clientes} clientes, ${b.preservados.atendimentos} atendimentos)`), "<li><strong>Agora é seguro continuar.</strong></li>"); }
          if (fase === "backup-pulado") { log.length = 0; log.push("<li><strong>Prosseguindo sem backup:</strong> nenhuma cópia automática foi criada (backup antes de atualizar desativado, confirmado por você).</li>"); }
          if (fase === "baixando") log.push(passo(false, "Instalando a nova versão em segundo plano…")); if (fase === "ativando") log.push(passo(true, "Ativando — o aplicativo vai recarregar")); ps.innerHTML = log.join(""); }, { confirmarSemBackup: semBackup }); }); });
    el.querySelectorAll("[data-voltar]").forEach((b) => (b.onclick = () => ocupado(b, async () => { if (b.textContent.includes("mais recente")) { await Man.usarMaisRecente(); } else { const inval = (await configVerificada()).invalidas; // 11.5.1: o retorno normaliza antes as configurações inválidas
        if (!(await confirmar(`Voltar para a versão ${b.dataset.voltar}? Seus dados não serão alterados; um backup será criado antes.${inval.length ? ` As configurações com valor inválido (${inval.join(", ")}) voltam ao valor padrão antes do retorno; o valor anterior fica registrado na auditoria.` : ""}`, { perigo: false, titulo: "Voltar de versão", ok: `Voltar para a versão ${b.dataset.voltar}`, cancelar: "Manter a versão atual" }))) return; await Man.voltarVersao(b.dataset.voltar); } toast("Versão trocada. Recarregando…"); setTimeout(() => location.reload(), 600); })));
  } };
});
rota(/^sobre$/, async () => {
  const e = await Man.estado(), reg = await navigator.serviceWorker?.getRegistration(), vs = await Man.versoesDisponiveis();
  const html = cab("Sistema", "Sobre", "Gestão de salão que funciona neste dispositivo. Seus dados não saem dele.") +
  `<section class="panel panel-pad"><dl class="facts"><div><dt>Sistema</dt><dd>${esc(INFO.sistema)}</dd></div><div><dt>Versão</dt><dd><strong>${esc(INFO.versao)}</strong> (${dataBR(INFO.data)})</dd></div><div><dt>Estrutura do banco (IndexedDB)</dt><dd>v${e.banco} · migrations de dados v${esc(e.schemaGravado)}/${e.schema}</dd></div><div><dt>Formato de backup</dt><dd>.salaobackup v1 · compatibilidade com backups 9.x não verificada</dd></div><div><dt>Service worker</dt><dd>${esc(e.pwa.sw)}${reg?.scope ? " · escopo " + esc(reg.scope) : ""}</dd></div><div><dt>Cache em uso</dt><dd>${esc(vs.find((v) => v.ativa)?.cache || "—")}</dd></div><div><dt>Arquivos do programa</dt><dd>${INFO.arquivos.length}</dd></div><div><dt>Modo</dt><dd>${e.pwa.instalado ? "Instalado (standalone)" : "Navegador"} · ${e.pwa.online ? "online" : "offline"}</dd></div><div><dt>Navegador</dt><dd>${esc(navigator.userAgent.slice(0, 90))}</dd></div></dl></section>
  <section class="panel panel-pad"><h2>Novidades desta versão</h2><ul class="plain-list">${INFO.alteracoes.map((a) => `<li>${esc(a)}</li>`).join("")}</ul></section><p><a class="button" href="#/manutencao">${ic("wrench", 18)} Abrir Manutenção</a></p>`;
  return { html };
});
