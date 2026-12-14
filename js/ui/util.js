import { dataValida } from "../data/datas.js";
export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
export const reais = (c) => "R$ " + ((c || 0) / 100).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const moeda = (c) => `<span class="money">${reais(c)}</span>`;
export function parseMoeda(t) { // "1.234,56" | "1.500" | "1500" | "10" | "0,5" | "12.50" -> centavos (NaN se inválido)
  t = String(t ?? "").trim().replace(/^R\$\s*/, ""); if (!/^\d{1,3}(\.\d{3})*(,\d{1,2})?$|^\d+(,\d{1,2})?$|^\d+\.\d{1,2}$/.test(t)) return NaN;
  // 11.3.1: ponto seguido de grupos de 3 dígitos é separador de milhar ("1.500", "1.234.567"), com ou sem vírgula.
  // Sem ambiguidade: o ponto decimal só é aceito com 1 ou 2 casas ("12.50", "1.5").
  const milhar = t.includes(",") || /^[1-9]\d{0,2}(\.\d{3})+$/.test(t);
  const n = milhar ? t.replace(/\./g, "").replace(",", ".") : t; return Math.round(parseFloat(n) * 100);
}
/** "Gerado em" de um backup, para exibir (11.3.1). O app (origem "pwa", 10.1–11.3) grava a hora em UTC sem o "Z"
 *  (toISOString): ela é mostrada na hora local. Outras origens (ex.: 9.x) aparecem como estão. O arquivo não muda. */
export function dataHoraBackup(criado, origem) {
  const s = String(criado ?? "").trim(), m = s.match(/^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})/), p = (n) => String(n).padStart(2, "0");
  if (!m) return s || "não informado";
  if (origem === "pwa" && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?$/.test(s)) {
    const d = new Date(s + "Z"); if (!Number.isNaN(d.getTime())) return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}`;
  }
  return `${m[3]}/${m[2]}/${m[1]} ${m[4]}:${m[5]}`;
}
/** 11.13.0 (B9, H6): quantidade com a palavra no singular ou no plural — nunca "(s)". Em português só 1 vai no singular
 *  (0, 2, 3… vão no plural). `um`/`varios` podem ser expressões inteiras, para a concordância sair certa:
 *  plural(1, "atendimento realizado", "atendimentos realizados") → "1 atendimento realizado".
 *  11.13.1 (P3-01): o resultado é HTML SEGURO — o número e as palavras passam por esc() aqui dentro, então nada que vier de
 *  um registro (nome, descrição…) vira marcação, mesmo que alguém o passe por engano; quem chama passa texto puro, sem
 *  escapar antes (senão sairia escapado duas vezes). `destaque` (true) põe o número em negrito (<strong>); não é mais
 *  possível passar HTML pronto para o lugar do número. */
export function plural(n, um, varios, destaque = false) { const q = esc(n); return `${destaque === true ? `<strong>${q}</strong>` : q} ${esc(Number(n) === 1 ? um : varios)}`; }
export const dataBR = (d) => (d ? d.split("-").reverse().join("/") : "");
const DIAS = ["Domingo", "Segunda-feira", "Terça-feira", "Quarta-feira", "Quinta-feira", "Sexta-feira", "Sábado"];
export const diaSemana = (d) => DIAS[new Date(d + "T12:00:00").getDay()];
export const iso = (dt) => `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
export const somarDias = (d, n) => { const x = new Date(d + "T12:00:00"); x.setDate(x.getDate() + n); return iso(x); };
export const hojeISO = () => iso(new Date());
export const slug = (s) => String(s).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, "-");
export function toast(msg, tipo = "sucesso") { // eslint-disable-line
  let a = document.getElementById("alertas"); if (!a) return; const d = document.createElement("div"); d.className = "alert " + tipo; d.textContent = msg; a.appendChild(d);
  if (tipo !== "erro") setTimeout(() => d.remove(), 5000); else d.addEventListener("click", () => d.remove());
}
export function dadosForm(f) { return Object.fromEntries(new FormData(f).entries()); }
export function ligarForm(sel, fn, raiz = document) {
  const f = raiz.querySelector(sel); if (!f) return;
  f.addEventListener("submit", async (e) => { e.preventDefault(); const b = f.querySelector("[type=submit]"); if (b) b.disabled = true;
    try { await fn(dadosForm(f), f); } catch (err) { if (err && err.codigo === "CONFLITO_EDICAO") avisoConflito(err.message); else toast(err.message || String(err), "erro"); window.scrollTo({ top: 0, behavior: "smooth" }); } finally { if (b) b.disabled = false; } });
}
/** 11.5 (B1): o registro mudou em outra aba. Nada foi gravado; o formulário continua aberto com o que foi digitado.
 *  "Recarregar dados" redesenha a tela atual com o registro como está agora (descarta o que foi digitado). */
export function avisoConflito(msg) {
  const a = document.getElementById("alertas"); if (!a) return;
  for (const v of a.querySelectorAll(".alert[data-conflito]")) v.remove();
  const d = document.createElement("div"); d.className = "alert erro"; d.dataset.conflito = "1"; d.textContent = msg + " ";
  const b = document.createElement("button"); b.type = "button"; b.className = "button button-light"; b.textContent = "Recarregar dados";
  b.addEventListener("click", (e) => { e.stopPropagation(); d.remove(); window.dispatchEvent(new HashChangeEvent("hashchange")); }); // o roteador redesenha a rota atual
  d.appendChild(b); a.appendChild(d);
}
import { ic, tile } from "./icones.js";
/** Modal do design system (substitui confirm/prompt nativos). Retorna Promise. */
function modal({ titulo, corpo = "", ok = "Confirmar", cancelar = "Voltar", perigo = false, icone, campo = null, comparar = null }) {
  return new Promise((res) => {
    const antes = document.activeElement, scrim = document.createElement("div"); scrim.className = "modal-scrim";
    scrim.innerHTML = `<div class="modal${perigo ? " perigo" : ""}" role="alertdialog" aria-modal="true" aria-labelledby="md-t"><div class="modal-head">${tile(icone || (perigo ? "alert" : "info"), perigo ? "rose" : "wine")}<h2 id="md-t">${esc(titulo)}</h2></div>${corpo ? `<p>${esc(corpo)}</p>` : ""}${comparar ? comparar.map((c) => `<label class="field">${esc(c.rotulo)}<textarea readonly rows="4">${esc(c.texto)}</textarea></label>`).join("") /* 11.6: textos só para leitura (comparação) */ : ""}${campo ? campo.tipo === "textarea" ? `<label class="field">${esc(campo.rotulo)}<textarea id="md-campo" rows="6"${campo.maxlength ? ` maxlength="${+campo.maxlength}"` : ""}>${esc(campo.valor ?? "")}</textarea></label>` /* 11.6: texto multilinha, só quando pedido */ : `<label class="field">${esc(campo.rotulo)}<input id="md-campo" type="${campo.tipo || "text"}" autocomplete="off" ${campo.minlength ? `minlength="${campo.minlength}"` : ""}${campo.valor != null ? ` value="${esc(campo.valor)}"` : ""}${campo.min ? ` min="${esc(campo.min)}"` : ""}${campo.max ? ` max="${esc(campo.max)}"` : ""}></label>` : ""}<div class="modal-actions">${cancelar == null ? "" : `<button type="button" class="button button-light" data-no>${esc(cancelar)}</button>`}<button type="button" class="button${perigo ? " button-dark" : ""}" data-ok>${esc(ok)}</button></div></div>`;
    const fim = (v) => { scrim.remove(); document.removeEventListener("keydown", tecla, true); antes && antes.focus && antes.focus(); res(v); };
    const valor = () => (campo ? scrim.querySelector("#md-campo").value : true);
    const tecla = (e) => { if (e.key === "Escape") { e.preventDefault(); fim(campo ? null : false); } else if (e.key === "Enter" && perigo && (e.repeat || !e.target.closest("[data-ok]"))) { if (e.repeat || !e.target.closest("[data-no]")) e.preventDefault(); } /* 11.13.1 (P3-03): no diálogo de ação destrutiva o Enter só vale no botão que está em foco — nunca confirma por tecla repetida nem de fora dos botões */ else if (e.key === "Enter" && !e.target.closest("[data-no]") && e.target.tagName !== "TEXTAREA") { e.preventDefault(); fim(valor()); } else if (e.key === "Tab") { const f = [...scrim.querySelectorAll("input,textarea,button")]; const i = f.indexOf(document.activeElement); e.preventDefault(); f[(i + (e.shiftKey ? -1 : 1) + f.length) % f.length].focus(); } };
    scrim.addEventListener("click", (e) => { if (e.target === scrim || e.target.closest("[data-no]")) fim(campo ? null : false); else if (e.target.closest("[data-ok]")) fim(valor()); });
    document.addEventListener("keydown", tecla, true); document.body.appendChild(scrim); (scrim.querySelector("#md-campo") || ((comparar || perigo) && scrim.querySelector("[data-no]")) || scrim.querySelector("[data-ok]")).focus(); // 11.6: na comparação, o foco começa na opção segura; 11.13.1 (P3-03): idem na ação destrutiva (o "Voltar")
  });
}
/** Confirmação (Promise<boolean>). 11.13.0 (B9, H4): quem chama diz o título e o botão da ação — o verbo do que vai
 *  acontecer (ex.: "Excluir cliente") — e se ela é destrutiva (perigo: destaque). O outro botão é "Voltar" (não faz nada;
 *  Escape e clicar fora também), ou o rótulo em `cancelar`. Sem título nem ok: "Confirmar" (nunca o genérico "Sim, continuar"). */
export function confirmar(msg, o = {}) { return modal({ titulo: o.titulo || "Confirmar", corpo: msg, perigo: !!o.perigo, ok: o.ok || "Confirmar", cancelar: o.cancelar, icone: o.icone }); }
/** 11.6: mostra textos só para leitura (ex.: comparação de um conflito) e pede uma decisão (Promise<boolean>; Escape,
 *  clicar fora ou a opção de cancelar → false). cancelar: null = só o botão de confirmar. */
export function comparar(titulo, o = {}) { return modal({ titulo, corpo: o.corpo || "", ok: o.ok || "Confirmar", cancelar: o.cancelar === undefined ? "Voltar" : o.cancelar, perigo: !!o.perigo, icone: o.icone || (o.perigo ? "alert" : "info"), comparar: o.itens || [] }); }
/** Pergunta com campo (Promise<string|null>). */
export function pedir(titulo, o = {}) { return modal({ titulo, corpo: o.corpo || "", ok: o.ok || "Salvar", icone: o.icone || "key", campo: { rotulo: o.rotulo || "Valor", tipo: o.tipo || "text", minlength: o.minlength, maxlength: o.maxlength, valor: o.valor, min: o.min, max: o.max } }); } // 11.4: valor inicial e limites opcionais; 11.6: tipo "textarea" + maxlength
export const esqueleto = () => '<div class="skeleton" aria-busy="true" aria-label="Carregando"><i></i><i></i><i></i></div>';
export function chartAttr(o) { return esc(JSON.stringify(o)); }
export function periodo(chave, de, ate) {
  const h = hojeISO(), d = new Date(); let i = h, f = h;
  if (chave === "7dias") i = somarDias(h, -6); else if (chave === "30dias") i = somarDias(h, -29);
  else if (chave === "mes") i = iso(new Date(d.getFullYear(), d.getMonth(), 1));
  else if (chave === "mes_anterior") { i = iso(new Date(d.getFullYear(), d.getMonth() - 1, 1)); f = iso(new Date(d.getFullYear(), d.getMonth(), 0)); }
  else if (chave === "personalizado" && de && ate) { i = de; f = ate; }
  return [i, f];
}
export const PERIODOS = [["hoje", "Hoje"], ["7dias", "7 dias"], ["30dias", "30 dias"], ["mes", "Este mês"], ["mes_anterior", "Mês anterior"]];

// 11.4: leitura TIPADA dos parâmetros da URL (a parte depois de "#/rota?"). Cada rota lê seus parâmetros uma vez, por
// estas regras; valor fora do tipo vira o padrão. Os valores continuam sendo escapados onde entram no HTML.
export const PARAM = {
  enumerado: (lista, padrao = "") => (v) => (lista.includes(v) ? v : padrao),
  numeroEm: (lista, padrao = 0) => (v) => (/^\d{1,6}$/.test(v || "") && lista.includes(+v) ? +v : padrao),
  data: (padrao = "") => (v) => (dataValida(v) ? v : typeof padrao === "function" ? padrao() : padrao), // regra única de datas.js
  hora: (padrao = "") => (v) => (/^([01]\d|2[0-3]):[0-5]\d$/.test(v || "") ? v : padrao),
  id: () => (v) => (/^[1-9]\d{0,9}$/.test(v || "") && +v <= 2147483647 ? +v : 0), // 0 = nenhum
  inteiro: (min, max, padrao = min) => (v) => (/^\d{1,9}$/.test(v || "") && +v >= min && +v <= max ? +v : padrao),
  texto: (max) => (v) => String(v ?? "").trim().slice(0, max),
};
export function lerParametros(q, regras) { const o = {}; for (const [k, ler] of Object.entries(regras)) o[k] = ler(q.get(k)); return o; }
/** Período do painel/financeiro: p ∈ PERIODOS ou "personalizado" (só com de ≤ ate, datas válidas); senão, o padrão. */
export function parametrosPeriodo(q, padrao) {
  const r = lerParametros(q, { p: PARAM.enumerado([...PERIODOS.map(([k]) => k), "personalizado"], padrao), de: PARAM.data(), ate: PARAM.data() });
  if (r.p === "personalizado" && (!r.de || !r.ate || r.de > r.ate)) r.p = padrao;
  if (r.p !== "personalizado") { r.de = ""; r.ate = ""; }
  return r;
}
