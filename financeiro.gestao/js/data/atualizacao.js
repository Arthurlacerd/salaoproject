// Service worker e atualização do aplicativo (código). Os DADOS nunca passam por aqui.
//
//  * O service worker guarda os arquivos do app num cache por versão ("financeiro-gestao-v1.0.0") e o app abre offline.
//  * Uma versão nova é baixada e conferida (SHA-256 de cada arquivo) em segundo plano e fica AGUARDANDO.
//  * Ela só assume quando o usuário toca em "Atualizar agora": antes, uma cópia de segurança dos dados é gravada.
//  * Versões antigas não são apagadas automaticamente (Diagnóstico › Remover versões antigas, se o usuário quiser).
//  * Na mesma origem pode existir outro app (Salão.gestão): tudo aqui usa só os caches com o prefixo deste app.
import { criarCopia } from "./backup.js";
import { INFO } from "./database.js";

export const PREFIXO_CACHE = "financeiro-gestao-v";
export const CACHE_META = "financeiro-gestao-meta";
export const CACHE_ATUAL = PREFIXO_CACHE + INFO.versao;
/** URL do service worker resolvida a partir DESTE arquivo (js/data/ → raiz do app), não da página. */
export const URL_SW = new URL("../../sw.js", import.meta.url).href;
export const RAIZ_APP = new URL("../../", import.meta.url).href;

const estado = { registro: null, aguardando: null, versaoAguardando: null, erroRegistro: null };
const ouvintes = new Set();
const avisar = () => { for (const f of ouvintes) { try { f(estado); } catch (_) { /* ouvinte com erro não para os outros */ } } };
export function aoMudar(fn) { ouvintes.add(fn); return () => ouvintes.delete(fn); }
export const situacaoAtualizacao = () => ({ ...estado });

export const suportaSW = () => typeof navigator !== "undefined" && "serviceWorker" in navigator && globalThis.isSecureContext;
/** A página é controlada pelo service worker DESTE app (e não pelo de outro app da mesma origem)? */
export const controladoPorEste = () => !!(navigator.serviceWorker && navigator.serviceWorker.controller && navigator.serviceWorker.controller.scriptURL === URL_SW);

function perguntar(sw, msg, ms = 3000) {
  return new Promise((ok) => {
    const canal = new MessageChannel(), t = setTimeout(() => ok(null), ms);
    canal.port1.onmessage = (e) => { clearTimeout(t); ok(e.data); };
    try { sw.postMessage(msg, [canal.port2]); } catch (_) { clearTimeout(t); ok(null); }
  });
}
export async function estadoDoSW(sw = navigator.serviceWorker && navigator.serviceWorker.controller) { return sw ? perguntar(sw, { tipo: "estado" }) : null; }

async function marcarAguardando(sw) {
  if (!sw || !controladoPorEste()) return; // primeira instalação (ou página de outro app): nada aguardando
  estado.aguardando = sw;
  const e = await estadoDoSW(sw);
  estado.versaoAguardando = e ? e.versao : null;
  avisar();
}

/** Espera um registro ter um service worker ativo. */
export function esperarAtivo(reg, ms = 30000) {
  return new Promise((ok) => {
    if (reg.active && reg.active.state === "activated") return ok(true);
    const sw = reg.installing || reg.waiting || reg.active;
    if (!sw) return ok(false);
    const t = setTimeout(() => ok(false), ms);
    sw.addEventListener("statechange", () => {
      if (sw.state === "activated") { clearTimeout(t); ok(true); }
      if (sw.state === "redundant") { clearTimeout(t); ok(false); }
    });
  });
}

/** Registra o service worker e acompanha versões novas. Nunca troca de versão sozinho. */
export async function registrar() {
  if (!suportaSW()) return null;
  try {
    const reg = await navigator.serviceWorker.register(URL_SW, { updateViaCache: "none" });
    estado.registro = reg;
    if (reg.waiting) await marcarAguardando(reg.waiting);
    reg.addEventListener("updatefound", () => {
      const sw = reg.installing;
      if (sw) sw.addEventListener("statechange", () => { if (sw.state === "installed") marcarAguardando(sw); });
    });
    avisar();
    return reg;
  } catch (e) {
    estado.erroRegistro = String((e && e.message) || e);
    avisar();
    return null;
  }
}

/** Procura uma versão nova no servidor agora (o navegador também procura a cada abertura). */
export async function verificarAtualizacao() {
  const reg = estado.registro || (suportaSW() ? await navigator.serviceWorker.getRegistration(RAIZ_APP) : null);
  if (!reg) throw new Error("O service worker não está ativo neste navegador.");
  await reg.update();
  if (reg.waiting) await marcarAguardando(reg.waiting);
  return { aguardando: !!estado.aguardando, versao: estado.versaoAguardando };
}

/**
 * Aplica a versão que está aguardando: 1) grava uma cópia de segurança dos dados (se falhar, a atualização NÃO
 * continua); 2) pede ao service worker novo que assuma; 3) recarrega uma vez quando ele assumir.
 */
export async function aplicarAtualizacao(aoEtapa = () => {}) {
  const sw = estado.aguardando || (estado.registro && estado.registro.waiting);
  if (!sw) throw new Error("Não há nenhuma versão nova aguardando.");
  aoEtapa("copia");
  await criarCopia("antes_atualizacao");
  aoEtapa("ativando");
  await new Promise((ok) => {
    const t = setTimeout(ok, 15000);
    navigator.serviceWorker.addEventListener("controllerchange", () => { clearTimeout(t); ok(); }, { once: true });
    sw.postMessage("pular-espera");
  });
  aoEtapa("recarregando");
  location.reload();
}

/** Compara versões X.Y.Z numericamente (1.10.0 > 1.9.0). */
export function compararVersoes(a, b) {
  const x = String(a).split(".").map(Number), y = String(b).split(".").map(Number);
  for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) - (y[i] || 0);
  return 0;
}

/** Caches deste app (versões guardadas), mais nova primeiro. Os de outros apps da origem são ignorados. */
export async function versoesEmCache() {
  if (!globalThis.caches) return [];
  return (await caches.keys()).filter((k) => k.startsWith(PREFIXO_CACHE)).map((k) => k.slice(PREFIXO_CACHE.length)).sort((a, b) => compararVersoes(b, a));
}

/** Remove (a pedido do usuário) versões guardadas mais antigas que a anterior à atual. Mantém a atual, a anterior
 *  e qualquer versão mais nova (ex.: uma atualização aguardando). Só caches deste app. */
export async function removerVersoesAntigas() {
  const versoes = await versoesEmCache();
  const anterior = versoes.find((v) => compararVersoes(v, INFO.versao) < 0);
  const manter = new Set([INFO.versao, anterior, ...versoes.filter((v) => compararVersoes(v, INFO.versao) > 0)].filter(Boolean));
  const removidas = [];
  for (const v of versoes) if (!manter.has(v)) { await caches.delete(PREFIXO_CACHE + v); removidas.push(v); }
  return removidas;
}

/** Último erro de instalação de uma versão nova, guardado pelo service worker (ou null). */
export async function ultimoErroInstalacao() {
  if (!globalThis.caches || !(await caches.has(CACHE_META))) return null;
  const r = await (await caches.open(CACHE_META)).match("erro-instalacao");
  try { return r ? await r.json() : null; } catch (_) { return null; }
}
